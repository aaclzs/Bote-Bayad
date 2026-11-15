
create or replace function public.ingest_events(p_device uuid, p_events jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_device public.devices;
  v_received timestamptz := now();
  v_event jsonb;
  v_accepted text[] := '{}';
  v_duplicates text[] := '{}';
  v_rejected jsonb := '[]'::jsonb;
  v_uid text;
  v_count int := 0;
begin
  if p_device is null then
    raise exception 'p_device is required' using errcode = '22023';
  end if;

  select * into v_device from public.devices where id = p_device;
  if not found then
    raise exception 'unknown device' using errcode = 'P0002';
  end if;

  if p_events is null or jsonb_typeof(p_events) <> 'array' then
    raise exception 'p_events must be a JSON array' using errcode = '22023';
  end if;

  for v_event in select value from jsonb_array_elements(p_events)
  loop
    v_count := v_count + 1;
    if v_count > 100 then
      v_rejected := v_rejected || jsonb_build_object(
        'event_uid', null,
        'error', 'more than 100 events in one request'
      );
      exit;
    end if;

    declare
      d jsonb := coalesce(v_event -> 'data', '{}'::jsonb);
      v_type text := v_event ->> 'type';
      v_occurred timestamptz;
      v_txn text := nullif(btrim(v_event ->> 'txn_id'), '');
      v_cfg jsonb;
      v_low numeric;
      v_full numeric;
      v_bin numeric;
      v_jug numeric;
      v_clamped boolean := false;
      v_result text;
      v_reason text;
      v_error text;
    begin
      v_uid := nullif(btrim(v_event ->> 'event_uid'), '');
      if v_uid is null then
        raise exception 'missing event_uid' using errcode = '22023';
      end if;

      if v_type is null or v_type not in (
        'boot', 'heartbeat', 'level_reading', 'bottle_validation',
        'credit_cancelled', 'temperature_selected', 'dispense_completed', 'dispense_error',
        'alert', 'sms_result', 'maintenance', 'sensor_error'
      ) then
        raise exception 'unknown event type: %', coalesce(v_type, '(null)') using errcode = '22023';
      end if;

      v_occurred := (v_event ->> 'occurred_at')::timestamptz;
      if v_occurred is null then
        raise exception 'occurred_at is required' using errcode = '22023';
      end if;

      if v_occurred > v_received + interval '5 minutes' then
        insert into public.ingest_errors (device_id, received_at, event_uid, error, raw)
        values (
          p_device, v_received, v_uid,
          format('occurred_at was %s minutes in the future; clamped to received_at',
                 round(extract(epoch from (v_occurred - v_received)) / 60)),
          v_event
        );
        v_occurred := v_received;
      end if;

      insert into public.events (device_id, event_uid, type, txn_id, occurred_at, payload)
      values (
        p_device,
        v_uid,
        v_type,
        case when v_type in ('bottle_validation', 'temperature_selected', 'dispense_completed',
                             'dispense_error', 'credit_cancelled') then v_txn else null end,
        v_occurred,
        d
      )
      on conflict (device_id, event_uid) do nothing;

      if not found then
        v_duplicates := array_append(v_duplicates, v_uid);
        continue;
      end if;

      if v_type in ('bottle_validation', 'temperature_selected', 'dispense_completed',
                    'dispense_error', 'credit_cancelled') and v_txn is null then
        raise exception 'txn_id is required for % events', v_type using errcode = '22023';
      end if;

      if v_type = 'bottle_validation' then
        v_result := d ->> 'result';
        v_reason := nullif(d ->> 'reject_reason', '');
        if v_result is null or v_result not in ('accepted', 'rejected') then
          raise exception 'result must be accepted or rejected' using errcode = '22023';
        end if;
        if v_result = 'rejected' and v_reason is null then
          raise exception 'rejected validation without reject_reason' using errcode = '22023';
        end if;
        if v_result = 'accepted' and v_reason is not null then
          raise exception 'accepted validation must not carry a reject_reason' using errcode = '22023';
        end if;
        if v_reason is not null and v_reason not in ('non_pet', 'liquid_inside', 'other') then
          raise exception 'unknown reject_reason: %', v_reason using errcode = '22023';
        end if;
        if (d ->> 'validation_latency_ms')::int < 0 then
          raise exception 'validation_latency_ms must not be negative' using errcode = '22023';
        end if;
        if (d ->> 'detection_confidence')::numeric is not null
           and ((d ->> 'detection_confidence')::numeric < 0 or (d ->> 'detection_confidence')::numeric > 1) then
          raise exception 'detection_confidence must be between 0 and 1' using errcode = '22023';
        end if;
      end if;

      if v_type = 'level_reading' then
        v_bin := (d ->> 'bin_level_pct')::numeric;
        v_jug := (d ->> 'jug_level_pct')::numeric;
        if v_bin is not null and (v_bin < -50 or v_bin > 150) then
          raise exception 'bin_level_pct out of range: %', v_bin using errcode = '22023';
        end if;
        if v_jug is not null and (v_jug < -50 or v_jug > 150) then
          raise exception 'jug_level_pct out of range: %', v_jug using errcode = '22023';
        end if;
      end if;

      if v_type = 'alert' then
        if coalesce(d ->> 'alert_type', '') not in
           ('jug_low', 'jug_empty', 'bin_full', 'device_offline', 'sensor_error') then
          raise exception 'unknown alert_type: %', coalesce(d ->> 'alert_type', '(null)') using errcode = '22023';
        end if;
      end if;

      if v_type = 'maintenance' then
        if coalesce(d ->> 'kind', '') not in ('bin_emptied', 'jug_replaced') then
          raise exception 'maintenance kind must be bin_emptied or jug_replaced' using errcode = '22023';
        end if;
      end if;

      select coalesce(reported_config, '{}'::jsonb) into v_cfg
        from public.device_state where device_id = p_device;
      v_cfg := coalesce(v_cfg, '{}'::jsonb);
      v_low := coalesce((v_cfg ->> 'jug_low_pct')::numeric, 20);
      v_full := coalesce((v_cfg ->> 'bin_full_pct')::numeric, 90);

      case v_type
        when 'boot' then
          update public.devices
             set firmware_version = coalesce(d ->> 'firmware_version', firmware_version)
           where id = p_device;
          insert into public.device_state (device_id, reported_config, updated_at)
          values (p_device, d -> 'config', v_occurred)
          on conflict (device_id) do update
            set reported_config = coalesce(excluded.reported_config, public.device_state.reported_config),
                updated_at = greatest(public.device_state.updated_at, excluded.updated_at);

        when 'heartbeat' then
          insert into public.heartbeats
            (device_id, occurred_at, received_at, uptime_s, wifi_rssi_dbm, gsm_rssi,
             queue_depth, network_latency_ms)
          values (
            p_device, v_occurred, v_received,
            (d ->> 'uptime_s')::bigint,
            (d ->> 'wifi_rssi_dbm')::int,
            (d ->> 'gsm_rssi')::int,
            (d ->> 'queue_depth')::int,
            (d ->> 'network_latency_ms')::int
          )
          on conflict (device_id, occurred_at) do nothing;

          update public.device_state
             set machine_state = coalesce(d ->> 'machine_state', machine_state),
                 lockout_active = coalesce((d ->> 'lockout_active')::boolean, lockout_active),
                 wifi_rssi_dbm = coalesce((d ->> 'wifi_rssi_dbm')::int, wifi_rssi_dbm),
                 gsm_rssi = coalesce((d ->> 'gsm_rssi')::int, gsm_rssi),
                 queue_depth = coalesce((d ->> 'queue_depth')::int, queue_depth),
                 uptime_s = coalesce((d ->> 'uptime_s')::bigint, uptime_s),
                 updated_at = greatest(updated_at, v_occurred)
           where device_id = p_device
             and coalesce(updated_at, '-infinity'::timestamptz) <= v_occurred;

          update public.alerts
             set resolved_at = v_occurred, resolved_by = 'heartbeat'
           where device_id = p_device and type = 'device_offline' and resolved_at is null;

        when 'level_reading' then
          v_bin := (d ->> 'bin_level_pct')::numeric;
          v_jug := (d ->> 'jug_level_pct')::numeric;

          if v_bin is not null then
            if v_bin < 0 then v_bin := 0; v_clamped := true; end if;
            if v_bin > 100 then v_bin := 100; v_clamped := true; end if;
          end if;
          if v_jug is not null then
            if v_jug < 0 then v_jug := 0; v_clamped := true; end if;
            if v_jug > 100 then v_jug := 100; v_clamped := true; end if;
          end if;

          insert into public.level_readings
            (device_id, occurred_at, bin_level_pct, jug_level_pct, bin_bottle_count,
             bin_weight_g, jug_weight_g, was_clamped)
          values (
            p_device, v_occurred, v_bin, v_jug,
            (d ->> 'bin_bottle_count')::int,
            (d ->> 'bin_weight_g')::numeric,
            (d ->> 'jug_weight_g')::numeric,
            v_clamped
          )
          on conflict (device_id, occurred_at) do nothing;

          if exists (
            select 1 from public.device_state
             where device_id = p_device
               and coalesce(levels_updated_at, '-infinity'::timestamptz) <= v_occurred
          ) then
            update public.device_state
               set bin_level_pct = coalesce(v_bin, bin_level_pct),
                   jug_level_pct = coalesce(v_jug, jug_level_pct),
                   bin_bottle_count = coalesce((d ->> 'bin_bottle_count')::int, bin_bottle_count),
                   bin_weight_g = coalesce((d ->> 'bin_weight_g')::numeric, bin_weight_g),
                   jug_weight_g = coalesce((d ->> 'jug_weight_g')::numeric, jug_weight_g),
                   levels_updated_at = v_occurred,
                   updated_at = greatest(updated_at, v_occurred),
                   bin_status = case
                     when coalesce(v_bin, bin_level_pct) >= v_full then 'full'
                     when coalesce(v_bin, bin_level_pct) is null then bin_status
                     else 'ok'
                   end,
                   jug_status = case
                     when coalesce(v_jug, jug_level_pct) is null then jug_status
                     when coalesce(v_jug, jug_level_pct) <= 0 then 'empty'
                     when coalesce(v_jug, jug_level_pct) <= v_low then 'low'
                     else 'ok'
                   end,
                   lockout_active = case
                     when coalesce(v_jug, jug_level_pct) is null then lockout_active
                     else coalesce(v_jug, jug_level_pct) <= v_low
                   end
             where device_id = p_device;

            if v_jug is not null and v_jug > v_low + 10 then
              update public.alerts
                 set resolved_at = v_occurred, resolved_by = 'level_recovered'
               where device_id = p_device and type in ('jug_low', 'jug_empty') and resolved_at is null;
            end if;
            if v_bin is not null and v_bin < v_full then
              update public.alerts
                 set resolved_at = v_occurred, resolved_by = 'level_recovered'
               where device_id = p_device and type = 'bin_full' and resolved_at is null;
            end if;
          end if;

        when 'bottle_validation' then
          v_result := d ->> 'result';
          v_reason := nullif(d ->> 'reject_reason', '');

          insert into public.transactions as t (
            device_id, txn_id, phase, started_at, validation_result, reject_reason,
            detection_class, detection_confidence, weight_g, validation_latency_ms,
            credit_ml, final_status
          )
          values (
            p_device, v_txn, v_device.phase, v_occurred, v_result, v_reason,
            d ->> 'detection_class',
            (d ->> 'detection_confidence')::numeric,
            (d ->> 'weight_g')::numeric,
            (d ->> 'validation_latency_ms')::int,
            (d ->> 'credit_ml')::int,
            case when v_result = 'rejected' then 'rejected' else 'in_progress' end
          )
          on conflict (device_id, txn_id) do update
            set started_at = least(t.started_at, excluded.started_at),
                validation_result = coalesce(excluded.validation_result, t.validation_result),
                reject_reason = coalesce(excluded.reject_reason, t.reject_reason),
                detection_class = coalesce(excluded.detection_class, t.detection_class),
                detection_confidence = coalesce(excluded.detection_confidence, t.detection_confidence),
                weight_g = coalesce(excluded.weight_g, t.weight_g),
                validation_latency_ms = coalesce(excluded.validation_latency_ms, t.validation_latency_ms),
                credit_ml = coalesce(excluded.credit_ml, t.credit_ml),
                final_status = case
                  when t.final_status not in ('rejected', 'completed', 'cancelled_user',
                                              'cancelled_timeout', 'cancelled_other', 'dispense_error')
                    then excluded.final_status
                  when coalesce(t.completed_at, t.started_at) < v_occurred
                    then excluded.final_status
                  else t.final_status
                end;

        when 'temperature_selected' then
          insert into public.transactions as t (device_id, txn_id, phase, started_at, temperature)
          values (p_device, v_txn, v_device.phase, v_occurred, d ->> 'temperature')
          on conflict (device_id, txn_id) do update
            set started_at = least(t.started_at, excluded.started_at),
                temperature = coalesce(excluded.temperature, t.temperature);

        when 'dispense_completed' then
          insert into public.transactions as t (
            device_id, txn_id, phase, started_at, temperature, dispensed_ml,
            dispense_duration_ms, final_status, completed_at
          )
          values (
            p_device, v_txn, v_device.phase, v_occurred, d ->> 'temperature',
            (d ->> 'dispensed_ml')::numeric,
            (d ->> 'duration_ms')::int,
            'completed', v_occurred
          )
          on conflict (device_id, txn_id) do update
            set started_at = least(t.started_at, excluded.started_at),
                temperature = coalesce(excluded.temperature, t.temperature),
                dispensed_ml = coalesce(excluded.dispensed_ml, t.dispensed_ml),
                dispense_duration_ms = coalesce(excluded.dispense_duration_ms, t.dispense_duration_ms),
                final_status = case
                  when t.final_status not in ('rejected', 'completed', 'cancelled_user',
                                              'cancelled_timeout', 'cancelled_other', 'dispense_error')
                    then 'completed'
                  when coalesce(t.completed_at, t.started_at) < v_occurred then 'completed'
                  else t.final_status
                end,
                completed_at = case
                  when t.final_status not in ('rejected', 'completed', 'cancelled_user',
                                              'cancelled_timeout', 'cancelled_other', 'dispense_error')
                    then v_occurred
                  when coalesce(t.completed_at, t.started_at) < v_occurred then v_occurred
                  else t.completed_at
                end;

        when 'dispense_error' then
          insert into public.transactions as t (device_id, txn_id, phase, started_at, final_status)
          values (p_device, v_txn, v_device.phase, v_occurred, 'dispense_error')
          on conflict (device_id, txn_id) do update
            set started_at = least(t.started_at, excluded.started_at),
                final_status = case
                  when t.final_status not in ('rejected', 'completed', 'cancelled_user',
                                              'cancelled_timeout', 'cancelled_other', 'dispense_error')
                    then 'dispense_error'
                  when coalesce(t.completed_at, t.started_at) < v_occurred then 'dispense_error'
                  else t.final_status
                end;

        when 'credit_cancelled' then
          insert into public.transactions as t (device_id, txn_id, phase, started_at, final_status)
          values (
            p_device, v_txn, v_device.phase, v_occurred,
            case d ->> 'cause'
              when 'user' then 'cancelled_user'
              when 'idle_timeout' then 'cancelled_timeout'
              when 'container_timeout' then 'cancelled_timeout'
              else 'cancelled_other'
            end
          )
          on conflict (device_id, txn_id) do update
            set started_at = least(t.started_at, excluded.started_at),
                final_status = case
                  when t.final_status not in ('rejected', 'completed', 'cancelled_user',
                                              'cancelled_timeout', 'cancelled_other', 'dispense_error')
                    then excluded.final_status
                  when coalesce(t.completed_at, t.started_at) < v_occurred then excluded.final_status
                  else t.final_status
                end;

        when 'alert' then
          insert into public.alerts (
            device_id, alert_uid, type, severity, message, details,
            occurred_at, sms_status, sms_sent_at
          )
          values (
            p_device, v_uid, d ->> 'alert_type',
            coalesce(nullif(d ->> 'severity', ''), 'warning'),
            d ->> 'message',
            d -> 'details',
            v_occurred,
            coalesce(nullif(d ->> 'sms_status', ''), 'pending'),
            (d ->> 'sms_sent_at')::timestamptz
          )
          on conflict do nothing;

        when 'sensor_error' then
          insert into public.alerts (
            device_id, alert_uid, type, severity, message, details,
            occurred_at, sms_status, resolved_at, resolved_by
          )
          values (
            p_device, v_uid, 'sensor_error',
            coalesce(nullif(d ->> 'severity', ''), 'warning'),
            coalesce(d ->> 'message', 'Sensor error reported by ' || coalesce(d ->> 'sensor', 'unknown')),
            jsonb_build_object('sensor', d ->> 'sensor', 'code', d ->> 'code'),
            v_occurred,
            coalesce(nullif(d ->> 'sms_status', ''), 'pending'),
            case when d ->> 'code' = 'ok' then v_occurred end,
            case when d ->> 'code' = 'ok' then 'manual' end
          )
          on conflict do nothing;

        when 'sms_result' then
          update public.alerts
             set sms_status = coalesce(nullif(d ->> 'sms_status', ''), sms_status),
                 sms_sent_at = coalesce((d ->> 'sms_sent_at')::timestamptz, sms_sent_at)
           where device_id = p_device
             and alert_uid = (d ->> 'alert_uid');

        when 'maintenance' then
          insert into public.maintenance_events (
            device_id, event_uid, kind, occurred_at, level_before_pct,
            level_after_pct, bottle_count_before
          )
          values (
            p_device, v_uid, d ->> 'kind', v_occurred,
            (d ->> 'level_before_pct')::numeric,
            (d ->> 'level_after_pct')::numeric,
            (d ->> 'bottle_count_before')::int
          )
          on conflict (device_id, event_uid) do nothing;

          if d ->> 'kind' = 'jug_replaced' then
            update public.alerts
               set resolved_at = v_occurred, resolved_by = 'maintenance_event'
             where device_id = p_device and type in ('jug_low', 'jug_empty') and resolved_at is null;
            update public.device_state
               set jug_status = 'ok', lockout_active = false
             where device_id = p_device;
          else
            update public.alerts
               set resolved_at = v_occurred, resolved_by = 'maintenance_event'
             where device_id = p_device and type = 'bin_full' and resolved_at is null;
            update public.device_state
               set bin_status = 'ok', bin_bottle_count = 0
             where device_id = p_device;
          end if;

        else
          null;
      end case;

      v_accepted := array_append(v_accepted, v_uid);
    exception
      when others then
        v_error := sqlerrm;
        insert into public.ingest_errors (device_id, received_at, event_uid, error, raw)
        values (p_device, v_received, v_uid, v_error, v_event);
        v_rejected := v_rejected || jsonb_build_object('event_uid', v_uid, 'error', v_error);
    end;
  end loop;

  update public.alerts a
     set sms_status = coalesce(nullif(e.payload ->> 'sms_status', ''), a.sms_status),
         sms_sent_at = coalesce((e.payload ->> 'sms_sent_at')::timestamptz, a.sms_sent_at)
    from public.events e
   where e.device_id = p_device
     and e.type = 'sms_result'
     and a.device_id = p_device
     and a.alert_uid = e.payload ->> 'alert_uid'
     and a.sms_status = 'pending';

  update public.devices
     set last_seen_at = greatest(coalesce(last_seen_at, v_received), v_received)
   where id = p_device;

  return jsonb_build_object(
    'accepted', to_jsonb(v_accepted),
    'duplicates', to_jsonb(v_duplicates),
    'rejected', v_rejected
  );
end;
$$;

comment on function public.ingest_events(uuid, jsonb) is
  'Apply a device event batch idempotently; called by the ingest Edge Function with the service role.';

revoke all on function public.ingest_events(uuid, jsonb) from public, anon, authenticated;

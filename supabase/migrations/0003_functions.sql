
create or replace function public.dashboard_kpis(p_device uuid, p_phase text default null)
returns table (
  tx_today int,
  tx_week int,
  tx_total int,
  accepted_total int,
  rejected_total int,
  rej_non_pet int,
  rej_liquid int,
  rej_other int,
  completed_total int,
  water_dispensed_ml numeric
)
language sql
stable
security invoker
as $$
  with b as (
    select
      (date_trunc('day',  now() at time zone 'Asia/Manila') at time zone 'Asia/Manila') as day_start,
      (date_trunc('week', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila') as week_start
  )
  select
    count(*) filter (where t.started_at >= b.day_start)::int,
    count(*) filter (where t.started_at >= b.week_start)::int,
    count(*)::int,
    count(*) filter (where t.validation_result = 'accepted')::int,
    count(*) filter (where t.validation_result = 'rejected')::int,
    count(*) filter (where t.reject_reason = 'non_pet')::int,
    count(*) filter (where t.reject_reason = 'liquid_inside')::int,
    count(*) filter (where t.reject_reason = 'other')::int,
    count(*) filter (where t.final_status = 'completed')::int,
    coalesce(sum(t.dispensed_ml) filter (where t.final_status = 'completed'), 0)
  from public.transactions t, b
  where t.device_id = p_device
    and (p_phase is null or t.phase = p_phase);
$$;

create or replace function public.daily_summary(
  p_device uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_phase text default null
)
returns table (
  day date,
  tx_count int,
  accepted int,
  rejected int,
  rej_non_pet int,
  rej_liquid int,
  rej_other int,
  dispensed_ml numeric,
  room_count int,
  cold_count int
)
language sql
stable
security invoker
as $$
  with days as (
    select generate_series(
      date_trunc('day', p_from at time zone 'Asia/Manila') at time zone 'Asia/Manila',
      date_trunc('day', p_to   at time zone 'Asia/Manila') at time zone 'Asia/Manila',
      interval '1 day'
    ) as day_start
  )
  select
    (d.day_start at time zone 'Asia/Manila')::date,
    count(t.id)::int,
    count(t.id) filter (where t.validation_result = 'accepted')::int,
    count(t.id) filter (where t.validation_result = 'rejected')::int,
    count(t.id) filter (where t.reject_reason = 'non_pet')::int,
    count(t.id) filter (where t.reject_reason = 'liquid_inside')::int,
    count(t.id) filter (where t.reject_reason = 'other')::int,
    coalesce(sum(t.dispensed_ml) filter (where t.final_status = 'completed'), 0),
    count(t.id) filter (where t.temperature = 'room')::int,
    count(t.id) filter (where t.temperature = 'cold')::int
  from days d
  left join public.transactions t
    on t.device_id = p_device
   and t.started_at >= d.day_start
   and t.started_at < d.day_start + interval '1 day'
   and (p_phase is null or t.phase = p_phase)
  group by d.day_start
  order by d.day_start;
$$;

create or replace function public.hourly_distribution(
  p_device uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_phase text default null
)
returns table (hour int, tx_count int)
language sql
stable
security invoker
as $$
  select h.hour, count(t.id)::int
  from generate_series(0, 23) as h(hour)
  left join public.transactions t
    on t.device_id = p_device
   and t.started_at >= p_from
   and t.started_at < p_to
   and (p_phase is null or t.phase = p_phase)
   and extract(hour from t.started_at at time zone 'Asia/Manila')::int = h.hour
  group by h.hour
  order by h.hour;
$$;

create or replace function public.rejection_reasons(
  p_device uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_phase text default null
)
returns table (reason text, reason_count int, share numeric)
language sql
stable
security invoker
as $$
  with filtered as (
    select t.reject_reason
      from public.transactions t
     where t.device_id = p_device
       and t.started_at >= p_from
       and t.started_at < p_to
       and t.validation_result = 'rejected'
       and (p_phase is null or t.phase = p_phase)
  ),
  total as (select count(*)::numeric as n from filtered)
  select r.reason,
         coalesce(count(f.reject_reason), 0)::int,
         round(100 * coalesce(count(f.reject_reason), 0) / nullif((select n from total), 0), 2)
  from (values ('non_pet'), ('liquid_inside'), ('other')) as r(reason)
  left join filtered f on f.reject_reason = r.reason
  group by r.reason
  order by min(case r.reason
                 when 'non_pet' then 1
                 when 'liquid_inside' then 2
                 else 3
               end);
$$;

create or replace function public.temperature_counts(
  p_device uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_phase text default null
)
returns table (room int, cold int)
language sql
stable
security invoker
as $$
  select
    count(*) filter (where t.temperature = 'room')::int,
    count(*) filter (where t.temperature = 'cold')::int
  from public.transactions t
  where t.device_id = p_device
    and t.started_at >= p_from
    and t.started_at < p_to
    and (p_phase is null or t.phase = p_phase);
$$;

create or replace function public.latency_series(
  p_device uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_phase text default null,
  p_bucket text default 'day'
)
returns table (bucket_start timestamptz, p50_ms numeric, p95_ms numeric, max_ms int, n int)
language sql
stable
security invoker
as $$
  select
    date_trunc(
      case when p_bucket = 'hour' then 'hour' else 'day' end,
      t.started_at at time zone 'Asia/Manila'
    ) at time zone 'Asia/Manila' as bucket_start,
    round((percentile_cont(0.5) within group (order by t.validation_latency_ms))::numeric, 1),
    round((percentile_cont(0.95) within group (order by t.validation_latency_ms))::numeric, 1),
    max(t.validation_latency_ms)::int,
    count(*)::int
  from public.transactions t
  where t.device_id = p_device
    and t.started_at >= p_from
    and t.started_at < p_to
    and (p_phase is null or t.phase = p_phase)
    and t.validation_latency_ms is not null
  group by 1
  order by 1;
$$;

create or replace function public.latency_overall(
  p_device uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_phase text default null
)
returns table (avg_ms numeric, p50_ms numeric, p95_ms numeric, max_ms int, n int)
language sql
stable
security invoker
as $$
  select
    round(avg(t.validation_latency_ms), 1),
    round((percentile_cont(0.5) within group (order by t.validation_latency_ms))::numeric, 1),
    round((percentile_cont(0.95) within group (order by t.validation_latency_ms))::numeric, 1),
    max(t.validation_latency_ms)::int,
    count(*)::int
  from public.transactions t
  where t.device_id = p_device
    and t.started_at >= p_from
    and t.started_at < p_to
    and (p_phase is null or t.phase = p_phase)
    and t.validation_latency_ms is not null;
$$;

create or replace function public.device_uptime(
  p_device uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_gap_s int default 90
)
returns table (
  machine_uptime_pct numeric,
  machine_downtime_s bigint,
  machine_outage_count int,
  connectivity_uptime_pct numeric,
  connectivity_downtime_s bigint,
  connectivity_outage_count int
)
language plpgsql
stable
security invoker
as $$
declare
  v_lo timestamptz;
  v_total numeric;
  v_total_conn numeric;
  v_m_down numeric;
  v_m_count int;
  v_c_down numeric;
  v_c_count int;
begin
  if p_to is null or p_from is null or p_to <= p_from then
    return query select null::numeric, null::bigint, null::int,
                      null::numeric, null::bigint, null::int;
    return;
  end if;

  if not exists (
    select 1 from public.heartbeats h
     where h.device_id = p_device
       and h.occurred_at >= p_from
       and h.occurred_at <= p_to
  ) then
    return query select null::numeric, null::bigint, null::int,
                      null::numeric, null::bigint, null::int;
    return;
  end if;

  select greatest(p_from, coalesce(min(h.occurred_at), p_from))
    into v_lo
    from public.heartbeats h
   where h.device_id = p_device
     and h.occurred_at <= p_to;

  v_total := extract(epoch from (p_to - v_lo));

  with pts as (
    select h.occurred_at as ts
      from public.heartbeats h
     where h.device_id = p_device
       and h.occurred_at > v_lo
       and h.occurred_at < p_to
    union all select v_lo
    union all select p_to
  ),
  gaps as (
    select extract(epoch from ts - lag(ts) over (order by ts)) as gap
      from pts
  )
  select coalesce(sum(gap) filter (where gap > p_gap_s), 0),
         coalesce(count(*) filter (where gap > p_gap_s), 0)::int
    into v_m_down, v_m_count
    from gaps;

  v_total_conn := extract(epoch from (p_to - p_from));

  with pts as (
    select h.received_at as ts
      from public.heartbeats h
     where h.device_id = p_device
       and h.received_at > p_from
       and h.received_at < p_to
    union all select p_from
    union all select p_to
  ),
  gaps as (
    select extract(epoch from ts - lag(ts) over (order by ts)) as gap
      from pts
  )
  select coalesce(sum(gap) filter (where gap > p_gap_s), 0),
         coalesce(count(*) filter (where gap > p_gap_s), 0)::int
    into v_c_down, v_c_count
    from gaps;

  return query
  select
    round(100 * (1 - v_m_down / nullif(v_total, 0)), 2),
    v_m_down::bigint,
    v_m_count,
    round(100 * (1 - v_c_down / nullif(v_total_conn, 0)), 2),
    v_c_down::bigint,
    v_c_count;
end;
$$;

create or replace function public.outages(
  p_device uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_gap_s int default 90
)
returns table (started_at timestamptz, ended_at timestamptz, duration_s bigint)
language sql
stable
security invoker
as $$
  with pts as (
    select h.occurred_at as ts
      from public.heartbeats h
     where h.device_id = p_device
       and h.occurred_at >= p_from
       and h.occurred_at <= p_to
    union all select p_from
    union all select p_to
  ),
  ordered as (
    select ts, lag(ts) over (order by ts) as prev from pts
  )
  select prev, ts, extract(epoch from ts - prev)::bigint
  from ordered
  where prev is not null
    and extract(epoch from ts - prev) > p_gap_s
  order by prev;
$$;

create or replace function public.ingest_delay_stats(
  p_device uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (p50_s numeric, p95_s numeric, max_s numeric, n int)
language sql
stable
security invoker
as $$
  with delays as (
    select extract(epoch from (h.received_at - h.occurred_at)) as delay_s
      from public.heartbeats h
     where h.device_id = p_device
       and h.received_at >= p_from
       and h.received_at < p_to
  )
  select
    round((percentile_cont(0.5) within group (order by delay_s))::numeric, 1),
    round((percentile_cont(0.95) within group (order by delay_s))::numeric, 1),
    round(max(delay_s), 1),
    count(*)::int
  from delays;
$$;

create or replace function public.lab_metrics(
  p_device uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_phase text default null
)
returns jsonb
language sql
stable
security invoker
as $$
  with base as (
    select
      t.*,
      case
        when t.validation_result = 'accepted' then 'accept'
        when t.reject_reason = 'non_pet' then 'reject_non_pet'
        when t.reject_reason = 'liquid_inside' then 'reject_liquid'
        when t.reject_reason = 'other' then 'reject_other'
      end as actual_outcome
    from public.transactions t
    where t.device_id = p_device
      and t.started_at >= p_from
      and t.started_at < p_to
      and (p_phase is null or t.phase = p_phase)
  ),
  labelled as (
    select * from base
     where expected_outcome is not null
       and actual_outcome is not null
  ),
  confusion as (
    select expected_outcome, actual_outcome, count(*)::int as c
      from labelled
     group by 1, 2
  ),
  per_class as (
    select k.outcome,
           (select count(*) from labelled l where l.expected_outcome = k.outcome)::int as expected_n,
           (select count(*) from labelled l where l.actual_outcome = k.outcome)::int as predicted_n,
           (select count(*) from labelled l
             where l.expected_outcome = k.outcome
               and l.actual_outcome = k.outcome)::int as correct_n
      from (values ('accept'), ('reject_non_pet'), ('reject_liquid'), ('reject_other')) as k(outcome)
  ),
  disp as (
    select count(*) filter (where measured_ml is not null and credit_ml is not null)::int as n,
           avg(abs(measured_ml - credit_ml))
             filter (where measured_ml is not null and credit_ml is not null) as mae,
           avg(100 * (measured_ml - credit_ml) / nullif(credit_ml, 0))
             filter (where measured_ml is not null and credit_ml is not null) as mean_pct,
           stddev_samp(measured_ml - credit_ml)
             filter (where measured_ml is not null and credit_ml is not null) as sd
      from labelled
  ),
  flow as (
    select count(*) filter (where measured_ml is not null and dispensed_ml is not null)::int as n,
           avg(abs(dispensed_ml - measured_ml))
             filter (where measured_ml is not null and dispensed_ml is not null) as mae,
           avg(100 * (dispensed_ml - measured_ml) / nullif(measured_ml, 0))
             filter (where measured_ml is not null and dispensed_ml is not null) as mean_pct,
           stddev_samp(dispensed_ml - measured_ml)
             filter (where measured_ml is not null and dispensed_ml is not null) as sd
      from labelled
  ),
  lat as (
    select count(*)::int as n,
           avg(validation_latency_ms) as avg_ms,
           percentile_cont(0.5) within group (order by validation_latency_ms) as p50,
           percentile_cont(0.95) within group (order by validation_latency_ms) as p95
      from labelled
     where validation_latency_ms is not null
  ),
  trials as (
    select expected_alert,
           count(*)::int as n,
           avg(case when alert_received then 1.0 else 0 end) as alert_rate,
           avg(case when sms_received then 1.0 else 0 end) as sms_rate
      from public.lab_alert_trials
     where device_id = p_device
       and trial_at >= p_from
       and trial_at < p_to
     group by expected_alert
  )
  select jsonb_build_object(
    'n_labelled', (select count(*) from labelled),
    'n_window', (select count(*) from base),
    'accuracy', (
      select round(avg(case when expected_outcome = actual_outcome then 1.0 else 0.0 end)::numeric, 4)
      from labelled
    ),
    'confusion', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'expected', expected_outcome,
                 'actual', actual_outcome,
                 'count', c
               ) order by expected_outcome, actual_outcome
             )
      from confusion
    ), '[]'::jsonb),
    'per_class', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'outcome', outcome,
                 'expected_n', expected_n,
                 'predicted_n', predicted_n,
                 'correct_n', correct_n,
                 'precision', round(correct_n::numeric / nullif(predicted_n, 0), 4),
                 'recall', round(correct_n::numeric / nullif(expected_n, 0), 4)
               ) order by outcome
             )
      from per_class
    ), '[]'::jsonb),
    'liquid_rejection_rate', (
      select round(avg(case when actual_outcome = 'reject_liquid' then 1.0 else 0.0 end)::numeric, 4)
      from labelled
      where expected_outcome = 'reject_liquid'
    ),
    'liquid_n', (select count(*) from labelled where expected_outcome = 'reject_liquid'),
    'non_pet_rejection_rate', (
      select round(avg(case when actual_outcome = 'reject_non_pet' then 1.0 else 0.0 end)::numeric, 4)
      from labelled
      where expected_outcome = 'reject_non_pet'
    ),
    'non_pet_n', (select count(*) from labelled where expected_outcome = 'reject_non_pet'),
    'false_accept_rate', (
      select round(avg(case when actual_outcome = 'accept' then 1.0 else 0.0 end)::numeric, 4)
      from labelled
      where expected_outcome in ('reject_non_pet', 'reject_liquid', 'reject_other')
    ),
    'false_accept_n', (
      select count(*) from labelled
      where expected_outcome in ('reject_non_pet', 'reject_liquid', 'reject_other')
    ),
    'false_reject_rate', (
      select round(avg(case when actual_outcome <> 'accept' then 1.0 else 0.0 end)::numeric, 4)
      from labelled
      where expected_outcome = 'accept'
    ),
    'false_reject_n', (select count(*) from labelled where expected_outcome = 'accept'),
    'dispensing_credit_vs_measured', (
      select jsonb_build_object(
        'n', d.n,
        'mae_ml', round(d.mae::numeric, 2),
        'mean_pct_error', round(d.mean_pct::numeric, 2),
        'stddev_ml', round(d.sd::numeric, 2)
      )
      from disp d
    ),
    'dispensing_flow_vs_measured', (
      select jsonb_build_object(
        'n', f.n,
        'mae_ml', round(f.mae::numeric, 2),
        'mean_pct_error', round(f.mean_pct::numeric, 2),
        'stddev_ml', round(f.sd::numeric, 2)
      )
      from flow f
    ),
    'latency', (
      select jsonb_build_object(
        'n', lat.n,
        'avg_ms', round(lat.avg_ms::numeric, 1),
        'p50_ms', round(lat.p50::numeric, 1),
        'p95_ms', round(lat.p95::numeric, 1)
      )
      from lat
    ),
    'alert_trials', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'expected_alert', expected_alert,
                 'trials', n,
                 'alert_received_rate', round(alert_rate::numeric, 4),
                 'sms_received_rate', round(sms_rate::numeric, 4)
               ) order by expected_alert
             )
      from trials
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.dashboard_kpis(uuid, text) from public;
revoke all on function public.daily_summary(uuid, timestamptz, timestamptz, text) from public;
revoke all on function public.hourly_distribution(uuid, timestamptz, timestamptz, text) from public;
revoke all on function public.rejection_reasons(uuid, timestamptz, timestamptz, text) from public;
revoke all on function public.temperature_counts(uuid, timestamptz, timestamptz, text) from public;
revoke all on function public.latency_series(uuid, timestamptz, timestamptz, text, text) from public;
revoke all on function public.latency_overall(uuid, timestamptz, timestamptz, text) from public;
revoke all on function public.device_uptime(uuid, timestamptz, timestamptz, int) from public;
revoke all on function public.outages(uuid, timestamptz, timestamptz, int) from public;
revoke all on function public.ingest_delay_stats(uuid, timestamptz, timestamptz) from public;
revoke all on function public.lab_metrics(uuid, timestamptz, timestamptz, text) from public;

grant execute on function public.dashboard_kpis(uuid, text) to authenticated;
grant execute on function public.daily_summary(uuid, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.hourly_distribution(uuid, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.rejection_reasons(uuid, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.temperature_counts(uuid, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.latency_series(uuid, timestamptz, timestamptz, text, text) to authenticated;
grant execute on function public.latency_overall(uuid, timestamptz, timestamptz, text) to authenticated;
grant execute on function public.device_uptime(uuid, timestamptz, timestamptz, int) to authenticated;
grant execute on function public.outages(uuid, timestamptz, timestamptz, int) to authenticated;
grant execute on function public.ingest_delay_stats(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.lab_metrics(uuid, timestamptz, timestamptz, text) to authenticated;

# Design System: Bote-Bayad Admin Dashboard (v1, Desktop)

> OpenCode: read this after `AGENTS.md`. It defines the visual language and UI rules. Implement the tokens exactly, then build components from them. Where this file conflicts with `AGENTS.md` or `DASHBOARD_SPEC.md` on **look, layout or responsiveness**, this file wins. Functionality and data rules still come from the other files.

## 1. Direction

A calm, clean, light-mode dashboard that feels like water: off-white surfaces, soft frosted cards, and airy blue gradients that fade into pale aqua. Lots of whitespace, large rounded corners, gentle shadows, big readable numbers, and quiet gray supporting text. Status is shown with small, friendly badges. Nothing harsh: no pure black backgrounds, no heavy borders, no neon.

Keywords: **soft, airy, aquatic, frosted, rounded, precise.**

## 2. Scope of v1: laptop and desktop

- **Target viewports: 1280 to 1920 px wide** (common laptop and desktop). Design and test at 1366×768, 1440×900, 1920×1080.
- Minimum supported width in v1: **1024 px**. Below that, show a friendly full-page notice: "Please use a laptop or desktop screen for the dashboard." Mobile and tablet layouts are **deferred to v2** and replace the 360 px requirement in `AGENTS.md`.
- Layout must not require horizontal scrolling at 1024 px and up. Wide tables scroll inside their own card only.
- Light mode only in v1. Do not add a dark-mode toggle. Do not use `prefers-color-scheme: dark`. Set `color-scheme: light`.

## 3. Color tokens

Define as CSS variables in `src/index.css` and map them in `tailwind.config.ts` (`theme.extend.colors`). Components use the token names, never raw hex.

```css
:root {
  color-scheme: light;

  /* Surfaces */
  --bg-base:        #F4F8FC;   /* off-white with a cool tint: page base */
  --surface:        #FFFFFF;   /* cards */
  --surface-soft:   #F8FBFE;   /* inset areas, table header base */
  --surface-glass:  rgba(255,255,255,0.78);  /* frosted cards over the gradient */
  --border:         #E3EAF3;   /* hairlines */
  --border-strong:  #CFDAE8;

  /* Blue scale (primary) */
  --blue-50:  #EFF5FE;
  --blue-100: #DCE9FC;
  --blue-200: #BFD7FA;
  --blue-300: #9CC2F6;
  --blue-400: #6EA4F2;
  --blue-500: #3E85EE;   /* primary accent */
  --blue-600: #2D6FE0;   /* primary buttons, links, selected state */
  --blue-700: #2559B8;
  --blue-900: #17356B;

  /* Aqua (gradient partner) */
  --aqua-100: #DDF4F8;
  --aqua-200: #C2EBF2;
  --aqua-400: #5CCBDD;

  /* Text */
  --text-strong:  #0D1626;   /* headings, key numbers */
  --text:         #243044;   /* body */
  --text-muted:   #5B6779;   /* secondary text (meets 4.5:1 on white) */
  --text-subtle:  #8794A8;   /* placeholders, axis ticks, disabled; never for essential info */

  /* Status (each has fg, soft bg, and border) */
  --ok:        #14A86A;  --ok-bg:      #E5F7EF;  --ok-border:      #BFE9D5;
  --warn:      #C77A0A;  --warn-bg:    #FFF4DF;  --warn-border:    #F6DDA8;
  --danger:    #D64545;  --danger-bg:  #FDECEC;  --danger-border:  #F5C6C6;
  --info:      var(--blue-600); --info-bg: var(--blue-50); --info-border: var(--blue-200);
  --neutral:   #5B6779;  --neutral-bg: #EEF2F7;  --neutral-border: #D9E1EC;
}
```

### Gradients

```css
:root {
  /* Page background: a soft wash, off-white top fading through sky blue into pale aqua and back to off-white */
  --grad-page:
    radial-gradient(900px 520px at 85% -10%, rgba(110,164,242,0.38), transparent 65%),
    radial-gradient(760px 520px at 8% 18%,  rgba(194,235,242,0.60), transparent 62%),
    radial-gradient(900px 600px at 55% 105%, rgba(156,194,246,0.28), transparent 65%),
    linear-gradient(180deg, #F7FAFE 0%, #EEF5FC 55%, #F4F8FC 100%);

  /* Hero / header accents */
  --grad-sky:     linear-gradient(135deg, #BFD7FA 0%, #9CC2F6 45%, #C2EBF2 100%);
  --grad-water:   linear-gradient(180deg, #8DB9F6 0%, #5E9AF0 100%);   /* gauge and chart fills */
  --grad-primary: linear-gradient(135deg, #3E85EE 0%, #2D6FE0 100%);   /* primary buttons, active nav */
  --grad-card-top: linear-gradient(180deg, rgba(220,233,252,0.65) 0%, rgba(255,255,255,0) 60%); /* optional tint on KPI card tops */
}
body { background: var(--bg-base) var(--grad-page); background-attachment: fixed; }
```

Rules: gradients are **soft and low-contrast**. Never put body text directly on a saturated gradient area; text sits on white or frosted cards. Use at most one gradient hero element per page.

## 4. Typography

- Font: **Inter** (self-hosted via `@fontsource-variable/inter`; no CDN). Fallback `system-ui, -apple-system, "Segoe UI", sans-serif`.
- Numbers: `font-variant-numeric: tabular-nums` on every KPI, table number, and chart label.
- Scale (px / line-height / weight):

| Role | Size | LH | Weight | Color |
|---|---|---|---|---|
| Page title | 28 | 36 | 650 | text-strong |
| Section / card title | 18 | 26 | 600 | text-strong |
| Card label | 14 | 20 | 500 | text-muted |
| KPI number | 40 | 44 | 650 | text-strong |
| KPI number (compact) | 28 | 32 | 650 | text-strong |
| Body | 14 | 22 | 400 | text |
| Small / caption | 12.5 | 18 | 500 | text-muted |
| Table header | 12 | 16 | 600, uppercase, letter-spacing .04em | text-muted |

Units (mL, %, L) next to a big number use 16 px, `text-muted`, baseline aligned. Tight tracking (-0.01em) on 28 px and above.

## 5. Shape, spacing, elevation

- **Spacing base 4 px**. Common steps: 8, 12, 16, 20, 24, 32, 40.
- **Radius**: cards 20 px; inner panels 14 px; buttons and inputs 12 px; badges and chips fully rounded (999 px); gauges and charts use rounded caps.
- **Card**: `background: var(--surface-glass)` (or `--surface` for dense tables), `1px solid rgba(255,255,255,0.7)` outer edge plus `var(--border)` hairline, `backdrop-filter: blur(14px)`, padding 24 px.
- **Shadows** (cool-tinted, never gray-black):
  - `--shadow-sm: 0 1px 2px rgba(23,53,107,0.06), 0 1px 1px rgba(23,53,107,0.04);`
  - `--shadow-card: 0 8px 24px -8px rgba(45,111,224,0.14), 0 2px 6px rgba(23,53,107,0.05);`
  - `--shadow-pop: 0 16px 40px -12px rgba(23,53,107,0.22);` (menus, drawers, modals)
- Use `backdrop-filter` only on top-level cards, the header and the sidebar, never inside long table rows (performance).
- Focus ring: `0 0 0 3px rgba(62,133,238,0.35)` plus a 1 px `--blue-600` border. Always visible on keyboard focus.

## 6. App shell (desktop)

```
┌────────────┬──────────────────────────────────────────────────────┐
│  Sidebar   │  Top bar (sticky): page title · device · phase · live │
│  248 px    ├──────────────────────────────────────────────────────┤
│  frosted   │  Content: max-width 1440 px, centered, 32 px gutters  │
│  white     │  12-column grid, 24 px gap                            │
└────────────┴──────────────────────────────────────────────────────┘
```

- **Sidebar**: 248 px, frosted white (`--surface-glass`), right hairline. Logo mark (simple water-drop glyph in `--grad-primary`) + "Bote-Bayad" wordmark at top. Nav items 44 px tall, 12 px radius, icon (Lucide, 20 px, stroke 1.75) + label. **Active item**: `--blue-50` background, `--blue-600` text/icon, and a 3 px rounded left indicator. Hover: `--surface-soft`. Collapsible to a 72 px icon rail below 1280 px (tooltips on icons). Bottom: account chip (initials avatar, email, menu).
- **Top bar**: sticky, 72 px, frosted, bottom hairline. Left: page title and breadcrumb-style subtitle (e.g. "Updated 2 min ago"). Right: device selector (pill dropdown), phase segmented control (All · Lab · Pilot), **connection badge** (Live · Reconnecting · Polling), and the account menu.
- **Offline banner**: full-width inside content, top, `--warn-bg` with `--warn-border`, icon + text + "last seen" time. Dismissible only when the machine is back online.
- Content area uses CSS grid with named spans (`col-span-12 / 8 / 6 / 4 / 3`). Keep consistent 24 px gaps.

## 7. Components

### 7.1 Card
Title row (title left, optional action link "Show details →" right in `--blue-600`), content, optional footer. Hover on clickable cards: translate-y -2 px, shadow to `--shadow-pop`, 180 ms ease-out. Non-clickable cards do not animate.

### 7.2 Status badge
Pill, 28 px tall, 12.5 px / 600, 8 px dot or icon + label, soft background + matching border from the status tokens. Never color-only: always an icon (check, alert-triangle, x-circle, clock, wifi-off) and a text label.
Mappings: Online → ok · Offline → danger · Bin FULL → danger · Jug LOW → warn · Jug EMPTY → danger · Accepted → ok · Rejected → warn · SMS Sent → ok · SMS Failed → danger · SMS Pending → info · SMS N/A → neutral · Open alert → warn/danger by severity · Resolved → neutral · Acknowledged → info.

### 7.3 Level indicators (bin and jug)
A **flat progress bar**, not a tank: a rounded horizontal track (`--neutral-bg`, 10 px tall, fully rounded) with a solid fill and a single 400 ms width transition. No gradient, no wave, no drop imagery, no looping animation.

- Fill colour by status: `--blue-500` when OK, `--warn` when the jug is low or the bin is nearing full, `--danger` when empty or full. When the machine is offline the fill is greyed (`--text-subtle`) because the value is last known.
- A 2 px tick marks the threshold on the track (`low 20 %` for the jug, `full 90 %` for the bin) with a small muted label beneath it.
- Card layout, top to bottom: title (section-title), big percentage (KPI compact, tabular) with the status badge beside it, the bar, then the muted `as of <relative time>` line. The bin also carries an **"Estimated"** chip; offline captions read **"Last known"**.
- Accessibility: `role="meter"` with `aria-valuemin/max/now` and an `aria-label` such as `"Water jug level 62 percent, status OK"`.

### 7.4 KPI card
Label (muted, 14), big number (40/44), unit, and a delta or helper line (e.g. "Within normal range" in a status color with icon). Optional tiny sparkline (Recharts `Area`, `--blue-500` stroke 2 px, gradient fill from `rgba(62,133,238,.25)` to transparent, last point as a white dot with blue ring). Icon chip top-left: 36 px rounded square in `--blue-50` with a blue icon.

### 7.5 Buttons
- **Primary**: `--grad-primary`, white text, 44 px tall (36 px small), radius 12, shadow `0 6px 16px -6px rgba(45,111,224,.5)`; hover brightens 4 %; pressed scales .98; disabled 45 % opacity.
- **Secondary**: white, `--border-strong` outline, `--text` text; hover `--blue-50`.
- **Ghost**: transparent, `--blue-600` text; hover `--blue-50`.
- **Danger**: `--danger-bg` background, `--danger` text, `--danger-border` outline (soft, not solid red).
- Loading state: inline spinner + label kept, width stable.

### 7.6 Inputs
44 px tall, radius 12, white background, `--border-strong` outline, 14 px text, placeholder `--text-subtle`. Focus: ring (see §5). Error: `--danger` outline + message below with icon. Labels above fields, 13 px / 600 / `--text`. Selects, date-range picker and segmented controls share the same height and radius. Segmented control: `--neutral-bg` track, selected segment white with `--shadow-sm` and `--blue-600` text.

### 7.7 Data table
- Inside a `--surface` card, radius 20, overflow hidden.
- Sticky header on `--surface-soft`, uppercase 12 px labels, bottom hairline.
- Rows 52 px, hairline separators, hover `--blue-50` at 50 %, selected `--blue-50`. Numbers right-aligned, tabular.
- Status columns use badges. Timestamps: local time with a muted relative time beneath.
- Footer: row count, page-size select, pagination (rounded square buttons, current page `--grad-primary`).
- Toolbar above: filter chips (rounded, `--blue-50` when active with a small ×), date-range, "Export CSV" secondary button.

### 7.8 Charts (Recharts)
- Chart card: title, optional segmented control (e.g. Daily/Hourly), table-view toggle.
- Grid: horizontal only, dashed, `--border`. No chart borders. Axis text 12 px `--text-subtle` (acceptable for ticks), axis lines hidden. Tooltips: white card, radius 12, `--shadow-pop`, 13 px, colored dot per series.
- Bars: radius 8 on top, max bar width 28 px, 8 px gap. Lines: 2.5 px, round caps, smooth monotone, area gradient fill.
- Palette (in order): `#3E85EE` blue, `#5CCBDD` aqua, `#9CC2F6` sky, `#7C8CF0` periwinkle, `#94A3B8` slate.
- Semantic series: Accepted `#3E85EE`; Rejected `#F2A03D` (amber); rejection reasons: non-PET `#3E85EE`, liquid inside `#5CCBDD`, other `#94A3B8`; Room `#9CC2F6`, Cold `#2D6FE0`.
- Peak-hours chart: all bars `--blue-200`, top 3 hours `--blue-600`.
- Always provide empty state (soft water-drop illustration in blue line style + "No data for this range") and a loading skeleton.

### 7.9 Alerts list item
Left severity icon in a 36 px circle (warn/danger soft bg), title + muted message, right side SMS badge and time; "Acknowledge" ghost button on hover/focus. Open items have a 3 px left accent in the severity color.

### 7.10 Drawer and modal
Right-side drawer 480 px for transaction details (frosted white, `--shadow-pop`, scrim `rgba(13,22,38,0.28)` with blur 2 px). Event timeline: vertical line `--blue-200`, 10 px dots (filled blue for completed steps, ring for pending), time on the left in muted text.

### 7.11 Toasts, skeletons, empty states
- Toast top-right, white card with a colored left icon, 4 s auto-dismiss (errors persist until dismissed).
- Skeleton: `--blue-50` blocks with a subtle left-to-right shimmer (`--blue-100` highlight, 1.4 s). Respect reduced motion.
- Empty state: centered, simple line illustration (drop, bottle outline) in `--blue-300` strokes, one-line title, one-line help text, optional action.

### 7.12 Login page
Full-viewport `--grad-page` with two large soft blurred gradient orbs (`--blue-300` and `--aqua-200` at 40 % opacity). Centered frosted card 420 px wide, radius 24, padding 40: logo mark, "Bote-Bayad Admin" title, muted subtitle, email and password fields, show/hide eye, primary full-width "Sign in" button, "Forgot password?" link in `--blue-600`. Error text appears inline under the form in a `--danger-bg` box. A small muted footer: "Administrator access only".

## 8. Page layouts at 1440 px (12-column grid, 24 px gaps)

**Overview**
1. Row 1 (height ~300): Machine status card (span 4) · Water jug gauge card (span 4) · Collection bin gauge card (span 4).
2. Row 2: four KPI cards (span 3 each): Transactions today (with week/total as small secondary figures), Accepted vs rejected, Rejection reasons (three mini-stat chips), Water dispensed (mL with litres below).
3. Row 3: Today's activity by hour (span 8) · Open alerts (span 4).
4. Row 4: Recent transactions table (span 12).

**Transactions**: toolbar card, then full-width table card; drawer for details.
**Alerts**: 4 summary mini-cards (Open, Acknowledged, SMS sent rate, SMS failed) then Open/All tabs and a table-style list.
**Analytics**: filter bar (sticky under the top bar), 2-column chart grid (span 6 each), full-width peak-hours chart.
**System Health**: top row of 4 stat cards (Machine uptime, Dashboard connectivity, Latency p95, SMS success), outage list (span 5), heartbeat timeline (span 7), latency and signal charts below.
**Maintenance**: two summary cards (last bin emptied, last jug replaced) + timeline card + counts.
**Lab Testing**: left (span 5) label queue form; right (span 7) metric cards with confusion matrix as a 4×4 heat-grid in blue shades (`--blue-50` → `--blue-600` by count, count text always visible).
**Export**: dataset cards in a 3-column grid, each with range, phase, and an "Export CSV" button with progress bar.
**Devices**: registry table, settings card, token rotation modal with a monospace token box and "Copy" button.

At 1280 px, Overview row 2 stays 4-up; at 1024 to 1279 px collapse the sidebar to the icon rail and make row 1 a 3-up with smaller gauges (tank width 96 px).

## 9. Iconography and imagery

- Lucide React icons, stroke 1.75, 20 px default, `--text-muted` unless active or status-colored.
- Logo mark: a simple rounded water-drop glyph containing a small bottle outline, drawn as inline SVG with `--grad-primary`. Create it as `src/components/Logo.tsx`; no external assets.
- Decorative illustrations are optional, minimal, line style in `--blue-300`. No stock photos.

## 10. Motion

- Durations 150 to 250 ms for UI, 700 ms for gauge fills and chart entrance. Easing `cubic-bezier(0.22, 1, 0.36, 1)`.
- Live updates: a changed value briefly highlights (background flash `--blue-50` fading out over 800 ms). Do not animate on every poll if the value is unchanged.
- Page transitions: 150 ms fade only.
- Honor `prefers-reduced-motion: reduce` by disabling the wave, shimmer, hover lift and flashes.

## 11. Accessibility and quality bars

- Contrast: body and meaningful text at least 4.5:1 against its background (use `--text-muted` or darker on white; `--text-subtle` only for decorative or auxiliary text). Large text and UI components at least 3:1.
- Status never relies on color alone (icon + text).
- Every interactive element is reachable by keyboard with a visible focus ring; modals trap focus and close with Esc; drawers return focus on close.
- Charts have `aria-label` summaries and a table-view alternative.
- Minimum click target 36 px (44 px for primary actions).
- Use semantic HTML (`nav`, `main`, `header`, `table`) and `lang="en"`.

## 12. Implementation notes for OpenCode

1. Create `src/styles/tokens.css` with the variables above and import it in `src/index.css`. Extend `tailwind.config.ts` so classes like `bg-surface`, `text-muted`, `border-border`, `bg-blue-50`, `rounded-card` (20 px), `shadow-card` work.
2. Build the primitives first, in this order: `Card`, `Badge`, `Button`, `Input/Select/Segmented`, `Gauge`, `StatCard`, `DataTable`, `ChartCard`, `Drawer`, `Toast`, `Skeleton`, `EmptyState`, `AppShell`. Each in `src/components/ui/` with a small preview page at `/_design` (dev only) showing every variant and state.
3. Build the shell and the Overview page next and compare against sections 6 to 8 before continuing with other pages.
4. Keep all colors as tokens. A search for `#` hex values outside `tokens.css`, the chart palette module and the logo should return nothing.
5. Install: `lucide-react`, `@fontsource-variable/inter`, `clsx`. Do not add a component library.
6. Self-review checklist before finishing any page: tokens only, soft gradients on the page background only (not behind text), 20 px card radius, cool-tinted shadows, tabular numbers, loading/empty/error states present, keyboard focus visible, no horizontal page scroll at 1024 px.

# Design System: Router — LLM Gateway Monitor Console

**Synthesis:** **Beacon (Dashboard v65)** Analytics Precision + **Iris Admin (Admin Dashboard v15)** Console Architecture + **Router Live Map** 3-Column Routing Sankey  
**Target Codebase:** `./frontend`  
**Status:** Draft Specification for Approval (No frontend source modified yet)

---

## 1. Visual Theme & Atmosphere

* **Atmosphere:** *"Clinical yet tactile — like a Swiss precision telemetry bench inside an air-gapped inference operations studio."* Every pixel prioritizes scannability during 24/7 GPU and gateway monitoring while retaining crisp micro-interactions, rolling numeric telemetry, and clean spatial separation.
* **Calibration Spectrum:**
  * **Density:** `7 / 10` (*Operations-Grade Balanced* — compact enough to monitor 7+ inference machines, 4x RTX 3090 GPUs, and live request traces without scroll fatigue, while keeping generous internal card padding `16px–20px` and clean negative space).
  * **Variance:** `6 / 10` (*Asymmetric Bento Hierarchy* — hero telemetry panels occupy 7–8 columns paired with 4–5 column hardware racks; strict ban on flat 3-equal-column feature rows).
  * **Motion:** `6 / 10` (*Fluid Hardware-Accelerated CSS & Spring Physics* — `stiffness: 100, damping: 20` transitions, rolling odometer counters on live KPI shifts, perpetual live pulse dots and traveling Sankey packet dots).
* **Dual Theme Strategy:**
  * **Daylight Studio (Default Light Mode):** Crisp off-white canvas (`#F7F8FA`) paired with pure paper cards (`#FFFFFF`) and dark charcoal navigation rail (`#14161B`) so high-density slot grids and 30-minute stacked charts remain effortlessly legible in bright rooms.
  * **Nocturne Ops (Dark Mode Toggle):** Calibrated Zinc-950 canvas (`#0E1015`) with elevated Zinc-900 surfaces (`#151821`) and muted slate borders (`#232836`) for night-shift observability without pure `#000000` eye strain.
* **Why Frosted-Glass / Wallpaper CRMs Are Rejected:** Heavy `backdrop-blur` glass panels over photographed backgrounds (`Claret v60`, `Glassy v58`, `Haven v30`, `Ember Admin v20`) degrade contrast on `10px` slot squares, 1px hairline Sankey paths, and high-frequency request tables, and waste GPU compositing budget alongside live WebSocket updates.

---

## 2. Color Palette & Semantic Roles

All neutrals adhere strictly to a unified **Zinc / Slate** cool-neutral spine (zero warm/cool gray drift, zero pure `#000000`). Brand accent uses **one** calibrated hue with saturation `< 80%` (`62%`) and zero neon outer glows.

### A. Surface & Neutral Tokens (Daylight Studio — Light Mode)
* **Obsidian Rail** (`#14161B`) — Persistent left navigation sidebar and mobile top bar background.
* **Rail Hover Surface** (`#1B1E26`) — Hover background for inactive sidebar items and footer user pill.
* **Rail Active Surface** (`#222631`) — Selected navigation item pill with subtle inner border (`#2E3444`).
* **Studio Canvas** (`#F7F8FA`) — Primary viewport background surface across all 15 routes.
* **Paper Surface** (`#FFFFFF`) — Elevated card, Bento tile, modal, and drawer background.
* **Subtle Well** (`#F1F3F6`) — Nested metric wells, segmented control tracks, table header bands, and idle machine footer bar.
* **Zinc Ink** (`#18181B`) — Primary headings, KPI values, machine names, and active controls.
* **Slate Secondary** (`#52525B`) — Descriptions, axis labels, table metadata, and subtitles.
* **Muted Steel** (`#71717A`) — Column headers (`API KEYS`, `MODELS`, `MACHINES · BUSIEST FIRST`), timestamps, and disabled labels.
* **Whisper Border** (`#E4E4E7`) — 1px structural card borders, table row dividers, and input outlines.

### B. Surface & Neutral Tokens (Nocturne Ops — Dark Mode)
* **Nocturne Canvas** (`#0E1015`) — Primary dark viewport background (never `#000000`).
* **Obsidian Rail Dark** (`#111319`) — Left sidebar surface separated by hairline `#1E2330`.
* **Elevated Slate** (`#151821`) — Card, Bento tile, and drawer container background.
* **Nested Well Dark** (`#1C202B`) — Segmented control track, table headers, and inline metric boxes.
* **Crisp Chalk** (`#F4F4F5`) — Primary dark-mode headings and numeric readouts.
* **Zinc Muted Dark** (`#A1A1AA`) — Secondary body text, axis ticks, and metadata.
* **Hairline Dark** (`#252A38`) — 1px structural borders (`rgba(255, 255, 255, 0.08)` equivalent).

### C. Single Calibrated Brand Accent (Saturation `62% < 80%`)
* **Editorial Indigo** (`#4E5BD6`) — Primary CTAs (`Send test call`, `Run benchmark`, `Save Rule`), active tab indicator, focus rings, and routing-policy Sankey ribbons (`Sent by a routing rule`).
* **Editorial Indigo Hover** (`#404BC2`) — Tactile hover/pressed state for primary buttons.
* **Policy Tint Surface** (`#EEF0FC` light / `rgba(78, 91, 214, 0.16)` dark) — Floating routing-rule pill badges on Live Map ribbons (`#4E5BD6` border tint `#C7CEF5`).

### D. Semantic Status & Telemetry Palette
* **Operational Emerald** (`#15803D` text / `#16A34A` fill / `#ECFDF3` tint) — `Healthy` machine status, busy vLLM inference slots, `200 OK` status pills, and completion token bars.
* **Warning Amber** (`#B45309` text / `#D97706` fill / `#FFFBEB` tint) — `Starting` / `Degraded` containers, polling fallback state, and 80%+ VRAM/KV-cache pressure warnings.
* **Fault Coral** (`#BE123C` text / `#E11D48` fill / `#FFF1F2` tint) — `Offline` nodes, failed request badges, and **Failed share, at the end** Sankey ribbon end-caps.
* **Direct Route Slate** (`#94A3B8`) — Neutral ribbon paths for `Asked for by name` requests.
* **Machine Chart Categorical Series (5–8 Distinct Non-Neon Tones):**
  * Primary TP2 Qwen: `#16A34A` (Emerald)
  * GPU1 Omni Image: `#2563EB` (Cobalt)
  * GPU3 Embedding: `#4E5BD6` (Editorial Indigo)
  * GPU3 Reranker: `#C2410C` (Terracotta)
  * GPU3 OCR: `#BE123C` (Crimson)
  * GPU3 Decision / Aux: `#0891B2` (Teal)

---

## 3. Typography Architecture

* **Self-Hosted Font Strategy (Air-Gapped & Strict CSP `'self'`):** Bundle `@fontsource/geist-sans` and `@fontsource/geist-mono` directly inside Vite assets so zero external Google Fonts requests are needed and `Content-Security-Policy: default-src 'self'` remains unbroken.
* **Font Pairings:**
  * **Display & UI Sans:** `'Geist', -apple-system, BlinkMacSystemFont, sans-serif` — Crisp geometric neo-grotesque with tight tracking on headings and clean legibility at `12px–14px`.
  * **Telemetry & Code Mono:** `'Geist Mono', ui-monospace, SFMono-Regular, monospace` — Mandatory for **all numeric telemetry** (Density `7` high-density rule: latency `ms`, `tok/s`, VRAM `GB`, temperatures, slot counts, API key prefixes, timestamps, and JSON payloads) with `font-variant-numeric: tabular-nums`.
* **Scale Hierarchy (`clamp()` Fluid Scaling):**
  * **Page Title (`h1`):** `clamp(1.1875rem, 1.5vw, 1.375rem)` (`19px–22px`), weight `600`, tracking `-0.02em`, line-height `1.25`.
  * **Section / Card Title (`h2` / `h3`):** `0.9375rem` (`15px`), weight `600`, tracking `-0.01em`.
  * **KPI Hero Numeral:** `clamp(1.25rem, 2vw, 1.625rem)` (`20px–26px`), `'Geist Mono'`, weight `600`, `tabular-nums`, tracking `-0.02em`.
  * **Body & Table Cells:** `0.8125rem–0.875rem` (`13px–14px`), weight `400/500`, relaxed leading `1.5`, narrative descriptions capped at `65ch` max-width.
  * **Micro Metadata & Column Headers:** `0.6875rem` (`11px`), weight `600`, uppercase, tracking `+0.06em` (`API KEYS`, `MODELS`, `MACHINES · BUSIEST FIRST`).
* **Banned Fonts:** `Inter` is strictly banned across CSS, Tailwind config, and font stacks. All serif fonts (`Times New Roman`, `Georgia`, `Garamond`, even modern serifs) are banned across all dashboard views.

---

## 4. Component Stylings & Signature Patterns

### A. Iris Admin Shell & Navigation
* **Collapsible Sidebar Rail:** `228px` expanded / `64px` icon-only collapsed on `md+`; fixed `256px` off-canvas slide-over drawer with dark translucent backdrop on `< md` (`768px`).
* **15 Canonical Routes (Exact Order):** `Overview`, `Performance`, `Usage`, `Live map` (default `#/live`), `Routing rules`, `Requests`, `Upstreams`, `Machines`, `Benchmarks`, `API keys`, `Connect`, `Users & roles`, `Audit log`, `Account`, `Settings`.
* **`⌘K` / `Ctrl+K` Command Palette:** Trigger button embedded in top bar / sidebar header (`Search pages, models, machines... ⌘K`). Pressing `⌘K` opens a centered modal palette (`max-w-lg`) supporting instant keyboard navigation (`↑`/`↓`/`Enter`/`Esc`) across all 15 pages, active machines, registered models, and quick actions (`Send test call`, `Toggle Dark Mode`).
* **Theme Switcher Pill:** One-click **Daylight / Nocturne** toggle inside the sidebar footer and mobile top bar, persisted safely via backend user preference or safe non-secret UI theme state.

### B. Beacon Analytics Widgets (For Overview, Performance, Usage, Machines)
* **Asymmetric Bento Cards:** Generously rounded (`0.875rem` / `14px` on standard cards, `1rem` / `16px` on primary canvas panels), `1px solid` Whisper Border, subtle background-tinted whisper shadow (`0 1px 2px rgba(24, 24, 27, 0.04)` in light mode; border-first elevation in dark mode).
* **Rolling Odometer KPI Numerals:** Live counters (`in flight`, `calls/min`, `decode tok/s`, `VRAM GB`) animate smoothly on value changes via CSS transform digit transitions or spring interpolation (`tabular-nums`, monospace).
* **GPU & KPI Sparklines:** Inline `48px × 20px` SVG area/line sparklines inside KPI tiles and RTX 3090 GPU rack cards showing the last 20 samples (`2s` cadence) of SM utilization or throughput.
* **Arc / Radial Gauges:** Clean `180°` or circular SVG gauges for **Total Cluster VRAM (`used / 96 GB`)** and **KV Cache Pressure (%)** per machine, shifting from Emerald (`< 75%`) → Amber (`75–89%`) → Coral (`>= 90%`).
* **Morphing Trend Chart (Beacon Signature):** Interactive metric-switcher card on `Overview` & `Performance` letting operators switch between **Latency (`ms`)**, **TTFT (`ms`)**, **Decode (`tok/s`)**, and **Calls/min** with smooth SVG/Recharts path transitions and segmented range selector (`15m | 1h | 6h | 24h`).

### C. Router Live Map (Centerpiece View)
* **Live Routing Header:** Pulsing emerald status dot + `Live routing` + segmented toggle `[Now | Last 15 min]` + monospace KPI strip (`in flight`, `waiting`, `calls/min`, `failed, 15 min`).
* **Desktop 3-Column SVG Sankey (`lg+`):**
  * Columns: `API KEYS` → `MODELS` → `MACHINES · BUSIEST FIRST`.
  * Smooth cubic Bezier ribbons with proportional stroke width (`1.5px` idle history up to `24px` active concurrency), `Asked for by name` (`#94A3B8`), `Sent by a routing rule` (`#4E5BD6` + centered `#EEF0FC` rule pill), and coral end-cap (`#E11D48`) when `failed_15m > 0`.
  * Perpetual animated packet dot (`<animateMotion>`) traveling along active ribbons whenever `in_flight > 0`.
  * **Machine Card Anatomy:** Status dot + machine name + `{busy}/{total} slots` + semantic pill (`Healthy` / `Degraded` / `Offline`) + **20-square slot occupancy grid** (`9px × 9px`, `2px` radius, `#16A34A` filled vs Whisper Border empty) + `decode {tok_s} tok/s · {failed_15m} failed in 15 min`.
  * **Collapsible Idle Strip:** Compact summary bar at bottom of Machines column listing idle machine color dots + `Show` / `Hide` toggle.
* **30-Minute Stacked Bar Chart:** 30 crisp vertical columns (`30 min ago` · `15 min ago` · `now`) colored by machine legend, with edge-clamped hover/tap tooltips.

### D. Core Interactive Primitives
* **Buttons:** Flat tactile fill, zero outer neon glow. Primary (`#4E5BD6` fill, white text, subtle `-1px` translate on `:hover` / `scale(0.98)` on `:active`); Secondary (`#FFFFFF` light / `#1C202B` dark with `1px` Whisper Border); Danger (`#BE123C`). All interactive targets ≥ `44px` tap height on touch viewports (`min-h-[44px] sm:min-h-[36px]`).
* **High-Density Data Tables:** Wrapped in `overflow-x-auto`, sticky subtle header band, monospace numeric columns (`tabular-nums`), hairline bottom dividers instead of heavy nested boxes, clickable rows opening slide-over detail drawers (`Requests`).
* **Inputs & Forms:** Explicit `<label>` stacked strictly above `<input>`/`<select>`, optional helper text below, inline validation error below in Coral (`#BE123C`). Never use floating placeholder labels.
* **Loading States (Skeleton Shimmer):** Layout-matched rectangular skeleton blocks (`animate-pulse` gradient shimmer matching KPI card height, Sankey column skeletons, and table row bars). Generic circular spinning loaders are banned for page/panel loads.
* **Empty & Error States:** Composed empty compositions with icon + explanatory copy + direct action button (e.g., `"No virtual keys issued yet — Create your first API key"` or `"Send a test call to see live routing ribbons"`). Inline error banners display cause + suggested remediation.

---

## 5. Layout Principles & 15-Page Blueprint

* **Container & Viewport Rules:**
  * App shell uses `min-h-[100dvh]` (never `h-screen`) to avoid mobile Safari viewport jumps.
  * Main content centered inside `max-w-[1440px] mx-auto` with CSS Grid (`grid-cols-12`) for page compositions—no Flexbox `calc()` percentage hacks.
  * **Strict Anti-Uniformity Rule:** Never place 3 equal-width feature/info cards in a horizontal row (`grid-cols-3` of identical cards is banned). Use `12`-column asymmetric splits (`7 + 5`, `8 + 4`), `2`-column comparisons (`6 + 6`), or `4`/`5`/`6`-column compact telemetry strips where metric count naturally demands it.
  * **Clean Spatial Zones:** Never overlap text over charts, sparklines, or status cards (except deliberate SVG Sankey routing pills positioned cleanly in the inter-column ribbon channel).

### Page-by-Page Blueprint
1. **`Live map` (`#/live` — Hero View):** Full-width Live Routing Sankey card (`lg+` 3-column SVG / `< lg` stacked vertical flow) + full-width 30-min stacked calls-per-minute chart + slide-over node telemetry drawer.
2. **`Overview` (`#/overview`):** Asymmetric 12-col layout: Top 6-tile compact KPI telemetry strip (with rolling numerals & sparklines) → `8 cols` Active Machines & Morphing Throughput Chart + `4 cols` 4x RTX 3090 GPU Rack with VRAM Arc Gauges → Recent Gateway Errors feed.
3. **`Performance` (`#/performance`):** Top 5-metric percentile strip (`Total`, `P50`, `P95`, `TTFT`, `Decode`) → `7 cols` Morphing Latency/Throughput Area Chart + `5 cols` Machine KV-Cache & Latency Leaderboard → `6 + 6` Model & Machine comparison tables.
4. **`Usage` (`#/usage`):** `4`-tile token summary strip → full-width Prompt vs Completion stacked bar chart → `7 cols` By-Model & By-Key breakdown + `5 cols` By-Machine breakdown (asymmetric split replacing 3-equal-columns).
5. **`Requests` (`#/requests`):** Toolbar with search & status filters → dense audit table (`overflow-x-auto`) → right slide-over trace drawer showing cause, suggested fix, and formatted prompt/response preview.
6. **`Routing rules` (`#/routing-rules`):** Header with `Sync to LiteLLM` + `New rule` → rule table with strategy badges (`#EEF0FC` / `#4E5BD6`) and priority ordering → modal editor.
7. **`Upstreams` (`#/upstreams`):** Header with `Sync litellm_config.yaml` + `Add upstream` → dense table with capability chips (`vision`, `tools`, `reasoning`) and machine health link.
8. **`Machines` (`#/machines`):** 4-GPU hardware telemetry strip (VRAM progress + sparklines + temp/watt) → 2-column machine control grid (`lg:grid-cols-2`) with live slot bars, `/health` probe, container actions (`ConfirmModal`), and remote machine registration modal.
9. **`Benchmarks` (`#/benchmarks`):** Inline 5-field benchmark runner form → `7 cols` Decode tok/s comparison bar chart + `5 cols` Latest run summary → historical runs table.
10. **`API keys` (`#/api-keys`):** One-time raw key copy banner (`break-all`) + scoped virtual keys table with masked prefixes and active toggles.
11. **`Connect` (`#/connect`):** `6 + 6` split (cURL vs Python OpenAI SDK dark code cards with copy actions) + full-width Live Gateway Probe form & JSON response inspector.
12. **`Users & roles` (`#/users`):** RBAC user management table (`admin` / `operator` / `viewer`) + create-user modal.
13. **`Audit log` (`#/audit-log`):** Searchable immutable admin event table (`actor`, `action`, `target`, `IP`, `details`).
14. **`Account` (`#/account`):** `5 cols` Profile & role card + `7 cols` Change Password form → full-width Active Sessions table with `Revoke all other sessions`.
15. **`Settings` (`#/settings`):** `8 cols` Gateway endpoints & alert threshold configuration form + `4 cols` Security & virtual-key sync status summary.

---

## 6. Responsive Architecture

* **Mobile-First Collapse (`< 768px`):** Every multi-column grid (`grid-cols-12`, `lg:grid-cols-2`, KPI strips) collapses cleanly to `1` column (`2` columns max for ultra-compact numeric KPI pairs where labels are `< 14` chars, strictly `1` column for forms and cards).
* **Zero Horizontal Overflow:** Root `<main>` prevents page-level horizontal scroll (`overflow-x-hidden`); wide tables scroll strictly inside local `.overflow-x-auto` containers.
* **Touch Targets:** All mobile buttons, sidebar links, segmented tabs, and table row triggers meet `min-h-[44px]` on `< 640px` viewports.
* **Mobile Navigation:** Sticky `#14161B` top bar (`md:hidden`) featuring menu button, active page title, `⌘K` search button, and live WebSocket dot; opens `256px` off-canvas drawer that closes on route selection or backdrop tap.
* **Mobile Live Map (`< lg`):** Replaces the horizontal 3-column SVG diagram with a vertically stacked flow (`API KEYS` → `MODELS` → `ACTIVE ROUTING POLICIES` → `MACHINES · BUSIEST FIRST` → `Idle` bar), while the 30-min bar chart clamps edge tooltips (`left-0` / `right-0`) and supports tap-to-inspect.

---

## 7. Motion & Interaction Philosophy

* **Physics Engine:** Use smooth spring curves (`cubic-bezier(0.22, 1, 0.36, 1)` in CSS / `stiffness: 100, damping: 20` if Motion components are used) — never robotic `linear` easing on UI transitions.
* **Perpetual Micro-Interactions:**
  * Live status indicator dots gently pulse (`opacity` + `scale` transform, `2s` loop).
  * Active Sankey ribbons (`in_flight > 0`) animate packet dots along SVG `<path>` via `<animateMotion>`.
  * Real-time telemetry KPIs softly roll/fade when updated by the `2s` WebSocket stream.
* **Staggered Cascade Reveals:** Page sections and machine card grids enter with subtle `25ms` staggered `opacity` + `translateY(6px)` waterfall reveals on mount (capped at `200ms` total so frequent page switching feels instant).
* **Hardware-Accelerated Exclusivity:** Animate strictly `transform` and `opacity`. Never animate `top`, `left`, `width`, or `height` (except initial SVG bar heights or static CSS width meters without continuous layout thrashing). Respect `@media (prefers-reduced-motion: reduce)`.

---

## 8. Anti-Patterns (Explicitly Banned)

1. **NEVER** use `Inter` font anywhere in CSS or HTML.
2. **NEVER** use serif fonts on any dashboard, table, or heading.
3. **NEVER** use pure `#000000` black (use `#14161B` / `#0E1015` / `#18181B`).
4. **NEVER** use emojis (`🚀`, `🔥`, `✅`, etc.) in headings, nav labels, buttons, badges, or empty states — use crisp `lucide-react` stroke icons exclusively.
5. **NEVER** use AI purple/blue neon button glows, saturated `> 80%` accents, or rainbow gradient headline text.
6. **NEVER** apply frosted-glass (`backdrop-blur`) cards over wallpaper/photographed backgrounds on telemetry views.
7. **NEVER** render 3 equal-width feature/analytics cards in a row (`grid-cols-3` of identical cards) — enforce asymmetric Bento splits (`7+5`, `8+4`) or `2`/`4`/`6` telemetry layouts.
8. **NEVER** use circular spinning loaders for page or card loading states — use layout-matched skeletal shimmers.
9. **NEVER** ship fake placeholder metrics (`99.99%`, `John Doe`, `Acme`, `Nexus`) or AI copy clichés (`Elevate`, `Seamless`, `Unleash`, `Next-Gen`).
10. **NEVER** violate frontend security boundaries: zero `dangerouslySetInnerHTML`, zero `innerHTML`, zero `localStorage`/`sessionStorage` token storage, zero native `alert()`/`confirm()`/`prompt()`, zero external font/CDN links violating CSP `'self'`.

---

## 9. Implementation Roadmap (Post-Approval)

Once approved, the UI overhaul inside `./frontend` will proceed in 4 clean steps without touching backend API contracts:

1. **Typography & Theme Foundation:** Install `@fontsource/geist-sans` and `@fontsource/geist-mono`, configure Tailwind dark mode (`class` strategy), semantic CSS variables (`Daylight Studio` + `Nocturne Ops`), skeletal shimmer utilities, and `prefers-reduced-motion` rules in `src/index.css` & `tailwind.config.js`.
2. **Iris Admin Shell & `⌘K` Palette:** Upgrade `Sidebar.tsx`, `App.tsx`, and create `CommandPalette.tsx` + `ThemeToggle.tsx` + `Skeleton.tsx` + `OdometerNumber.tsx` + `Sparkline.tsx`.
3. **Beacon Analytics & Live Map Upgrade:** Upgrade `OverviewPage.tsx`, `PerformancePage.tsx`, `UsagePage.tsx`, `MachinesPage.tsx`, and `LiveMapPage.tsx` (adding GPU sparklines, VRAM/KV-cache arc gauges, morphing trend chart, asymmetric Bento layouts, and dark-mode SVG/Recharts support).
4. **Remaining 10 Admin Views, Build & Redeploy:** Polish `RequestsPage`, `RoutingRulesPage`, `UpstreamsPage`, `BenchmarksPage`, `ApiKeysPage`, `ConnectPage`, `UsersRolesPage`, `AuditLogPage`, `AccountPage`, `SettingsPage`, `LoginPage`, run `npm run build` + static security grep, and redeploy container `llm-gateway-console` via `docker compose up -d --build`.

# Design System: Router — LLM Gateway Monitor Console

**System:** Architectural Monochrome Minimalism (**Alabaster Studio** Light + **Obsidian Carbon** Dark)  
**Target Codebase:** `./frontend`  
**Status:** Active Implementation Specification

---

## 1. Visual Theme & Atmosphere

* **Atmosphere:** *"Architectural monochrome precision — like a Swiss drafting instrument paired with a silent, air-gapped GPU telemetry bench."* Every surface relies on calibrated neutral contrast, crisp `1px` hairlines, generous negative space, and surgical status semantics rather than noisy gradients or heavy shadows.
* **Dual Theme Strategy:**
  * **Alabaster Studio (Light Mode):** Warm-neutral alabaster canvas (`#FAFAFA`), seamless stone navigation rail (`#F4F4F2`) separated by a `1px` hairline (`#E6E6E3`), and pure paper surfaces (`#FFFFFF`) with ultra-diffuse `0.03` whisper shadows.
  * **Obsidian Carbon (Dark Mode):** True neutral carbon canvas (`#0A0A0B` — never pure `#000000` and zero blue-slate tint), deep carbon rail (`#0D0D0F`), and machined surface cards (`#111113`) with subtle top edge highlights (`inset 0 1px 0 rgba(255,255,255,0.04)`).
* **Zero Indigo Slop:** Primary CTAs use crisp monochrome contrast (`#111111` ink on light, `#F5F5F4` chalk on dark). Telemetry accent uses **one** surgical hue — **Precision Teal** (`#0D9488` light / `#2DD4BF` dark) — reserved for policy-routed Sankey ribbons, routing strategies, and secondary chart series.

---

## 2. Color Palette & Semantic Roles

### A. Alabaster Studio (Light Mode)
* **Canvas:** `#FAFAFA`
* **Sidebar Rail:** `#F4F4F2` (`1px solid #E6E6E3`)
* **Paper Surface:** `#FFFFFF` (`1px solid #EAEAE6`, shadow `0 1px 2px rgba(17,17,17,0.03)`)
* **Subtle Well:** `#F5F5F3`
* **Ink:** Primary `#111111`, Secondary `#575753`, Muted `#8A8A84`

### B. Obsidian Carbon (Dark Mode)
* **Canvas:** `#0A0A0B`
* **Sidebar Rail:** `#0D0D0F` (`1px solid rgba(255,255,255,0.06)`)
* **Elevated Carbon Surface:** `#111113` (`1px solid rgba(255,255,255,0.07)`)
* **Subtle Well:** `#161619`
* **Ink:** Primary `#F5F5F4`, Secondary `#A1A1AA`, Muted `#6E6E77`

### C. Surgical Telemetry Accent & Semantics
* **Precision Teal (`signal`):** `#0D9488` light / `#2DD4BF` dark (`#F0FDFA` soft light / `rgba(45,212,191,0.10)` dark)
* **Operational / Healthy / `< 75%` VRAM:** Emerald `#10B981` (`#047857` light text / `#34D399` dark text)
* **Warning / Starting / `75–89%` VRAM:** Amber `#D97706` (`#B45309` light text / `#FBBF24` dark text)
* **Fault / Offline / `>= 90%` VRAM:** Crimson `#E11D48` (`#BE123C` light text / `#FB7185` dark text)

---

## 3. Typography & Radius Discipline

* **Self-Hosted Fonts (`CSP 'self'`):** `@fontsource/geist-sans` (`Geist`) for UI & headings; `@fontsource/geist-mono` (`Geist Mono`) with `font-variant-numeric: tabular-nums` for all numeric telemetry, latencies, VRAM gauges, and code.
* **Page Titles (`h1`):** `clamp(1.375rem, 2vw, 1.625rem)`, weight `600`, tracking `-0.03em`, line-height `1.15`.
* **Oversized KPI Numerals:** `24px–26px`, `Geist Mono`, weight `500`, tracking `-0.03em`, `tabular-nums`.
* **Corner Radius Scale:** Cards `12px` (`rounded-xl`), controls/inputs/buttons `8px` (`rounded-lg`), micro badges `6px` (`rounded-md`).

---

## 4. Architectural Patterns

* **Unified Shell:** Grouped 4-section collapsible sidebar (`Observe`, `Traffic`, `Infrastructure`, `Access & System`) paired with a sticky `48px` Top Utility Bar (`Router / Page`, live stream badge, `⌘K` palette trigger, `VI / EN` switcher, Light/Dark toggle).
* **Hairline-Divided KPI Strips:** Metric strips render inside a single `.surface-card` separated by `1px` hairlines (`divide-x` / `divide-y`) instead of repetitive floating boxes.
* **Zero Box-in-Box Clutter:** GPU racks and detail drawers use flat hairline-divided rows and adaptive telemetry grids.
* **Dot-Grid Live Map:** 3-column SVG routing Sankey rests on a subtle architectural dot matrix (`.dot-grid-canvas`) with monochrome direct paths, Precision Teal policy ribbons, animated packet markers, and interactive legend-linked stacked histogram.

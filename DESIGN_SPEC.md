# DESIGN_SPEC.md — LinksAI v2 ("Midnight Telemetry" Command Center)

## 1. Visual Direction
A technical, hacker-inspired automotive HUD interface modeled on a dark midnight navy, steel-teal, and electric cyan palette. The UI must feel like a high-precision command center while maintaining high readability and low eye strain during long sessions.

- **Primary Banner Asset:** `assets/header-banner.webp` (4:1 aspect ratio, full-bleed header background with `LINKS_AI // v2.0` on the left, symmetrical wireframe Mustang GT500 in the center, and clean dark space on the right for overlaid live controls).

---

## 2. Color Tokens (`css/theme.css`)
Define all colors as CSS custom properties in `:root`. Do not hardcode hex values in component styles.

```css
:root {
  /* Surfaces */
  --bg-void: #0B1523;        /* Main page background */
  --bg-surface: #122134;     /* Cards, sidebar, panels */
  --bg-elevated: #1A2F47;    /* Hover rows, inputs, table headers */
  --bg-terminal: #070E18;    /* Live execution bar / log output */

  /* Borders & Glows */
  --border-subtle: #1E3A52;  /* Default 1px panel/table dividers */
  --border-active: #3CE8FF;  /* Active/focus borders */
  --glow-cyan: 0 0 12px rgba(60, 232, 255, 0.25);

  /* Accents */
  --accent-cyan: #3CE8FF;    /* Primary actions, active indicators, highlights */
  --accent-teal: #2A8C9E;    /* Secondary buttons, muted badges, icons */

  /* Typography */
  --text-primary: #E6F4F9;   /* Main data & body text (>12:1 contrast on void) */
  --text-secondary: #A9C7D8; /* Subtitles, status lines, secondary values */
  --text-muted: #7FA3B8;     /* Labels, timestamps, secondary metadata */

  /* Status Semantics */
  --status-ok: #2EE6A6;      /* Online / Active / Success */
  --status-warn: #FFB020;    /* Queued / Loading / Caution */
  --status-err: #FF4D6D;     /* Error / Failed / Offline */
}
```

Typography pairs a crisp UI sans stack (`Inter` / system sans) for navigation and prose with monospace (`JetBrains Mono` / `ui-monospace`) for VIN inputs, timers, telemetry logs, model codes, and badges.

---

## 3. Core Layout & Interactive Components

1. **HUD Header & Command Bar (`index.html`):**
   - **Countdown Timer (`js/timer.js`):** 6:20 (`380s`) session timer synced into `document.title`, `-10s` / `+10s` adjustment buttons, and mute/unmute toggle for expiration Web Audio chime, backed by an inline Web Worker + Web Lock (released on `pagehide` for `bfcache` compatibility) so background tabs never sleep.
   - **Make & VIN Command Bar:** Brand family `<select>`, 17-character uppercase `#vinInput` (`3`-char WMI auto-unlocks Make & filters Make Modules before full NHTSA decode), **Scan VIN** trigger, and live `#activeVehiclePill` telemetry indicator.
2. **VIN Scanner Modal (`js/vin-scanner.js`):**
   - Live camera stream viewfinder with tap-to-focus / zoom (`1x`/`2x`/`3x`), image file upload (**Pick Photo**), and clipboard paste (`Ctrl+V`).
   - Status HUD showing active decoding pipeline (Barcode/QR WASM vs PP-OCRv4 OCR) and check-digit confidence feedback.
3. **3-Column Workspace (`1560px` max width):**
   - **Left Sidebar (`#leftSidebarContainer`):** Inventory research, specialty vehicles, mechanical/structural resources, and towing fit links from `data/links.json`.
   - **Center Main Panel:** NHTSA vPIC summary card + collapsible raw fields, Vehicle Search fields (`Year`, `Make`, `Model`, `Trim`, `Cylinders` driving 1-click search builders), **Make & Universal Modules** filterable matrix (with contextual bars such as Chrysler/FCA server selector and MINI order-guide inputs), and collapsible Owner's Manuals grid.
   - **Right Sidebar (`#rightSidebarContainer`):** Valuation portals, additional research tools, and auction/lot-vision links.
4. **Modals (`#serviceModal`, `#changelogModal`, `#authModal`):**
   - Service modal renders factory color image, spec key-value list with one-click copyable definitive trims and model codes, or NHTSA Recall/Complaint lists.
   - Changelog modal renders `updates.json`.
   - Access modal prompts only if an API endpoint requires authorization.
5. **Fixed Bottom Exec Status Bar (`#execBar`):**
   - Collapsible live execution log (`.hud-exec-bar`), inline clickable 17-character VIN recall links inside log lines, and a compact **Recent VINs** bar capped at `5` most recent VIN chips (`MAX_RECENT_VINS = 5`).
6. **PWA, PDF/Photo Viewers & Responsive Behavior:**
   - Installable on iOS/Android via `manifest.webmanifest` and standalone `auction-scanner.webmanifest` (`192x192`, `512x512`, `maskable`, `apple-touch-icon`), with `share_target` routing shared links directly into `pdf-viewer.html`.
   - `pdf-viewer.html` opens full-width horizontally by default, syncs the `6:20` tab timer, and highlights 23 CarMax-aligned option presets in colorblind-safe yellow over PDF.js text spans.
   - Below desktop breakpoints, columns stack vertically with the center vehicle module column ordered first, followed by left and right link sidebars.

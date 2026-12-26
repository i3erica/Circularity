# Circularity (2026 Elite Edition) — E2E Test Infrastructure

## Overview
The E2E test suite under `web/tests/e2e/` is **zero-dependency**, **opaque-box**, and **requirement-driven**. It imports **zero** internal modules from `web/src/` and runs directly using Node.js (`v22+` built-in `WebSocket`, `http`, `child_process`) and headless `google-chrome` over the Chrome DevTools Protocol (CDP).

- **No Playwright / Puppeteer / npm bloat required**
- **Isolated clean Chrome profile per run** (stored under `~/.gemini/jetski/scratch/teamwork_tmp/circularity-e2e/` and deleted on exit)
- **Strict localhost-only static HTTP server** on ephemeral `127.0.0.1:0`
- **Live CDP telemetry capture** for outbound network requests, cookies, console errors, uncaught page exceptions, and JS dialogs

## Directory Layout
```text
web/tests/e2e/
├── run-e2e.mjs                  # CLI entry point & orchestrator
├── lib/
│   ├── assert.mjs               # Assertions, skip helper, structured tier runner
│   ├── server.mjs               # Zero-dep ephemeral static HTTP server (127.0.0.1)
│   ├── cdp.mjs                  # Lightweight CDP client (Node 22 WebSocket) & Chrome launcher
│   └── selectors.mjs            # Resilient opaque-box DOM & canvas pixel-hash helpers
└── tiers/
    ├── static-audit.mjs         # CSP, zero-tracking scan, PWA assets, legacy preservation
    ├── tier1-features.mjs       # Tier 1: Core loop, 5 modes, themes/trails, audio, a11y, Supporter
    ├── tier2-boundaries.mjs     # Tier 2: Rapid taps, bad keys, corrupt storage, viewports, keys, reduced motion
    ├── tier3-pairwise.mjs       # Tier 3: Cross-feature pairwise interactions & persistence
    └── tier4-scenarios.mjs      # Tier 4: Real-world user flow, live zero-network audit, monetization flow, PWA
```

## How to Run
```bash
# Run static privacy/CSP/PWA audit only (works even before web/dist is built)
node web/tests/e2e/run-e2e.mjs --static-only

# Run full E2E suite (auto-serves web/dist/ if present, otherwise web/)
node web/tests/e2e/run-e2e.mjs

# Target a specific built directory or already-running server
node web/tests/e2e/run-e2e.mjs --dist=web/dist
node web/tests/e2e/run-e2e.mjs --base-url=http://127.0.0.1:4173

# Select specific tiers
node web/tests/e2e/run-e2e.mjs --tiers=static,4
node web/tests/e2e/run-e2e.mjs --tiers=1,2,3

# Machine-readable JSON output
node web/tests/e2e/run-e2e.mjs --json

# Optionally test full valid Supporter key unlock flow (without coupling E2E to checksum internals)
CIRCULARITY_TEST_LICENSE_KEY="CIRC-XXXX-XXXX-XXXX" node web/tests/e2e/run-e2e.mjs
```

### Environment Overrides
- `CHROME_PATH`: Override browser binary path (auto-detects `/usr/bin/google-chrome`, `/usr/bin/chromium`, `/usr/bin/chromium-browser`).
- `E2E_TMP_DIR`: Override temp directory for headless Chrome user profiles.
- `CIRCULARITY_TEST_LICENSE_KEY`: Optional valid offline license key to verify end-to-end Supporter unlock persistence in `T1-08`.

## Test Coverage Matrix

### Static Audit (`S-01` – `S-07`)
| ID | Check | Authoritative Source |
|---|---|---|
| `S-01` | Legacy `Circularity/GameScene.swift` preserved | `PROJECT.md § Vision & Constraints` |
| `S-02` | `web/index.html` enforces strict CSP (`default-src 'self'`, `script-src 'self'`, `connect-src 'none'`) | `PROJECT.md § Non-negotiable requirements` |
| `S-03` | Zero external `<script>`, `<link>`, `<img>` tags in `web/index.html` | Zero-tracking / offline rule |
| `S-04` | Static regex scan of `web/src/` finds zero GA/GTM, ad SDKs, telemetry SDKs, pixels, `sendBeacon`, `document.cookie =`, external CDNs, or remote `fetch`/`WebSocket` | `ORIGINAL_REQUEST.md` + `PROJECT.md` |
| `S-05` | `manifest.webmanifest` valid JSON with `name`, `start_url`, `display`, `icons` | PWA requirement |
| `S-06` | `sw.js` implements cache-first offline handler with zero remote URLs | Offline PWA requirement |
| `S-07` | `icon.svg` exists, valid SVG, zero external URLs | `PROJECT.md § Code Layout` |

### Tier 1 — Feature Coverage (`T1-01` – `T1-11`)
- `T1-01`: Boot with full-bleed canvas and actively animating living ring on title (pixel-buffer hash delta).
- `T1-02`: First tap on canvas starts gameplay cleanly without opening a modal/drawer.
- `T1-03`: All 5 modes selectable (`Classic`, `Endless`, `Surge`, `Daily`, `Zen`).
- `T1-04`: Switching themes live-previews immediately on canvas (pixel-buffer change).
- `T1-05`: Trail style options selectable in drawer.
- `T1-06`: Audio mute toggle works and updates UI/state.
- `T1-07`: Accessibility toggles (`Reduced Motion`, `Colorblind cues`) are interactive.
- `T1-08`: Quiet Supporter section exposes offline license key input (+ optional valid key unlock check via `CIRCULARITY_TEST_LICENSE_KEY`).
- `T1-09`: Versioned `localStorage` persistence (`circularity.*`) with zero cookies.
- `T1-10`: Daily Ring mode displays date-keyed context (`YYYY-MM-DD` / `Daily`).
- `T1-11`: Original dedication (*"Dedicated to my Emma"*) present in UI/drawer.

### Tier 2 — Boundary & Corner Cases (`T2-01` – `T2-07`)
- `T2-01`: Rapid burst double-taps (10x @ 25ms) do not crash or soft-lock the canvas.
- `T2-02`: Empty, malformed, and XSS-payload license keys rejected cleanly with zero dialogs and zero privilege escalation.
- `T2-03`: Corrupt `circularity.state.v1` and `circularity.entitlements.v1` JSON recovers gracefully on reload.
- `T2-04`: Small mobile viewport (`375×667`) renders cleanly with zero horizontal overflow.
- `T2-05`: Wide desktop viewport (`1440×900`) renders cleanly with zero horizontal overflow.
- `T2-06`: Keyboard parity (`Space`, `Enter`, `P`, `Escape`).
- `T2-07`: `prefers-reduced-motion: reduce` emulated media handled cleanly with zero errors.

### Tier 3 — Cross-Feature Pairwise (`T3-01` – `T3-05`)
- `T3-01`: Switching mode while paused persists chosen mode across reload.
- `T3-02`: Previewing a Supporter theme changes canvas visually without granting permanent Supporter entitlement.
- `T3-03`: Audio mute setting survives restart and reload.
- `T3-04`: Daily Ring date key stays stable across reload on the same day.
- `T3-05`: Colorblind shape cues + theme switching render cleanly together.

### Tier 4 — Real-World User Scenarios & Live Privacy/Flow Audit (`T4-01` – `T4-05`)
- `T4-01`: First-time user sees diegetic `TAP`/`SPACE` cue (no tutorial wall, no cookie banner, no popup).
- `T4-02`: Live zero-tracking audit in headless Chrome: zero outbound HTTP requests beyond `127.0.0.1`/`localhost`/`data:`/`blob:`, zero cookies (`Network.getAllCookies` and `document.cookie`).
- `T4-03`: Flow-preserving monetization: no modal interrupts active play; all external links enforce `rel="noopener noreferrer"`.
- `T4-04`: Offline PWA manifest linked and fetches cleanly from localhost.
- `T4-05`: Zero console errors and zero uncaught exceptions across play + drawer session.

## Accessible UI Contract (Recommended)
Selectors in `lib/selectors.mjs` match semantically by `aria-label`, `title`, `data-testid`, `role`, and visible text so tests do not couple to CSS class names:
- Drawer toggle button: accessible name containing `Menu`, `Settings`, `Options`, or `Customize`
- Drawer container: `role="dialog"`, `aside`, or `aria-modal="true"`
- Mode buttons: visible text/label containing `Classic`, `Endless`, `Surge`, `Daily`, `Zen`
- Theme/Trail buttons: visible theme/trail names from `PROJECT.md`
- Audio & A11y controls: checkbox/switch/button labeled `Mute`, `Reduced Motion`, `Colorblind` / `Shape cues`
- Supporter section: text/tab `Supporter` with license input (`placeholder`/`aria-label` containing `CIRC-` or `license key`) and `Activate` button
- External links: `rel="noopener noreferrer"`

## Status
- **Infrastructure & suite authored**: Complete (`web/tests/e2e/` + `TEST_INFRA.md`).
- **`TEST_READY.md`**: Intentionally deferred until M3 builds `web/dist/` and the full browser E2E run executes end-to-end.

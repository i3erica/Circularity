# Circularity

> *"This first iOS application, Dedicated to my Emma."* — Brian Abbondanza, April 2018

**Circularity (2026 Elite Edition)** is a modern, zero-tracking, flow-preserving Web / PWA reimagining of the 2018 iOS SpriteKit one-tap orbital timing game.

---

## Core Philosophy

1. **Preserve & elevate the classic loop**: One-tap circular orbit → intersect the target → reverse direction → count down to unlock. Now rebuilt on continuous angular physics (fixing the legacy unreachable pass-by miss bug, CW/CCW speed asymmetry, stacked follow actions, and transition-tap soft-lock).
2. **Zero tracking**: No cookies, no analytics/telemetry SDKs, no ad networks, no external fonts or CDN requests, and no outbound beacons. Enforced by a strict CSP (`connect-src 'none'`).
3. **Flow-preserving ethical monetization**: The entire core game is free, offline, and unblocked forever. No interstitials, no popups on start/fail/clear, no countdown timers, no pay-to-win. Optional Supporter Edition unlocks cosmetic themes, trails, and audio packs via offline local license keys (`CIRC-XXXX-XXXX-XXXX`) and a quiet static checkout link opened only on explicit user click.

---

## Features

- **5 Game Modes**
  - **Classic**: Level `N` requires `N` hits with smooth speed progression and instant level retry on miss.
  - **Endless**: Unbroken run with adaptive speed ramp and milestones every 10 hits.
  - **Surge**: Alternating speed shifts, tighter `PERFECT` windows, and double-pulse targets.
  - **Daily Ring**: Deterministic `YYYYMMDD` seeded challenge (identical sequence worldwide, zero server) with share card.
  - **Zen**: No-fail meditative flow state.
- **Precision Timing & Combo System**: `PERFECT` / `GREAT` / `GOOD` / `MISS` angular windows, combo multipliers (`1× → 2× → 3× → 5× → 8×`), Overdrive / Flow state, and Momentum Surge.
- **Luminous Precision Canvas 2D**: DPR-scaled responsive ring, layered Prism Dot with tightening reticle, comet trails, shockwaves, spark bursts, hitstop, and reduced-motion / colorblind-safe cues.
- **Procedural Web Audio & Haptics**: 100% locally synthesized adaptive pentatonic soundscape and harmonic SFX with zero external audio files.
- **Offline-First PWA**: Installable manifest and cache-first service worker (`web/sw.js`).

---

## Quick Start (`web/`)

```bash
cd web
npm install
npm run dev        # Local dev server
npm run typecheck  # TypeScript check
npm test           # Headless Node unit tests (src/core/)
npm run build      # Production build to web/dist/
npm run preview    # Preview production build on port 4173
npm run audit:privacy  # Verify strict CSP, zero trackers, and pure core/
```

---

## Controls

- **Tap / Click** anywhere on the canvas — Start, Hit, or Instant Restart
- **`Space` / `Enter`** — Start, Hit, or Instant Restart
- **`P` / `Escape`** — Pause / Close drawer

---

## Repository Layout

```text
Circularity/          # Heritage 2018 Swift / SpriteKit source (preserved unmodified)
CircularityTests/     # Legacy XCTest template (preserved unmodified)
CircularityUITests/   # Legacy XCUITest template (preserved unmodified)
web/                  # 2026 Elite Edition (TypeScript + Vite + Canvas 2D + Web Audio PWA)
├── index.html        # Strict CSP (connect-src 'none'), PWA meta, canvas mount
├── manifest.webmanifest
├── sw.js             # Cache-first offline service worker
├── icon.svg          # Procedural rainbow-ring vector icon
├── src/
│   ├── core/         # Pure headless simulation (zero DOM / window / Audio imports)
│   ├── render/       # Canvas 2D renderer, themes, trails, effects (M2)
│   ├── audio/        # Procedural Web Audio synth & packs (M2)
│   ├── platform/     # Storage, haptics, offline entitlements, clipboard (M2/M3)
│   └── ui/           # HUD, quiet slide-over drawer, styles (M3)
└── tests/
    ├── unit/         # Deterministic headless unit tests
    └── e2e/          # Opaque-box E2E tests
```

---

## Legacy Heritage

The original 2018 Swift / SpriteKit files in `Circularity/` are preserved untouched as historical source, honoring the original dedication: *"Dedicated to my Emma."* Note that the latest legacy Xcode commit (`8770119`) replaced some Xcode project metadata with `.icloud` stubs; this 2026 Web/PWA edition provides a complete, cross-platform, self-contained runtime with zero legacy modifications.

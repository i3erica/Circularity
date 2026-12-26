# Project: Circularity (2026 Elite Edition)

## Vision & Constraints
Analyze the legacy 2018 iOS SpriteKit game (`Circularity/GameScene.swift`, 210 lines) and build a modern, elite, captivating **2026 Web / PWA** edition under `web/` while preserving the original `Circularity/` Swift files untouched as historical source (and honoring the original dedication: *"Dedicated to my Emma"*).

**Non-negotiable requirements (from `ORIGINAL_REQUEST.md`):**
1. **Zero tracking**: No cookies, no analytics/telemetry SDKs, no ad networks, no external font/CDN requests, no outbound beacons. Strict CSP: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; connect-src 'none';`.
2. **Flow-preserving monetization**: Full core game is free, offline, and unblocked forever. No interstitials, no popups on start/fail/clear, no countdown timers, no pay-to-win. Ethical revenue comes from **live-preview cosmetic themes, trails, and audio packs** + a quiet one-time **Supporter Edition** drawer with offline license key activation and static external checkout link opened only on explicit user click.
3. **Preserve & elevate the core mechanic**: One-tap circular orbit → intersect target → reverse direction → countdown to unlock, elevated with continuous angular physics, precision timing judgments, dynamic audio, luminous visuals, and 5 tailored game modes.

## Architecture
- **Platform**: TypeScript + Vite + HTML5 Canvas 2D + procedural Web Audio API + offline PWA (`manifest.webmanifest`, `sw.js`).
- **Decoupled Simulation Core (`web/src/core/`)**: 100% pure headless TypeScript with **zero** DOM, `window`, `document`, or Web Audio imports. Runs deterministically in Node CLI for unit tests and in the browser at fixed-timestep (`dt` clamped, injected PRNG).
- **Presentation Layer (`web/src/render/`, `web/src/audio/`)**: Subscribes to `SimEvent[]` emitted by the core simulation. Renders layered "Luminous Precision" graphics on DPR-scaled Canvas 2D and synthesizes adaptive pentatonic Web Audio soundscapes.
- **Platform & UI Layer (`web/src/platform/`, `web/src/ui/`, `web/src/main.ts`)**: Versioned `localStorage` persistence, offline `EntitlementService`, haptics, clipboard share card, diegetic HUD, and quiet slide-over drawer.
- **Legacy Preservation**: Original `Circularity/`, `CircularityTests/`, `CircularityUITests/`, and `.icloud` stubs remain unmodified.

## Code Layout
```text
/home/antigravity/i3erica/Circularity/
├── Circularity/                  # Legacy 2018 Swift/SpriteKit source (DO NOT MODIFY)
├── CircularityTests/             # Legacy empty XCTest template (DO NOT MODIFY)
├── CircularityUITests/           # Legacy empty XCUITest template (DO NOT MODIFY)
├── .gitignore                    # Repo hygiene (ignores node_modules, dist, etc.)
├── README.md                     # Updated documentation for 2026 edition + legacy note
├── PROJECT.md                    # This living architecture & milestone index
├── TEST_INFRA.md                 # Created by E2E Testing Track
├── TEST_READY.md                 # Created by E2E Testing Track when ready
└── web/
    ├── index.html                # Strict CSP (connect-src 'none'), PWA meta, canvas mount
    ├── manifest.webmanifest      # Offline installable PWA manifest
    ├── sw.js                     # Cache-first offline service worker (no external fetches)
    ├── icon.svg                  # Clean procedural rainbow-ring vector icon (no watermark)
    ├── package.json              # Scripts: dev, build, typecheck, test, test:e2e, audit:privacy
    ├── tsconfig.json
    ├── vite.config.ts
    ├── src/
    │   ├── main.ts               # App bootstrap wiring core + render + audio + platform + ui
    │   ├── core/                 # Pure headless simulation (ZERO DOM/Audio/window imports)
    │   │   ├── index.ts          # Barrel exports
    │   │   ├── types.ts          # GameState, GameMode, Judgment, ThemeId, TrailId, AudioPackId, SimEvent, Config
    │   │   ├── math.ts           # normalizeAngle, shortestArcDelta, sweptCrossed, angularSpeed
    │   │   ├── rng.ts            # Mulberry32 PRNG + dateSeed('YYYY-MM-DD')
    │   │   ├── modes.ts          # Classic, Endless, Surge, Daily Ring, Zen rules & curves
    │   │   ├── scoring.ts        # Timing judgment, combo multiplier, overdrive, share-card formatter
    │   │   └── simulation.ts     # createGameState, startGame, stepSimulation, handleTap, setMode, resetLevel
    │   ├── render/
    │   │   ├── index.ts
    │   │   ├── themes.ts         # 8 themes (3 free, 5 Supporter) + 4 trail styles
    │   │   ├── effects.ts        # Hitstop, damped screen shake, flash, particles, shockwaves
    │   │   └── renderer.ts       # Layered Canvas 2D renderer, DPR scaling, responsive ring, a11y cues
    │   ├── audio/
    │   │   ├── index.ts
    │   │   ├── packs.ts          # 5 audio packs (2 free, 3 Supporter)
    │   │   └── synth.ts          # Procedural Web Audio adaptive soundtrack + harmonic SFX
    │   ├── platform/
    │   │   ├── index.ts
    │   │   ├── storage.ts        # Safe versioned localStorage wrapper (zero cookies)
    │   │   ├── haptics.ts        # Vibration API adapter (respects reduced-motion + toggle)
    │   │   ├── entitlements.ts   # Offline local license key verifier & EntitlementService
    │   │   └── clipboard.ts      # Daily Ring share card copy helper
    │   └── ui/
    │       ├── index.ts
    │       ├── hud.ts            # Minimal tabular HUD (level/remaining, score, combo, mode, quiet icons)
    │       ├── drawer.ts         # Quiet slide-over: Modes, Themes (live preview), Trails, Audio, A11y, Supporter
    │       └── styles.css        # Obsidian glass aesthetic, safe-area insets, reduced-motion CSS
    └── tests/
        ├── unit/                 # Deterministic Node/Vitest tests importing src/core & src/platform
        └── e2e/                  # Opaque-box E2E test suite (owned by E2E Testing Track)
```

## Feature Inventory
Every Survey feature is assigned to a milestone (zero unassigned).

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Web/PWA scaffold & repo hygiene | `web/` Vite + TypeScript + test setup, strict CSP (`connect-src 'none'`), `manifest.webmanifest`, `sw.js`, clean `icon.svg` (no watermark), `.gitignore`, `README.md` | M1 | Survey 1, 3 |
| 2 | Core one-tap circular orbit mechanic | Preserve 2018 orbit → hit → reverse direction → countdown loop | M1 | Survey 2 |
| 3 | Continuous angular math & bug fixes | Fix unreachable pass-by miss bug, stacked action bug, transition-tap soft-lock, CW/CCW speed asymmetry (`300`/`275`→symmetric), AABB hitbox drift, tangent cursor flip, `min>max` spawn bug | M1 | Survey 1, 2, 3 |
| 4 | Deterministic RNG & fair spawns | Mulberry32 PRNG, direction-aware spawning, guaranteed `>= 450ms` reaction time arc | M1 | Survey 2, 3 |
| 5 | Precision timing & combo system | `PERFECT` / `GREAT` / `GOOD` / `MISS` angular windows, multiplier `1×→2×→3×→5×→8×`, Overdrive/Flow state, Momentum Surge | M1 | Survey 3 |
| 6 | 5 Game Modes | Classic, Endless, Surge (speed shifts & double-pulse targets), Daily Ring (`YYYYMMDD` seed + share card), Zen (no-fail) | M1 | Survey 3 |
| 7 | Headless unit test suite | Deterministic unit tests verifying math, pass-by loss, symmetry, spawn fairness, modes, Daily determinism, scoring | M1 | Survey 3 |
| 8 | Luminous Precision Canvas 2D renderer | Radial vignette + subtle grain, layered ring, directional chevrons, overdrive arc, Prism Dot w/ Perfect core & reticle, radial cursor, DPR & responsive scaling | M2 | Survey 2, 3 |
| 9 | Visual juice & effects | Tapered comet ribbon trail, spark particle bursts, shockwaves, hitstop (`18–26ms`), damped micro screen shake, color-accurate clear/miss flashes | M2 | Survey 2, 3 |
| 10 | 8 Color Themes & 4 Trail Styles | 3 free themes (Obsidian Cyan, Spectrum Prism, Solar Dusk) + 5 Supporter themes (Emerald Circuit, Sakura Quartz, Ultraviolet Glass, Monochrome Leica, Aurora Frost); 4 trail styles (Comet, Prism Ribbon, Dual Helix, Laser) | M2 | Survey 3 |
| 11 | Accessibility visuals | `prefers-reduced-motion` support + toggle, colorblind-safe shape cues (double ring / thick notch) | M2 | Survey 2, 3 |
| 12 | Procedural Web Audio synth & haptics | Adaptive pentatonic ambient layers scaling w/ combo, harmonic hit/perfect/flip/miss/clear SFX, 5 audio packs (2 free, 3 Supporter), mute/volume, `HapticsAdapter` | M2 | Survey 3 |
| 13 | Zero-tracking local persistence | Versioned `localStorage` (`circularity.state.v1`, `circularity.entitlements.v1`), corrupt-storage resilience, zero cookies | M3 | Survey 3 |
| 14 | Ethical monetization & entitlements | Offline license key verifier (`CIRC-XXXX-XXXX-XXXX`), live-preview Supporter cosmetics, static outbound checkout link (`rel="noopener noreferrer"`), quiet tip/supporter section, JSON/CSV local stats export | M3 | Survey 3 |
| 15 | Diegetic onboarding, HUD & quiet drawer | Living preview ring w/ `TAP`/`SPACE`, tabular HUD, quiet slide-over drawer (Modes, Themes, Trails, Audio, A11y, Supporter, dedication to Emma), `< 150ms` instant restart, keyboard/mouse/touch parity | M3 | Survey 2, 3 |
| 16 | Full app integration & PWA wiring | `main.ts` wiring fixed-timestep loop, inputs, adapters, SW registration, zero console errors, production build | M3 | Survey 1, 3 |
| 17 | Opaque-box E2E test suite (Tiers 1–4) | Requirement-driven E2E tests covering all user-facing features, boundaries, pairwise interactions, real-world scenarios, zero-network privacy audit | E2E Track | Project Pattern |
| 18 | Final E2E pass & Tier 5 hardening | Pass 100% of E2E Tiers 1–4 + adversarial Tier 5 coverage hardening + final forensic privacy/integrity audit | M4 (Final) | Project Pattern |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Core & Scaffold | Features 1–7 (`web/` scaffold, `src/core/`, unit tests, `.gitignore`, `README.md`) | none | DONE (24/24 unit, 7/7 static) |
| M2 | Render & Audio | Features 8–12 (`src/render/`, `src/audio/`, `src/platform/haptics.ts`) | M1 | DONE (typecheck, audit:privacy) |
| M3 | UI, Platform & Integration | Features 13–16 (`src/platform/`, `src/ui/`, `src/main.ts`, `sw.js` wiring) | M1, M2 | DONE (35/35 unit, 34/35 E2E) |
| E2E | E2E Testing Track | Feature 17 (`TEST_INFRA.md`, `web/tests/e2e/`, `TEST_READY.md`) | none (parallel) | DONE (35/35 E2E, TEST_READY.md) |
| M4 | Final Milestone | Feature 18 (Pass 100% E2E Tiers 1–4, Tier 5 hardening, final audit) | M1, M2, M3, E2E | DONE (37/37 unit, 35/35 E2E, CLEAN) |

## Interface Contracts

### `src/core/types.ts` (Shared across M1, M2, M3)
- `GamePhase = 'title' | 'playing' | 'levelComplete' | 'gameOver' | 'paused'`
- `GameMode = 'classic' | 'endless' | 'surge' | 'daily' | 'zen'`
- `Judgment = 'perfect' | 'great' | 'good' | 'miss'`
- `Direction = 1 | -1` (1 = CW, -1 = CCW)
- `ThemeId = 'obsidian-cyan' | 'spectrum-prism' | 'solar-dusk' | 'emerald-circuit' | 'sakura-quartz' | 'ultraviolet-glass' | 'monochrome-leica' | 'aurora-frost'`
- `TrailId = 'comet' | 'prism-ribbon' | 'dual-helix' | 'laser'`
- `AudioPackId = 'sine-glass' | 'analog-warm' | 'marimba-wood' | 'chiptune-precision' | 'tibetan-harmonic'`
- `TargetNode = { angle: number; radiusScale: number; pulseStage?: 1 | 2; isDouble?: boolean; spawnedAt: number }`
- `SimEvent` discriminated union:
  - `{ type: 'start'; mode: GameMode }`
  - `{ type: 'hit'; judgment: Judgment; angle: number; points: number; combo: number; multiplier: number; direction: Direction; remaining: number; isDoubleFirst?: boolean }`
  - `{ type: 'reverse'; direction: Direction; angle: number }`
  - `{ type: 'miss'; angle: number; reason: 'early_or_late' | 'passed' }`
  - `{ type: 'levelComplete'; level: number; score: number; perfectCount: number }`
  - `{ type: 'gameOver'; mode: GameMode; level: number; score: number; hits: number; perfectCount: number; maxCombo: number }`
  - `{ type: 'overdriveChange'; active: boolean; charge: number }`
  - `{ type: 'targetSpawn'; target: TargetNode }`
- `GameState` contains immutable/serializable snapshot fields: `phase`, `mode`, `direction`, `cursorAngle` (`[0, 2π)`), `angularSpeed` (`rad/s`), `baseSpeed`, `target`, `targetHalfWidth`, `perfectHalfWidth`, `greatHalfWidth`, `enteredTargetZone`, `level`, `hitsInLevel`, `requiredHits`, `totalHits`, `score`, `combo`, `maxCombo`, `multiplier`, `overdriveCharge` (`0..1`), `overdriveActive`, `perfectStreak`, `perfectCount`, `transitionTimer`, `elapsed`, `rngState`, `seed`, `dateKey`, `lastJudgment`, `lastJudgmentTimer`.

### `src/core/simulation.ts`
- `createGameState(mode?: GameMode, options?: { seed?: number; dateKey?: string; level?: number }): GameState`
- `startGame(state: GameState): SimResult` (`{ state: GameState; events: SimEvent[] }`)
- `stepSimulation(state: GameState, dt: number): SimResult` (clamps `dt` internally to `<= 0.05s`)
- `handleTap(state: GameState): SimResult` (handles start from `title`, hit/miss during `playing`, instant restart from `levelComplete`/`gameOver` once brief lock/ready condition met — never soft-locks!)
- `setMode(state: GameState, mode: GameMode, options?: { dateKey?: string }): SimResult`
- `setPaused(state: GameState, paused: boolean): SimResult`
- `restartCurrent(state: GameState): SimResult`

### `src/core/scoring.ts`
- `formatDailyShareCard(state: GameState): string` (e.g. `Circularity Daily 2026-12-26 · 14 hits · 8 Perfect · ★★★★☆`)
- `getMultiplier(combo: number): number` (`1 | 2 | 3 | 5 | 8`)

### `src/render/` ↔ `src/main.ts`
- `createRenderer(canvas: HTMLCanvasElement): GameRenderer`
- `renderer.setTheme(themeId: ThemeId): void`
- `renderer.setTrail(trailId: TrailId): void`
- `renderer.setOptions(opts: { reducedMotion: boolean; colorblindCues: boolean }): void`
- `renderer.handleEvents(events: SimEvent[], state: GameState): void`
- `renderer.render(state: GameState, dt: number): void`
- `renderer.resize(width: number, height: number, dpr: number): void`
- `renderer.destroy(): void`

### `src/audio/` ↔ `src/main.ts`
- `createAudioEngine(): AudioEngine`
- `audio.unlock(): void`
- `audio.setPack(packId: AudioPackId): void`
- `audio.setVolumes(vols: { master: number; music: number; sfx: number; muted: boolean }): void`
- `audio.handleEvents(events: SimEvent[], state: GameState): void`
- `audio.destroy(): void`

### `src/platform/entitlements.ts` ↔ `src/ui/`
- `EntitlementService`: `isSupporter(): boolean`, `isThemeUnlocked(id: ThemeId): boolean`, `isTrailUnlocked(id: TrailId): boolean`, `isAudioPackUnlocked(id: AudioPackId): boolean`, `activateKey(key: string): { ok: boolean; error?: string }`, `setPreviewMode(enabled: boolean): void`, `resetEntitlements(): void`, `getStatus(): { supporter: boolean; previewMode: boolean; activatedAt?: string }`.
- Valid offline key format: `CIRC-XXXX-XXXX-XXXX` (deterministic local checksum verification, zero outbound network).

### `src/platform/storage.ts`
- Storage keys: `circularity.state.v1`, `circularity.entitlements.v1`.
- Never writes cookies or tracking IDs. Gracefully recovers from corrupt JSON or unavailable `localStorage`.

## E2E Contract
- Entry point: `web/index.html` served locally (e.g. `npx vite preview --port 4173` or `npx vite --port 4173`).
- Controls: Pointer tap/click anywhere on canvas, `Space` / `Enter` to start/hit/restart, `P` / `Escape` to pause/close drawer.
- Zero outbound HTTP requests beyond localhost origin.
- `connect-src 'none'` CSP present in `web/index.html`.
- `npm test` runs headless unit tests; `npm run build` produces clean `web/dist/`.

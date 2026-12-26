export type GamePhase =
  | 'title'
  | 'playing'
  | 'levelComplete'
  | 'gameOver'
  | 'paused';

export type GameMode = 'classic' | 'endless' | 'surge' | 'daily' | 'zen';

export type Judgment = 'perfect' | 'great' | 'good' | 'miss';

/** 1 = clockwise (increasing angle), -1 = counter-clockwise (decreasing angle). */
export type Direction = 1 | -1;

export type ThemeId =
  | 'obsidian-cyan'
  | 'spectrum-prism'
  | 'solar-dusk'
  | 'emerald-circuit'
  | 'sakura-quartz'
  | 'ultraviolet-glass'
  | 'monochrome-leica'
  | 'aurora-frost';

export type TrailId = 'comet' | 'prism-ribbon' | 'dual-helix' | 'laser';

export type AudioPackId =
  | 'sine-glass'
  | 'analog-warm'
  | 'marimba-wood'
  | 'chiptune-precision'
  | 'tibetan-harmonic';

export interface TargetNode {
  angle: number;
  radiusScale: number;
  pulseStage?: 1 | 2;
  isDouble?: boolean;
  spawnedAt: number;
}

export type SimEvent =
  | { type: 'start'; mode: GameMode }
  | {
      type: 'hit';
      judgment: Judgment;
      angle: number;
      points: number;
      combo: number;
      multiplier: number;
      direction: Direction;
      remaining: number;
      isDoubleFirst?: boolean;
    }
  | { type: 'reverse'; direction: Direction; angle: number }
  | { type: 'miss'; angle: number; reason: 'early_or_late' | 'passed' }
  | {
      type: 'levelComplete';
      level: number;
      score: number;
      perfectCount: number;
    }
  | {
      type: 'gameOver';
      mode: GameMode;
      level: number;
      score: number;
      hits: number;
      perfectCount: number;
      maxCombo: number;
    }
  | { type: 'overdriveChange'; active: boolean; charge: number }
  | { type: 'targetSpawn'; target: TargetNode };

export interface GameState {
  phase: GamePhase;
  mode: GameMode;
  direction: Direction;
  /** Cursor angle in radians normalized to [0, 2π). */
  cursorAngle: number;
  /** Current angular speed in radians/second (always positive). */
  angularSpeed: number;
  /** Baseline angular speed for the current mode/level in rad/s. */
  baseSpeed: number;
  target: TargetNode;
  targetHalfWidth: number;
  perfectHalfWidth: number;
  greatHalfWidth: number;
  enteredTargetZone: boolean;
  level: number;
  hitsInLevel: number;
  requiredHits: number;
  totalHits: number;
  score: number;
  combo: number;
  maxCombo: number;
  multiplier: number;
  /** Overdrive charge in [0, 1]. */
  overdriveCharge: number;
  overdriveActive: boolean;
  perfectStreak: number;
  perfectCount: number;
  /** Brief input-lock timer (seconds) on transitions to prevent soft-locks/accidental skips. */
  transitionTimer: number;
  elapsed: number;
  rngState: number;
  seed: number;
  dateKey: string;
  lastJudgment: Judgment | null;
  lastJudgmentTimer: number;
  /** Remaining rhythmic hold window (seconds) for Surge double-pulse stage 2. */
  doublePulseTimer?: number;
  /** Snapshots captured on level entry so Classic retries cannot farm failed-attempt gains. */
  levelStartScore?: number;
  levelStartTotalHits?: number;
  levelStartPerfectCount?: number;
  levelStartMaxCombo?: number;
  levelStartCombo?: number;
}

export interface SimResult {
  state: GameState;
  events: SimEvent[];
}

export interface ModeConfig {
  id: GameMode;
  baseSpeed: number;
  speedPerLevel: number;
  speedRampPerHit: number;
  maxSpeed: number;
  targetHalfWidth: number;
  perfectRatio: number;
  greatRatio: number;
  failOnMiss: boolean;
  failOnPass: boolean;
  retrySameLevelOnMiss: boolean;
  allowDoublePulse: boolean;
  alternatingSpeedShift: boolean;
}

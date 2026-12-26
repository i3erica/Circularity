import type { GameMode, ModeConfig } from './types.ts';

export const MODE_CONFIGS: Record<GameMode, ModeConfig> = {
  classic: {
    id: 'classic',
    baseSpeed: 2.35,
    speedPerLevel: 0.14,
    speedRampPerHit: 0.0,
    maxSpeed: 5.2,
    targetHalfWidth: 0.24,
    perfectRatio: 0.34,
    greatRatio: 0.7,
    failOnMiss: true,
    failOnPass: true,
    retrySameLevelOnMiss: true,
    allowDoublePulse: false,
    alternatingSpeedShift: false,
  },
  endless: {
    id: 'endless',
    baseSpeed: 2.4,
    speedPerLevel: 0.0,
    speedRampPerHit: 0.045,
    maxSpeed: 5.6,
    targetHalfWidth: 0.23,
    perfectRatio: 0.33,
    greatRatio: 0.68,
    failOnMiss: true,
    failOnPass: true,
    retrySameLevelOnMiss: false,
    allowDoublePulse: false,
    alternatingSpeedShift: false,
  },
  surge: {
    id: 'surge',
    baseSpeed: 2.8,
    speedPerLevel: 0.0,
    speedRampPerHit: 0.05,
    maxSpeed: 6.2,
    targetHalfWidth: 0.21,
    perfectRatio: 0.28,
    greatRatio: 0.62,
    failOnMiss: true,
    failOnPass: true,
    retrySameLevelOnMiss: false,
    allowDoublePulse: true,
    alternatingSpeedShift: true,
  },
  daily: {
    id: 'daily',
    baseSpeed: 2.5,
    speedPerLevel: 0.0,
    speedRampPerHit: 0.055,
    maxSpeed: 5.8,
    targetHalfWidth: 0.23,
    perfectRatio: 0.32,
    greatRatio: 0.68,
    failOnMiss: true,
    failOnPass: true,
    retrySameLevelOnMiss: false,
    allowDoublePulse: false,
    alternatingSpeedShift: false,
  },
  zen: {
    id: 'zen',
    baseSpeed: 1.75,
    speedPerLevel: 0.0,
    speedRampPerHit: 0.0,
    maxSpeed: 2.2,
    targetHalfWidth: 0.3,
    perfectRatio: 0.36,
    greatRatio: 0.72,
    failOnMiss: false,
    failOnPass: false,
    retrySameLevelOnMiss: false,
    allowDoublePulse: false,
    alternatingSpeedShift: false,
  },
};

export const ALL_MODES: readonly GameMode[] = [
  'classic',
  'endless',
  'surge',
  'daily',
  'zen',
];

export function getModeConfig(mode: GameMode): ModeConfig {
  return MODE_CONFIGS[mode];
}

export function getRequiredHits(mode: GameMode, level: number): number {
  if (mode === 'classic') {
    return Math.max(1, level);
  }
  // Endless, Surge, Daily, Zen track 10-hit milestones per displayed level.
  return 10;
}

export function computeBaseSpeed(
  mode: GameMode,
  level: number,
  totalHits: number,
): number {
  const cfg = getModeConfig(mode);
  const raw =
    cfg.baseSpeed +
    Math.max(0, level - 1) * cfg.speedPerLevel +
    totalHits * cfg.speedRampPerHit;
  return Math.min(cfg.maxSpeed, raw);
}

/**
 * Computes effective angular speed accounting for:
 * - Surge mode alternating swing speed shifts (fast/slow rhythm)
 * - Momentum Surge bonus on consecutive Perfects (rewards mastery)
 */
export function computeEffectiveSpeed(
  mode: GameMode,
  baseSpeed: number,
  totalHits: number,
  perfectStreak: number,
): number {
  const cfg = getModeConfig(mode);
  let speed = baseSpeed;

  if (cfg.alternatingSpeedShift) {
    const shift = totalHits % 2 === 0 ? 1.0 : totalHits % 4 === 1 ? 1.18 : 0.86;
    speed *= shift;
  }

  // Momentum Surge: up to +15% speed bonus on 3+ consecutive Perfects.
  if (mode !== 'zen' && perfectStreak >= 3) {
    const bonus = Math.min(0.15, (perfectStreak - 2) * 0.04);
    speed *= 1 + bonus;
  }

  return Math.min(cfg.maxSpeed, speed);
}

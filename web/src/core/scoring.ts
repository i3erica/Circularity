import type { GameState, Judgment } from './types.ts';

export const OVERDRIVE_DRAIN_PER_SEC = 0.075;

/**
 * Combo multiplier progression: 1× → 2× → 3× → 5× → 8×.
 */
export function getMultiplier(combo: number): number {
  if (combo >= 15) return 8;
  if (combo >= 10) return 5;
  if (combo >= 6) return 3;
  if (combo >= 3) return 2;
  return 1;
}

/**
 * Grade a tap's angular offset against the configured timing windows.
 */
export function judgeTiming(
  absDelta: number,
  perfectHalfWidth: number,
  greatHalfWidth: number,
  targetHalfWidth: number,
): Judgment {
  if (absDelta <= perfectHalfWidth) return 'perfect';
  if (absDelta <= greatHalfWidth) return 'great';
  if (absDelta <= targetHalfWidth) return 'good';
  return 'miss';
}

/**
 * Compute points awarded for a single hit judgment.
 */
export function computePoints(
  judgment: Judgment,
  multiplier: number,
  overdriveActive: boolean,
): number {
  let base = 0;
  switch (judgment) {
    case 'perfect':
      base = 300;
      break;
    case 'great':
      base = 200;
      break;
    case 'good':
      base = 100;
      break;
    case 'miss':
      return 0;
  }
  const overdriveFactor = overdriveActive ? 1.5 : 1;
  return Math.round(base * multiplier * overdriveFactor);
}

/**
 * Update Overdrive charge and active state after a tap judgment.
 */
export function computeOverdrive(
  currentCharge: number,
  currentActive: boolean,
  judgment: Judgment,
): { charge: number; active: boolean; changed: boolean } {
  if (judgment === 'miss') {
    return { charge: 0, active: false, changed: currentActive };
  }

  const delta =
    judgment === 'perfect' ? 0.25 : judgment === 'great' ? 0.1 : 0.02;
  const charge = Math.min(1, currentCharge + delta);
  const active = currentActive || charge >= 1;
  return { charge, active, changed: active !== currentActive };
}

/**
 * Format a compact, zero-tracking Daily Ring share card string.
 */
export function formatDailyShareCard(state: GameState): string {
  const hits = state.totalHits;
  const perfects = state.perfectCount;
  const ratio = hits > 0 ? perfects / hits : 0;

  let stars = 1;
  if (hits >= 30 && ratio >= 0.7) stars = 5;
  else if (hits >= 15 && ratio >= 0.5) stars = 4;
  else if (hits >= 8 && ratio >= 0.3) stars = 3;
  else if (hits >= 3) stars = 2;

  const starBar = '★'.repeat(stars) + '☆'.repeat(5 - stars);
  return `Circularity Daily ${state.dateKey} · ${hits} hits · ${perfects} Perfect · ${starBar}`;
}

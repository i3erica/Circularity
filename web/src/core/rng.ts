/**
 * Pure functional Mulberry32 PRNG step.
 * Returns a float in [0, 1) and the next uint32 state.
 */
export function nextFloat(rngState: number): { value: number; nextState: number } {
  const nextState = (rngState + 0x6d2b79f5) >>> 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState };
}

/**
 * Pure functional Mulberry32 PRNG returning a float in [min, max).
 * Safely normalizes inverted bounds (fixes legacy 2018 `min > max` quirk).
 */
export function nextRange(
  rngState: number,
  min: number,
  max: number,
): { value: number; nextState: number } {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const { value, nextState } = nextFloat(rngState);
  return { value: lo + value * (hi - lo), nextState };
}

/**
 * Deterministic 32-bit unsigned seed derived from a date key (`YYYY-MM-DD` or `YYYYMMDD`).
 */
export function dateSeed(dateKey: string): number {
  const digits = dateKey.replaceAll(/[^0-9]/g, '');
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < digits.length; i++) {
    hash ^= digits.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  // Avalanche mix so consecutive dates produce widely separated sequences.
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b) >>> 0;
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35) >>> 0;
  hash ^= hash >>> 16;
  return (hash >>> 0) || 0x9e3779b9;
}

/**
 * Returns a UTC calendar date key formatted as `YYYY-MM-DD`.
 */
export function todayDateKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

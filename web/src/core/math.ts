import type { Direction } from './types.ts';

export const TAU = Math.PI * 2;

/**
 * Normalize any angle in radians into [0, 2π).
 */
export function normalizeAngle(angle: number): number {
  const mod = angle % TAU;
  const result = mod < 0 ? mod + TAU : mod;
  return result >= TAU || result === 0 ? 0 : result;
}

/**
 * Signed shortest angular delta from `from` to `to` in [-π, π].
 */
export function shortestArcDelta(from: number, to: number): number {
  const diff = normalizeAngle(to - from);
  return diff > Math.PI ? diff - TAU : diff;
}

/**
 * Unsigned shortest angular distance between two angles in [0, π].
 */
export function absArcDelta(a: number, b: number): number {
  return Math.abs(shortestArcDelta(a, b));
}

/**
 * Forward angular distance in [0, 2π) when traveling from `from` to `to`
 * in the specified `direction` (1 = CW / increasing, -1 = CCW / decreasing).
 */
export function angularDistanceInDirection(
  from: number,
  to: number,
  direction: Direction,
): number {
  return direction === 1
    ? normalizeAngle(to - from)
    : normalizeAngle(from - to);
}

/**
 * Check whether an angle falls within `halfWidth` radians of `targetAngle`.
 */
export function isWithinAngleZone(
  angle: number,
  targetAngle: number,
  halfWidth: number,
): boolean {
  return absArcDelta(angle, targetAngle) <= halfWidth;
}

/**
 * Continuous sweep detection: returns true if moving from `prevAngle` to
 * `nextAngle` along `direction` crossed past the target's trailing edge
 * (`targetAngle + direction * halfWidth`) and ended strictly outside the zone.
 *
 * Handles wrap-around across 0 / 2π and prevents tunneling on large steps.
 */
export function sweptPastTarget(
  prevAngle: number,
  nextAngle: number,
  targetAngle: number,
  direction: Direction,
  halfWidth: number,
): boolean {
  const step = angularDistanceInDirection(prevAngle, nextAngle, direction);
  if (step === 0) return false;

  // If the cursor is still inside the zone after stepping, it has not passed yet.
  if (isWithinAngleZone(nextAngle, targetAngle, halfWidth)) {
    return false;
  }

  const trailingEdge = normalizeAngle(targetAngle + direction * halfWidth);
  const distToTrailing = angularDistanceInDirection(
    prevAngle,
    trailingEdge,
    direction,
  );

  // If the trailing edge was strictly within the swept arc [0, step),
  // the cursor exited the trailing edge (or tunneled straight across the target).
  return distToTrailing < step;
}

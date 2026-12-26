import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  absArcDelta,
  angularDistanceInDirection,
  isWithinAngleZone,
  normalizeAngle,
  shortestArcDelta,
  sweptPastTarget,
  TAU,
} from '../../src/core/math.ts';

const EPS = 1e-9;

describe('core/math', () => {
  it('normalizes negative and multi-lap angles into [0, 2π)', () => {
    assert.ok(Math.abs(normalizeAngle(0) - 0) < EPS);
    assert.ok(Math.abs(normalizeAngle(TAU) - 0) < EPS);
    assert.ok(Math.abs(normalizeAngle(-Math.PI / 2) - 1.5 * Math.PI) < EPS);
    assert.ok(Math.abs(normalizeAngle(TAU * 3 + 0.5) - 0.5) < EPS);
    assert.ok(Math.abs(normalizeAngle(-TAU * 2 - 0.25) - (TAU - 0.25)) < EPS);
  });

  it('strictly satisfies 0 <= r < TAU and never returns -0 on IEEE-754 boundaries', () => {
    for (const input of [-1e-18, -0, 0, TAU, -TAU]) {
      const result = normalizeAngle(input);
      assert.ok(result >= 0 && result < TAU, `normalizeAngle(${input}) = ${result} out of [0, TAU)`);
      assert.equal(Object.is(result, -0), false, `normalizeAngle(${input}) must not be -0`);
      assert.equal(result, 0);
    }
  });

  it('computes shortest signed and absolute arc deltas across 0 / 2π boundary', () => {
    assert.ok(Math.abs(shortestArcDelta(TAU - 0.1, 0.1) - 0.2) < EPS);
    assert.ok(Math.abs(shortestArcDelta(0.1, TAU - 0.1) - -0.2) < EPS);
    assert.ok(Math.abs(absArcDelta(TAU - 0.1, 0.1) - 0.2) < EPS);
    assert.ok(Math.abs(absArcDelta(0, Math.PI) - Math.PI) < EPS);
  });

  it('computes forward angular distance in CW and CCW directions', () => {
    assert.ok(Math.abs(angularDistanceInDirection(TAU - 0.2, 0.3, 1) - 0.5) < EPS);
    assert.ok(Math.abs(angularDistanceInDirection(0.3, TAU - 0.2, -1) - 0.5) < EPS);
    assert.ok(Math.abs(angularDistanceInDirection(1.0, 1.0, 1) - 0) < EPS);
    assert.ok(Math.abs(angularDistanceInDirection(1.0, 1.0, -1) - 0) < EPS);
  });

  it('checks angular zone containment with wrap-around', () => {
    assert.equal(isWithinAngleZone(0.05, TAU - 0.05, 0.12), true);
    assert.equal(isWithinAngleZone(0.15, TAU - 0.05, 0.12), false);
  });

  it('detects swept pass-by in CW direction including 0 / 2π boundary', () => {
    const target = 0.0;
    const hw = 0.2;
    // Moving into the zone is NOT passed yet
    assert.equal(sweptPastTarget(TAU - 0.4, TAU - 0.05, target, 1, hw), false);
    // Still inside zone is NOT passed yet
    assert.equal(sweptPastTarget(TAU - 0.05, 0.15, target, 1, hw), false);
    // Exiting trailing edge triggers passed
    assert.equal(sweptPastTarget(0.15, 0.25, target, 1, hw), true);
    // Tunneling straight across the entire zone in one step triggers passed
    assert.equal(sweptPastTarget(TAU - 0.35, 0.35, target, 1, hw), true);
    // Approaching far from target does NOT trigger passed
    assert.equal(sweptPastTarget(1.5, 1.7, target, 1, hw), false);
  });

  it('detects swept pass-by in CCW direction including 0 / 2π boundary', () => {
    const target = 0.0;
    const hw = 0.2;
    // Moving into the zone is NOT passed yet
    assert.equal(sweptPastTarget(0.4, 0.05, target, -1, hw), false);
    // Still inside zone is NOT passed yet
    assert.equal(sweptPastTarget(0.05, TAU - 0.15, target, -1, hw), false);
    // Exiting trailing edge triggers passed
    assert.equal(sweptPastTarget(TAU - 0.15, TAU - 0.25, target, -1, hw), true);
    // Tunneling straight across the entire zone in one step triggers passed
    assert.equal(sweptPastTarget(0.35, TAU - 0.35, target, -1, hw), true);
    // Far from target does NOT trigger passed
    assert.equal(sweptPastTarget(4.5, 4.3, target, -1, hw), false);
  });
});

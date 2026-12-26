import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOverdrive,
  computePoints,
  formatDailyShareCard,
  getMultiplier,
  judgeTiming,
} from '../../src/core/scoring.ts';
import { createGameState } from '../../src/core/simulation.ts';

describe('core/scoring', () => {
  it('progresses multiplier tiers 1 → 2 → 3 → 5 → 8', () => {
    assert.equal(getMultiplier(0), 1);
    assert.equal(getMultiplier(2), 1);
    assert.equal(getMultiplier(3), 2);
    assert.equal(getMultiplier(5), 2);
    assert.equal(getMultiplier(6), 3);
    assert.equal(getMultiplier(9), 3);
    assert.equal(getMultiplier(10), 5);
    assert.equal(getMultiplier(14), 5);
    assert.equal(getMultiplier(15), 8);
    assert.equal(getMultiplier(99), 8);
  });

  it('judges timing windows strictly in order', () => {
    const target = 0.24;
    const great = 0.16;
    const perfect = 0.08;
    assert.equal(judgeTiming(0, perfect, great, target), 'perfect');
    assert.equal(judgeTiming(0.08, perfect, great, target), 'perfect');
    assert.equal(judgeTiming(0.081, perfect, great, target), 'great');
    assert.equal(judgeTiming(0.16, perfect, great, target), 'great');
    assert.equal(judgeTiming(0.161, perfect, great, target), 'good');
    assert.equal(judgeTiming(0.24, perfect, great, target), 'good');
    assert.equal(judgeTiming(0.241, perfect, great, target), 'miss');
  });

  it('computes points with multiplier and overdrive bonus', () => {
    assert.equal(computePoints('perfect', 1, false), 300);
    assert.equal(computePoints('great', 2, false), 400);
    assert.equal(computePoints('good', 3, false), 300);
    assert.equal(computePoints('miss', 8, true), 0);
    assert.equal(computePoints('perfect', 5, true), 2250);
  });

  it('charges, activates, and resets overdrive properly', () => {
    let state = { charge: 0, active: false };
    for (let i = 0; i < 3; i++) {
      state = computeOverdrive(state.charge, state.active, 'perfect');
      assert.equal(state.active, false);
    }
    const activated = computeOverdrive(state.charge, state.active, 'perfect');
    assert.equal(activated.active, true);
    assert.equal(activated.charge, 1);
    assert.equal(activated.changed, true);

    const reset = computeOverdrive(activated.charge, activated.active, 'miss');
    assert.equal(reset.active, false);
    assert.equal(reset.charge, 0);
    assert.equal(reset.changed, true);
  });

  it('formats Daily Ring share card deterministically', () => {
    const base = createGameState('daily', { dateKey: '2026-12-26' });
    const card = formatDailyShareCard({
      ...base,
      totalHits: 14,
      perfectCount: 8,
    });
    assert.equal(
      card,
      'Circularity Daily 2026-12-26 · 14 hits · 8 Perfect · ★★★☆☆',
    );
    const fiveStar = formatDailyShareCard({
      ...base,
      totalHits: 32,
      perfectCount: 25,
    });
    assert.equal(
      fiveStar,
      'Circularity Daily 2026-12-26 · 32 hits · 25 Perfect · ★★★★★',
    );
  });
});

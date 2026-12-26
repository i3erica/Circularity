import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  angularDistanceInDirection,
  createGameState,
  DOUBLE_PULSE_WINDOW_SEC,
  handleTap,
  MIN_REACTION_TIME_SEC,
  setPaused,
  startGame,
  stepSimulation,
  TAU,
  TRANSITION_LOCK_SEC,
} from '../../src/core/index.ts';
import type { GameState } from '../../src/core/types.ts';

/** Helper: place cursor directly on target center for a deterministic Perfect tap. */
function tapPerfectOnTarget(state: GameState) {
  return handleTap({ ...state, cursorAngle: state.target.angle });
}

/** Helper: advance past the short transition lock timer so restart taps are accepted. */
function waitOutTransition(state: GameState): GameState {
  let s = state;
  for (let i = 0; i < 10 && s.transitionTimer > 0; i++) {
    s = stepSimulation(s, 0.03).state;
  }
  return s;
}

describe('core/simulation', () => {
  it('starts on first tap from title and gently orbits on title preview', () => {
    const initial = createGameState('classic');
    assert.equal(initial.phase, 'title');

    const preview = stepSimulation(initial, 0.05).state;
    assert.equal(preview.phase, 'title');
    assert.notEqual(preview.cursorAngle, initial.cursorAngle);

    const started = handleTap(preview);
    assert.equal(started.state.phase, 'playing');
    assert.ok(started.events.some((e) => e.type === 'start'));
  });

  it('maintains symmetric CW and CCW angular speeds in Classic', () => {
    let { state } = startGame(createGameState('classic', { level: 3 }));
    const cwSpeed = state.angularSpeed;
    assert.equal(state.direction, 1);

    // Hit with 'good' offset so Momentum Surge does not apply
    const goodOffset = state.target.angle + state.targetHalfWidth * 0.88;
    const afterFirst = handleTap({ ...state, cursorAngle: goodOffset });
    assert.equal(afterFirst.state.direction, -1);
    assert.equal(afterFirst.state.angularSpeed, cwSpeed);
  });

  it('triggers pass-by loss when cursor sweeps past target in non-Zen modes', () => {
    for (const mode of ['classic', 'endless', 'surge', 'daily'] as const) {
      let { state } = startGame(
        createGameState(mode, { dateKey: '2026-12-26' }),
      );
      let sawGameOver = false;
      let sawPassed = false;
      for (let i = 0; i < 300; i++) {
        const res = stepSimulation(state, 0.03);
        state = res.state;
        if (res.events.some((e) => e.type === 'miss' && e.reason === 'passed')) {
          sawPassed = true;
        }
        if (state.phase === 'gameOver') {
          sawGameOver = true;
          break;
        }
      }
      assert.equal(sawPassed, true, `${mode} should emit pass-by miss`);
      assert.equal(sawGameOver, true, `${mode} should enter gameOver on pass-by`);
    }
  });

  it('never loses in Zen mode on pass-by or mistimed tap', () => {
    let { state } = startGame(createGameState('zen'));
    for (let i = 0; i < 400; i++) {
      state = stepSimulation(state, 0.04).state;
      assert.equal(state.phase, 'playing');
    }
    const oppositeAngle = state.target.angle + Math.PI;
    const mistap = handleTap({ ...state, cursorAngle: oppositeAngle });
    assert.equal(mistap.state.phase, 'playing');
  });

  it('guarantees >= 450ms reaction time before target leading edge across 1000+ spawns', () => {
    let totalSpawns = 0;
    for (const mode of ['classic', 'endless', 'surge', 'daily'] as const) {
      let { state } = startGame(
        createGameState(mode, { seed: 424242, dateKey: '2026-12-26' }),
      );
      let shouldCheckSpawn = true;
      for (let i = 0; i < 300; i++) {
        if (shouldCheckSpawn) {
          totalSpawns++;
          const dist = angularDistanceInDirection(
            state.cursorAngle,
            state.target.angle,
            state.direction,
          );
          const leadDist = Math.max(0, dist - state.targetHalfWidth);
          const reactionSec = leadDist / state.angularSpeed;
          assert.ok(
            reactionSec >= MIN_REACTION_TIME_SEC - 1e-6,
            `${mode} spawn #${i}: reactionSec=${reactionSec.toFixed(4)} < ${MIN_REACTION_TIME_SEC}`,
          );
        }

        const res = tapPerfectOnTarget(state);
        state = res.state;
        shouldCheckSpawn = res.events.some((e) => e.type === 'targetSpawn');
        if (state.phase === 'levelComplete') {
          state = waitOutTransition(state);
          const adv = handleTap(state);
          state = adv.state;
          shouldCheckSpawn = adv.events.some((e) => e.type === 'targetSpawn');
        }
      }
    }
    assert.ok(totalSpawns >= 1000, `Expected >= 1000 spawns, got ${totalSpawns}`);
  });

  it('advances Classic levels and retries the same level on miss', () => {
    let { state } = startGame(createGameState('classic'));
    assert.equal(state.level, 1);
    assert.equal(state.requiredHits, 1);

    // Clear level 1
    let res = tapPerfectOnTarget(state);
    assert.equal(res.state.phase, 'levelComplete');
    assert.ok(res.events.some((e) => e.type === 'levelComplete'));

    // Transition-tap lock prevents soft-lock during brief transition window
    assert.ok(res.state.transitionTimer > 0);
    const ignored = handleTap(res.state);
    assert.equal(ignored.state.phase, 'levelComplete');

    // After transition lock clears, tap advances immediately to level 2
    state = waitOutTransition(res.state);
    res = handleTap(state);
    assert.equal(res.state.phase, 'playing');
    assert.equal(res.state.level, 2);
    assert.equal(res.state.requiredHits, 2);

    // Hit 1 of 2, then miss -> stays on level 2 on retry
    state = tapPerfectOnTarget(res.state).state;
    assert.equal(state.hitsInLevel, 1);
    const missed = handleTap({
      ...state,
      cursorAngle: state.target.angle + Math.PI,
    });
    assert.equal(missed.state.phase, 'gameOver');
    assert.equal(missed.state.transitionTimer, TRANSITION_LOCK_SEC);

    // Tapping during gameOver transition lock is safely ignored
    assert.equal(handleTap(missed.state).state.phase, 'gameOver');

    const retried = handleTap(waitOutTransition(missed.state)).state;
    assert.equal(retried.phase, 'playing');
    assert.equal(retried.level, 2);
    assert.equal(retried.hitsInLevel, 0);
  });

  it('produces identical target sequences for identical Daily Ring dateKeys', () => {
    const run = (dateKey: string): number[] => {
      let { state } = startGame(createGameState('daily', { dateKey }));
      const angles: number[] = [state.target.angle];
      for (let i = 0; i < 20; i++) {
        state = tapPerfectOnTarget(state).state;
        angles.push(state.target.angle);
      }
      return angles;
    };

    const a = run('2026-12-26');
    const b = run('2026-12-26');
    const c = run('2026-12-27');

    assert.deepEqual(a, b);
    assert.notDeepEqual(a, c);
  });

  it('activates and drains Overdrive during consecutive Perfect hits', () => {
    let { state } = startGame(createGameState('endless'));
    let activated = false;
    for (let i = 0; i < 6; i++) {
      const res = tapPerfectOnTarget(state);
      state = res.state;
      if (res.events.some((e) => e.type === 'overdriveChange' && e.active)) {
        activated = true;
      }
    }
    assert.equal(activated, true);
    assert.equal(state.overdriveActive, true);

    const beforeDrain = state.overdriveCharge;
    const afterStep = stepSimulation(state, 0.05).state;
    assert.ok(afterStep.overdriveCharge < beforeDrain);
  });

  it('supports Surge double-pulse targets without flipping on first pulse', () => {
    let { state } = startGame(createGameState('surge', { seed: 777 }));
    let sawDouble = false;

    for (let i = 0; i < 60; i++) {
      if (state.target.isDouble && state.target.pulseStage === 1) {
        sawDouble = true;
        const dirBefore = state.direction;
        const angleBefore = state.target.angle;
        const firstTap = tapPerfectOnTarget(state);
        assert.equal(firstTap.state.direction, dirBefore);
        assert.equal(firstTap.state.target.angle, angleBefore);
        assert.equal(firstTap.state.target.pulseStage, 2);
        assert.ok(
          firstTap.events.some((e) => e.type === 'hit' && e.isDoubleFirst),
        );

        const secondTap = tapPerfectOnTarget(firstTap.state);
        assert.notEqual(secondTap.state.direction, dirBefore);
        state = secondTap.state;
        break;
      }
      state = tapPerfectOnTarget(state).state;
    }

    assert.equal(sawDouble, true, 'Surge should spawn at least one double-pulse target');
  });

  it('clamps dt <= 0.05s and respects pause/resume', () => {
    const { state } = startGame(createGameState('classic'));
    const bigStep = stepSimulation(state, 5.0).state;
    const clampedStep = stepSimulation(state, 0.05).state;
    assert.equal(bigStep.cursorAngle, clampedStep.cursorAngle);
    assert.equal(bigStep.elapsed, clampedStep.elapsed);

    // Trigger a judgment so lastJudgmentTimer is positive before pausing
    const hitState = {
      ...state,
      lastJudgment: 'perfect' as const,
      lastJudgmentTimer: 0.6,
    };
    const paused = setPaused(hitState, true).state;
    assert.equal(paused.phase, 'paused');
    const pausedStep = stepSimulation(paused, 0.05).state;
    assert.equal(pausedStep.cursorAngle, paused.cursorAngle);
    assert.equal(pausedStep.lastJudgmentTimer, 0.6);
    assert.equal(pausedStep.lastJudgment, 'perfect');
    assert.equal(handleTap(paused).state.phase, 'paused');

    const resumed = setPaused(paused, false).state;
    assert.equal(resumed.phase, 'playing');
  });

  it('prevents Classic retry score, hit, and perfect farming across failed attempts', () => {
    let { state } = startGame(createGameState('classic'));
    // Clear level 1 to earn baseline stats at level 2 entry
    state = tapPerfectOnTarget(state).state;
    assert.equal(state.phase, 'levelComplete');
    state = handleTap(waitOutTransition(state)).state;
    assert.equal(state.level, 2);

    const entryScore = state.score;
    const entryHits = state.totalHits;
    const entryPerfects = state.perfectCount;
    const entryMaxCombo = state.maxCombo;

    // Score a partial hit on level 2, then miss and retry twice
    for (let attempt = 0; attempt < 2; attempt++) {
      state = tapPerfectOnTarget(state).state;
      assert.ok(state.score > entryScore);
      assert.equal(state.hitsInLevel, 1);

      const missed = handleTap({
        ...state,
        cursorAngle: state.target.angle + Math.PI,
      }).state;
      assert.equal(missed.phase, 'gameOver');

      state = handleTap(waitOutTransition(missed)).state;
      assert.equal(state.phase, 'playing');
      assert.equal(state.level, 2);
      assert.equal(state.hitsInLevel, 0);
      assert.equal(state.score, entryScore);
      assert.equal(state.totalHits, entryHits);
      assert.equal(state.perfectCount, entryPerfects);
      assert.equal(state.maxCombo, entryMaxCombo);
      assert.equal(state.combo, 0);
    }
  });

  it('gives a fair human reaction window on Surge double-pulse stage 2 across all speeds', () => {
    assert.ok(DOUBLE_PULSE_WINDOW_SEC >= 0.25 && DOUBLE_PULSE_WINDOW_SEC <= 0.45);

    const base = startGame(createGameState('surge', { seed: 777 })).state;
    const speeds = [2.8, 3.36, 6.2];

    for (const speed of speeds) {
      // Simulate tapping stage 1 right on the trailing edge (worst case)
      const trailingEdge =
        base.target.angle + base.direction * base.targetHalfWidth;
      const stage1State: GameState = {
        ...base,
        angularSpeed: speed,
        cursorAngle: trailingEdge,
        target: { ...base.target, isDouble: true, pulseStage: 1 },
      };

      const afterFirst = handleTap(stage1State);
      assert.equal(afterFirst.state.phase, 'playing');
      assert.equal(afterFirst.state.target.pulseStage, 2);

      // Cursor remains hittable for 0.30s even at worst-case trailing edge and max speed
      let waited = afterFirst.state;
      for (let i = 0; i < 10; i++) {
        waited = stepSimulation(waited, 0.03).state;
        assert.equal(
          waited.phase,
          'playing',
          `Surge speed=${speed}: stage 2 expired too early at ${(i + 1) * 30}ms`,
        );
      }

      // Tapping stage 2 at 300ms succeeds cleanly and flips direction
      const secondTap = handleTap(waited);
      assert.equal(secondTap.state.phase, 'playing');
      assert.notEqual(secondTap.state.direction, stage1State.direction);
      assert.equal(secondTap.state.doublePulseTimer, 0);

      // Doing nothing past the hold window still properly triggers pass-by gameOver
      let expired = afterFirst.state;
      for (let i = 0; i < 20 && expired.phase === 'playing'; i++) {
        expired = stepSimulation(expired, 0.03).state;
      }
      assert.equal(expired.phase, 'gameOver', `Surge speed=${speed}: ignored stage 2 should eventually fail`);
    }
  });

  it('sanitizes non-finite, negative, zero, and fractional level values in createGameState', () => {
    const cases: Array<{ input: number; expectedLevel: number }> = [
      { input: NaN, expectedLevel: 1 },
      { input: Infinity, expectedLevel: 1 },
      { input: -Infinity, expectedLevel: 1 },
      { input: 0, expectedLevel: 1 },
      { input: -3, expectedLevel: 1 },
      { input: 2.9, expectedLevel: 2 },
    ];

    for (const { input, expectedLevel } of cases) {
      const state = createGameState('classic', { level: input });
      assert.equal(state.level, expectedLevel, `input=${String(input)}`);
      assert.equal(Number.isInteger(state.level), true);
      assert.ok(state.level >= 1);
      assert.equal(Number.isFinite(state.angularSpeed), true);
      assert.equal(Number.isFinite(state.target.angle), true);
      assert.ok(
        state.target.angle >= 0 && state.target.angle < TAU,
        `expected target.angle in [0, TAU), got ${state.target.angle}`,
      );
    }
  });
});

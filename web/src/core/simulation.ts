import {
  absArcDelta,
  isWithinAngleZone,
  normalizeAngle,
  sweptPastTarget,
  TAU,
} from './math.ts';
import {
  computeBaseSpeed,
  computeEffectiveSpeed,
  getModeConfig,
  getRequiredHits,
} from './modes.ts';
import { dateSeed, nextFloat, nextRange, todayDateKey } from './rng.ts';
import {
  computeOverdrive,
  computePoints,
  getMultiplier,
  judgeTiming,
  OVERDRIVE_DRAIN_PER_SEC,
} from './scoring.ts';
import type {
  Direction,
  GameMode,
  GameState,
  SimEvent,
  SimResult,
  TargetNode,
} from './types.ts';

export const MIN_REACTION_TIME_SEC = 0.45;
export const MAX_STEP_DT = 0.05;
export const TRANSITION_LOCK_SEC = 0.12;
export const JUDGMENT_DISPLAY_SEC = 0.6;
export const DOUBLE_PULSE_WINDOW_SEC = 0.4;
export const DEFAULT_START_ANGLE = -Math.PI / 2; // 12 o'clock on Canvas 2D

const DEFAULT_FALLBACK_SEED = 0x2026c13c;

function resolveSeed(
  mode: GameMode,
  options?: { seed?: number; dateKey?: string },
): { seed: number; dateKey: string } {
  const dateKey = options?.dateKey ?? todayDateKey();
  if (mode === 'daily') {
    return { seed: dateSeed(dateKey), dateKey };
  }
  const seed = options?.seed ?? DEFAULT_FALLBACK_SEED;
  return { seed: seed >>> 0 || 1, dateKey };
}

/**
 * Spawn a new target guaranteed to provide at least `MIN_REACTION_TIME_SEC`
 * of reaction time before the cursor reaches the target's leading edge.
 */
function spawnNextTarget(
  cursorAngle: number,
  direction: Direction,
  angularSpeed: number,
  targetHalfWidth: number,
  rngState: number,
  mode: GameMode,
  elapsed: number,
  totalHits: number,
): { target: TargetNode; nextRngState: number } {
  const minArc = Math.min(
    angularSpeed * MIN_REACTION_TIME_SEC + targetHalfWidth,
    Math.PI * 1.1,
  );
  // Keep maximum arc well inside a full lap so targets always feel responsive.
  const maxArc = Math.max(
    minArc + 0.18,
    Math.min(TAU - Math.max(minArc, 0.95), 4.4),
  );

  const arcSample = nextRange(rngState, minArc, maxArc);
  const angle = normalizeAngle(cursorAngle + direction * arcSample.value);

  let nextRngState = arcSample.nextState;
  let isDouble = false;
  if (getModeConfig(mode).allowDoublePulse && totalHits > 0) {
    const doubleRoll = nextFloat(nextRngState);
    nextRngState = doubleRoll.nextState;
    isDouble = doubleRoll.value < 0.28;
  }

  const target: TargetNode = {
    angle,
    radiusScale: 1,
    spawnedAt: elapsed,
    ...(isDouble ? { isDouble: true, pulseStage: 1 as const } : {}),
  };

  return { target, nextRngState };
}

function buildFreshLevelState(
  mode: GameMode,
  level: number,
  seed: number,
  dateKey: string,
  rngState: number,
  options?: {
    score?: number;
    totalHits?: number;
    combo?: number;
    maxCombo?: number;
    perfectCount?: number;
    elapsed?: number;
    phase?: GameState['phase'];
  },
): GameState {
  const cfg = getModeConfig(mode);
  const cursorAngle = normalizeAngle(DEFAULT_START_ANGLE);
  const direction: Direction = 1;
  const totalHits = options?.totalHits ?? 0;
  const score = options?.score ?? 0;
  const combo = options?.combo ?? 0;
  const maxCombo = options?.maxCombo ?? 0;
  const perfectCount = options?.perfectCount ?? 0;
  const baseSpeed = computeBaseSpeed(mode, level, totalHits);
  const angularSpeed = computeEffectiveSpeed(mode, baseSpeed, totalHits, 0);
  const targetHalfWidth = cfg.targetHalfWidth;
  const perfectHalfWidth = targetHalfWidth * cfg.perfectRatio;
  const greatHalfWidth = targetHalfWidth * cfg.greatRatio;
  const elapsed = options?.elapsed ?? 0;

  const { target, nextRngState } = spawnNextTarget(
    cursorAngle,
    direction,
    angularSpeed,
    targetHalfWidth,
    rngState,
    mode,
    elapsed,
    totalHits,
  );

  return {
    phase: options?.phase ?? 'title',
    mode,
    direction,
    cursorAngle,
    angularSpeed,
    baseSpeed,
    target,
    targetHalfWidth,
    perfectHalfWidth,
    greatHalfWidth,
    enteredTargetZone: false,
    level,
    hitsInLevel: 0,
    requiredHits: getRequiredHits(mode, level),
    totalHits,
    score,
    combo,
    maxCombo,
    multiplier: getMultiplier(combo),
    overdriveCharge: 0,
    overdriveActive: false,
    perfectStreak: 0,
    perfectCount,
    transitionTimer: 0,
    elapsed,
    rngState: nextRngState,
    seed,
    dateKey,
    lastJudgment: null,
    lastJudgmentTimer: 0,
    doublePulseTimer: 0,
    levelStartScore: score,
    levelStartTotalHits: totalHits,
    levelStartPerfectCount: perfectCount,
    levelStartMaxCombo: maxCombo,
    levelStartCombo: combo,
  };
}

export function createGameState(
  mode: GameMode = 'classic',
  options?: { seed?: number; dateKey?: string; level?: number },
): GameState {
  const { seed, dateKey } = resolveSeed(mode, options);
  const startLevel = Number.isFinite(options?.level)
    ? Math.max(1, Math.floor(options!.level!))
    : 1;
  return buildFreshLevelState(mode, startLevel, seed, dateKey, seed, {
    phase: 'title',
  });
}

export function startGame(state: GameState): SimResult {
  if (state.phase === 'playing') {
    return { state, events: [] };
  }
  const nextState = buildFreshLevelState(
    state.mode,
    state.mode === 'classic' ? state.level : 1,
    state.seed,
    state.dateKey,
    state.mode === 'daily' ? state.seed : state.rngState,
    { phase: 'playing' },
  );
  return {
    state: nextState,
    events: [
      { type: 'start', mode: nextState.mode },
      { type: 'targetSpawn', target: nextState.target },
    ],
  };
}

export function setMode(
  state: GameState,
  mode: GameMode,
  options?: { dateKey?: string; seed?: number },
): SimResult {
  const { seed, dateKey } = resolveSeed(mode, {
    dateKey: options?.dateKey ?? state.dateKey,
    seed: options?.seed ?? (mode === 'daily' ? undefined : state.seed),
  });
  const nextState = buildFreshLevelState(mode, 1, seed, dateKey, seed, {
    phase: 'title',
  });
  return {
    state: nextState,
    events: [{ type: 'targetSpawn', target: nextState.target }],
  };
}

export function setPaused(state: GameState, paused: boolean): SimResult {
  if (paused && state.phase === 'playing') {
    return { state: { ...state, phase: 'paused' }, events: [] };
  }
  if (!paused && state.phase === 'paused') {
    return { state: { ...state, phase: 'playing' }, events: [] };
  }
  return { state, events: [] };
}

export function restartCurrent(state: GameState): SimResult {
  const cfg = getModeConfig(state.mode);
  const isDaily = state.mode === 'daily';
  const keepClassicLevel = cfg.retrySameLevelOnMiss && state.mode === 'classic';
  const nextLevel = keepClassicLevel ? state.level : 1;
  const nextSeed = isDaily ? dateSeed(state.dateKey) : state.seed;
  const nextRng = isDaily ? nextSeed : state.rngState;

  const nextState = buildFreshLevelState(
    state.mode,
    nextLevel,
    nextSeed,
    state.dateKey,
    nextRng,
    {
      phase: 'playing',
      // Restore level-entry snapshot on Classic retry so failed attempts cannot farm score/hits.
      score: keepClassicLevel ? (state.levelStartScore ?? 0) : 0,
      totalHits: keepClassicLevel ? (state.levelStartTotalHits ?? 0) : 0,
      maxCombo: keepClassicLevel ? (state.levelStartMaxCombo ?? 0) : 0,
      perfectCount: keepClassicLevel ? (state.levelStartPerfectCount ?? 0) : 0,
      combo: keepClassicLevel ? (state.levelStartCombo ?? 0) : 0,
    },
  );
  return {
    state: nextState,
    events: [
      { type: 'start', mode: nextState.mode },
      { type: 'targetSpawn', target: nextState.target },
    ],
  };
}

export function stepSimulation(state: GameState, rawDt: number): SimResult {
  if (state.phase === 'paused') {
    return { state, events: [] };
  }

  const dt = Math.max(0, Math.min(Number.isFinite(rawDt) ? rawDt : 0, MAX_STEP_DT));
  if (dt === 0) return { state, events: [] };

  const lastJudgmentTimer = Math.max(0, state.lastJudgmentTimer - dt);
  const lastJudgment = lastJudgmentTimer > 0 ? state.lastJudgment : null;

  if (state.phase === 'levelComplete' || state.phase === 'gameOver') {
    return {
      state: {
        ...state,
        transitionTimer: Math.max(0, state.transitionTimer - dt),
        lastJudgmentTimer,
        lastJudgment,
      },
      events: [],
    };
  }

  // Gentle living-preview orbit on title screen (no pass-by loss).
  if (state.phase === 'title') {
    const idleSpeed = Math.min(1.15, state.baseSpeed * 0.48);
    return {
      state: {
        ...state,
        cursorAngle: normalizeAngle(
          state.cursorAngle + state.direction * idleSpeed * dt,
        ),
        elapsed: state.elapsed + dt,
        lastJudgmentTimer,
        lastJudgment,
      },
      events: [],
    };
  }

  // Active 'playing' phase
  const events: SimEvent[] = [];
  const elapsed = state.elapsed + dt;

  // Drain overdrive while active.
  let overdriveCharge = state.overdriveCharge;
  let overdriveActive = state.overdriveActive;
  if (overdriveActive) {
    overdriveCharge = Math.max(0, overdriveCharge - OVERDRIVE_DRAIN_PER_SEC * dt);
    if (overdriveCharge === 0) {
      overdriveActive = false;
      events.push({ type: 'overdriveChange', active: false, charge: 0 });
    }
  }

  // Hold cursor smoothly in place during Surge double-pulse stage 2 beat window.
  const holdTimer = state.doublePulseTimer ?? 0;
  let doublePulseTimer = 0;
  let moveDt = dt;
  if (holdTimer > 0) {
    if (dt < holdTimer) {
      return {
        state: {
          ...state,
          doublePulseTimer: holdTimer - dt,
          overdriveCharge,
          overdriveActive,
          elapsed,
          lastJudgmentTimer,
          lastJudgment,
        },
        events,
      };
    }
    moveDt = dt - holdTimer;
    doublePulseTimer = 0;
  }

  const prevAngle = state.cursorAngle;
  const nextAngle = normalizeAngle(
    prevAngle + state.direction * state.angularSpeed * moveDt,
  );
  const insideZone = isWithinAngleZone(
    nextAngle,
    state.target.angle,
    state.targetHalfWidth,
  );
  const enteredTargetZone = state.enteredTargetZone || insideZone;

  const passed = sweptPastTarget(
    prevAngle,
    nextAngle,
    state.target.angle,
    state.direction,
    state.targetHalfWidth,
  );

  if (passed) {
    const cfg = getModeConfig(state.mode);
    if (cfg.failOnPass) {
      events.push({ type: 'miss', angle: nextAngle, reason: 'passed' });
      events.push({
        type: 'gameOver',
        mode: state.mode,
        level: state.level,
        score: state.score,
        hits: state.totalHits,
        perfectCount: state.perfectCount,
        maxCombo: state.maxCombo,
      });
      return {
        state: {
          ...state,
          phase: 'gameOver',
          cursorAngle: nextAngle,
          enteredTargetZone: false,
          combo: 0,
          multiplier: 1,
          perfectStreak: 0,
          overdriveCharge: 0,
          overdriveActive: false,
          transitionTimer: TRANSITION_LOCK_SEC,
          elapsed,
          lastJudgment: 'miss',
          lastJudgmentTimer: JUDGMENT_DISPLAY_SEC,
          doublePulseTimer: 0,
        },
        events,
      };
    }

    // Zen mode: pass smoothly and keep flowing.
    return {
      state: {
        ...state,
        cursorAngle: nextAngle,
        enteredTargetZone: false,
        overdriveCharge,
        overdriveActive,
        elapsed,
        lastJudgmentTimer,
        lastJudgment,
        doublePulseTimer,
      },
      events,
    };
  }

  return {
    state: {
      ...state,
      cursorAngle: nextAngle,
      enteredTargetZone,
      overdriveCharge,
      overdriveActive,
      elapsed,
      lastJudgmentTimer,
      lastJudgment,
      doublePulseTimer,
    },
    events,
  };
}

export function handleTap(state: GameState): SimResult {
  if (state.phase === 'title') {
    return startGame(state);
  }

  if (state.phase === 'paused') {
    return { state, events: [] };
  }

  // Guard against the legacy 2018 transition-tap soft-lock.
  if (state.phase === 'levelComplete') {
    if (state.transitionTimer > 0) return { state, events: [] };
    const nextLevel = state.level + 1;
    const nextState = buildFreshLevelState(
      state.mode,
      nextLevel,
      state.seed,
      state.dateKey,
      state.rngState,
      {
        phase: 'playing',
        score: state.score,
        totalHits: state.totalHits,
        maxCombo: state.maxCombo,
        perfectCount: state.perfectCount,
        elapsed: state.elapsed,
      },
    );
    return {
      state: nextState,
      events: [
        { type: 'start', mode: nextState.mode },
        { type: 'targetSpawn', target: nextState.target },
      ],
    };
  }

  if (state.phase === 'gameOver') {
    if (state.transitionTimer > 0) return { state, events: [] };
    return restartCurrent(state);
  }

  // Active 'playing' phase tap handling
  const delta = absArcDelta(state.cursorAngle, state.target.angle);
  const judgment = judgeTiming(
    delta,
    state.perfectHalfWidth,
    state.greatHalfWidth,
    state.targetHalfWidth,
  );
  const cfg = getModeConfig(state.mode);
  const events: SimEvent[] = [];

  if (judgment === 'miss') {
    events.push({
      type: 'miss',
      angle: state.cursorAngle,
      reason: 'early_or_late',
    });

    if (!cfg.failOnMiss) {
      // Zen mode: never fails on mistimed tap.
      return {
        state: {
          ...state,
          lastJudgment: 'miss',
          lastJudgmentTimer: JUDGMENT_DISPLAY_SEC * 0.6,
        },
        events,
      };
    }

    events.push({
      type: 'gameOver',
      mode: state.mode,
      level: state.level,
      score: state.score,
      hits: state.totalHits,
      perfectCount: state.perfectCount,
      maxCombo: state.maxCombo,
    });
    return {
      state: {
        ...state,
        phase: 'gameOver',
        combo: 0,
        multiplier: 1,
        perfectStreak: 0,
        overdriveCharge: 0,
        overdriveActive: false,
        transitionTimer: TRANSITION_LOCK_SEC,
        lastJudgment: 'miss',
        lastJudgmentTimer: JUDGMENT_DISPLAY_SEC,
        doublePulseTimer: 0,
      },
      events,
    };
  }

  // Successful hit ('perfect' | 'great' | 'good')
  const combo = state.combo + 1;
  const maxCombo = Math.max(state.maxCombo, combo);
  const multiplier = getMultiplier(combo);
  const perfectStreak = judgment === 'perfect' ? state.perfectStreak + 1 : 0;
  const perfectCount = state.perfectCount + (judgment === 'perfect' ? 1 : 0);
  const overdrive = computeOverdrive(
    state.overdriveCharge,
    state.overdriveActive,
    judgment,
  );
  const points = computePoints(judgment, multiplier, overdrive.active);
  const score = state.score + points;

  if (overdrive.changed) {
    events.push({
      type: 'overdriveChange',
      active: overdrive.active,
      charge: overdrive.charge,
    });
  }

  // Handle Surge double-pulse first tap: keep target in place and hold cursor
  // briefly so stage 2 always gives a fair, rhythmic second-tap beat window.
  if (state.target.isDouble && state.target.pulseStage === 1) {
    const remaining = Math.max(0, state.requiredHits - state.hitsInLevel);
    events.push({
      type: 'hit',
      judgment,
      angle: state.cursorAngle,
      points,
      combo,
      multiplier,
      direction: state.direction,
      remaining,
      isDoubleFirst: true,
    });
    return {
      state: {
        ...state,
        target: { ...state.target, pulseStage: 2 },
        score,
        combo,
        maxCombo,
        multiplier,
        overdriveCharge: overdrive.charge,
        overdriveActive: overdrive.active,
        perfectStreak,
        perfectCount,
        lastJudgment: judgment,
        lastJudgmentTimer: JUDGMENT_DISPLAY_SEC,
        doublePulseTimer: DOUBLE_PULSE_WINDOW_SEC,
      },
      events,
    };
  }

  const hitsInLevel = state.hitsInLevel + 1;
  const totalHits = state.totalHits + 1;
  const nextDirection: Direction = state.direction === 1 ? -1 : 1;
  const remaining = Math.max(0, state.requiredHits - hitsInLevel);

  events.push({
    type: 'hit',
    judgment,
    angle: state.cursorAngle,
    points,
    combo,
    multiplier,
    direction: nextDirection,
    remaining,
  });

  // Classic level completion
  if (state.mode === 'classic' && hitsInLevel >= state.requiredHits) {
    events.push({
      type: 'levelComplete',
      level: state.level,
      score,
      perfectCount,
    });
    return {
      state: {
        ...state,
        phase: 'levelComplete',
        direction: nextDirection,
        hitsInLevel,
        totalHits,
        score,
        combo,
        maxCombo,
        multiplier,
        overdriveCharge: overdrive.charge,
        overdriveActive: overdrive.active,
        perfectStreak,
        perfectCount,
        enteredTargetZone: false,
        transitionTimer: TRANSITION_LOCK_SEC,
        lastJudgment: judgment,
        lastJudgmentTimer: JUDGMENT_DISPLAY_SEC,
      },
      events,
    };
  }

  events.push({
    type: 'reverse',
    direction: nextDirection,
    angle: state.cursorAngle,
  });

  const nextLevel =
    state.mode === 'classic' ? state.level : Math.floor(totalHits / 10) + 1;
  const nextHitsInLevel =
    state.mode === 'classic' ? hitsInLevel : totalHits % 10;
  const baseSpeed = computeBaseSpeed(state.mode, nextLevel, totalHits);
  const angularSpeed = computeEffectiveSpeed(
    state.mode,
    baseSpeed,
    totalHits,
    perfectStreak,
  );

  const { target, nextRngState } = spawnNextTarget(
    state.cursorAngle,
    nextDirection,
    angularSpeed,
    state.targetHalfWidth,
    state.rngState,
    state.mode,
    state.elapsed,
    totalHits,
  );

  events.push({ type: 'targetSpawn', target });

  return {
    state: {
      ...state,
      direction: nextDirection,
      angularSpeed,
      baseSpeed,
      target,
      enteredTargetZone: false,
      level: nextLevel,
      hitsInLevel: nextHitsInLevel,
      requiredHits: getRequiredHits(state.mode, nextLevel),
      totalHits,
      score,
      combo,
      maxCombo,
      multiplier,
      overdriveCharge: overdrive.charge,
      overdriveActive: overdrive.active,
      perfectStreak,
      perfectCount,
      rngState: nextRngState,
      lastJudgment: judgment,
      lastJudgmentTimer: JUDGMENT_DISPLAY_SEC,
      doublePulseTimer: 0,
    },
    events,
  };
}

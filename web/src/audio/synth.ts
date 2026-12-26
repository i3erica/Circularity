import type { AudioPackId, GameState, SimEvent } from '../core/types.ts';
import { getAudioPack, type AudioPackPreset } from './packs.ts';

export interface VolumeSettings {
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
}

export interface AudioEngine {
  unlock(): void;
  setPack(packId: AudioPackId): void;
  setVolumes(vols: VolumeSettings): void;
  handleEvents(events: readonly SimEvent[], state: GameState): void;
  destroy(): void;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

function resolveAudioContextCtor(): (new () => AudioContext) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

/**
 * 100% local procedural Web Audio synthesis engine.
 * Zero external audio files, zero network requests, graceful no-op in headless Node.
 */
export function createAudioEngine(): AudioEngine {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let musicGain: GainNode | null = null;
  let sfxGain: GainNode | null = null;

  // Ambient drone pad nodes
  let padRootOsc: OscillatorNode | null = null;
  let padFifthOsc: OscillatorNode | null = null;
  let padFilter: BiquadFilterNode | null = null;
  let padLevelGain: GainNode | null = null;

  let pack: AudioPackPreset = getAudioPack('sine-glass');
  let volumes: VolumeSettings = {
    master: 0.8,
    music: 0.55,
    sfx: 0.85,
    muted: false,
  };
  let destroyed = false;

  const applyVolumes = (): void => {
    if (!ctx || !masterGain || !musicGain || !sfxGain) return;
    const now = ctx.currentTime;
    const masterTarget = volumes.muted ? 0 : clamp01(volumes.master);
    const musicTarget = clamp01(volumes.music);
    const sfxTarget = clamp01(volumes.sfx);

    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(masterTarget, now, 0.03);

    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setTargetAtTime(musicTarget, now, 0.04);

    sfxGain.gain.cancelScheduledValues(now);
    sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.02);
  };

  const stopPad = (): void => {
    try {
      padRootOsc?.stop();
      padFifthOsc?.stop();
    } catch {
      // Oscillator may already be stopped.
    }
    padRootOsc?.disconnect();
    padFifthOsc?.disconnect();
    padFilter?.disconnect();
    padLevelGain?.disconnect();
    padRootOsc = null;
    padFifthOsc = null;
    padFilter = null;
    padLevelGain = null;
  };

  const startPad = (): void => {
    if (!ctx || !musicGain || destroyed) return;
    stopPad();

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = pack.padFilterHz;
    filter.Q.value = 0.8;

    const level = ctx.createGain();
    level.gain.value = 0.0001;

    const root = ctx.createOscillator();
    root.type = pack.padWave;
    root.frequency.value = pack.padRootHz;

    const fifth = ctx.createOscillator();
    fifth.type = pack.padWave;
    fifth.frequency.value = pack.padFifthHz;

    const fifthTrim = ctx.createGain();
    fifthTrim.gain.value = 0.52;

    root.connect(filter);
    fifth.connect(fifthTrim);
    fifthTrim.connect(filter);
    filter.connect(level);
    level.connect(musicGain);

    const now = ctx.currentTime;
    root.start(now);
    fifth.start(now);
    level.gain.setTargetAtTime(pack.padGain, now, 0.6);

    padRootOsc = root;
    padFifthOsc = fifth;
    padFilter = filter;
    padLevelGain = level;
  };

  const updatePadForState = (state: GameState): void => {
    if (!ctx || !padFilter || !padLevelGain) return;
    const now = ctx.currentTime;
    const comboNorm = Math.min(1, state.combo / 12);
    const activeFactor =
      state.phase === 'playing'
        ? 1
        : state.phase === 'title'
          ? 0.45
          : 0.25;
    const overdriveBoost = state.overdriveActive ? 1.45 : 1;

    const cutoff =
      pack.padFilterHz * (1 + comboNorm * 1.15) * (state.overdriveActive ? 1.4 : 1);
    padFilter.frequency.setTargetAtTime(cutoff, now, 0.28);
    padLevelGain.gain.setTargetAtTime(
      pack.padGain * activeFactor * (0.85 + comboNorm * 0.45) * overdriveBoost,
      now,
      0.24,
    );
  };

  const ensureContext = (): AudioContext | null => {
    if (destroyed) return null;
    if (!ctx) {
      const Ctor = resolveAudioContextCtor();
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
        masterGain = ctx.createGain();
        musicGain = ctx.createGain();
        sfxGain = ctx.createGain();

        musicGain.connect(masterGain);
        sfxGain.connect(masterGain);
        masterGain.connect(ctx.destination);

        applyVolumes();
        startPad();
      } catch {
        return null;
      }
    }
    return ctx;
  };

  const playNote = (
    freq: number,
    options: {
      wave?: OscillatorType;
      gain?: number;
      attack?: number;
      decay?: number;
      delay?: number;
      cutoff?: number;
      q?: number;
      detune?: number;
      targetBus?: 'sfx' | 'music';
    } = {},
  ): void => {
    const audioCtx = ctx;
    const bus = options.targetBus === 'music' ? musicGain : sfxGain;
    if (!audioCtx || !bus || audioCtx.state !== 'running') return;

    const now = audioCtx.currentTime + (options.delay ?? 0);
    const attack = options.attack ?? pack.attack;
    const decay = options.decay ?? pack.decay;
    const peak = (options.gain ?? 0.22) * pack.levelTrim;

    const osc = audioCtx.createOscillator();
    osc.type = options.wave ?? pack.hitWave;
    osc.frequency.setValueAtTime(freq, now);
    if (options.detune) {
      osc.detune.setValueAtTime(options.detune, now);
    }

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(options.cutoff ?? pack.filterCutoff, now);
    filter.Q.setValueAtTime(options.q ?? pack.filterQ, now);

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(Math.max(0.0002, peak), now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + attack + decay);

    osc.connect(filter);
    filter.connect(env);
    env.connect(bus);

    osc.start(now);
    osc.stop(now + attack + decay + 0.04);
  };

  const playHit = (combo: number, isPerfect: boolean, isGreat: boolean): void => {
    const scale = pack.scale;
    const idx = Math.max(0, combo - 1) % scale.length;
    const octaveShift = combo > scale.length ? 2 : 1;
    const freq = Math.min(2000, scale[idx] * octaveShift);

    // Primary melodic note
    playNote(freq, {
      gain: isPerfect ? 0.24 : isGreat ? 0.19 : 0.15,
    });

    // Subtle pack overtone voice
    playNote(freq * pack.overtoneRatio, {
      wave: pack.overtoneWave,
      gain: (isPerfect ? 0.24 : 0.15) * pack.overtoneGain,
      decay: pack.decay * 0.72,
    });

    // Crystalline fifth/bell transient on Perfect hits
    if (isPerfect) {
      playNote(freq * 1.5, {
        wave: 'sine',
        gain: 0.12,
        attack: 0.004,
        decay: pack.decay * 1.25,
        delay: 0.012,
        cutoff: 5200,
      });
    }

    // Combo rhythmic shimmer layer (5x+ soft pulse, 10x+ airy octave sparkle)
    if (combo >= 5 && combo % 2 === 0) {
      playNote(pack.padRootHz * 2, {
        wave: 'sine',
        gain: 0.075,
        attack: 0.01,
        decay: 0.28,
        cutoff: 900,
        targetBus: 'music',
      });
    }
    if (combo >= 10) {
      playNote(freq * 2, {
        wave: 'sine',
        gain: 0.055,
        attack: 0.015,
        decay: 0.42,
        delay: 0.04,
        cutoff: 4800,
        targetBus: 'music',
      });
    }
  };

  const playFlip = (): void => {
    playNote(pack.flipFreq, {
      wave: pack.flipWave,
      gain: 0.042,
      attack: 0.002,
      decay: 0.045,
      cutoff: 1600,
    });
  };

  const playMiss = (): void => {
    // Gentle damped glass thud — never a harsh buzzer
    playNote(pack.padRootHz * 1.12, {
      wave: 'triangle',
      gain: 0.22,
      attack: 0.006,
      decay: 0.28,
      cutoff: 460,
      q: 1.5,
    });
    playNote(pack.padRootHz * 0.75, {
      wave: 'sine',
      gain: 0.14,
      attack: 0.01,
      decay: 0.34,
      cutoff: 320,
    });
  };

  const playLevelComplete = (): void => {
    // Ascending major-9th arpeggio flourish
    const root = pack.scale[0] ?? 261.63;
    const ratios = [1, 1.25, 1.5, 1.875, 2.25];
    ratios.forEach((ratio, i) => {
      playNote(root * ratio, {
        wave: i === ratios.length - 1 ? 'sine' : pack.hitWave,
        gain: 0.16,
        attack: 0.008,
        decay: 0.62 + i * 0.08,
        delay: i * 0.065,
        cutoff: 4200,
      });
    });
  };

  const playOverdriveIgnite = (): void => {
    const root = pack.scale[0] ?? 261.63;
    playNote(root * 2, {
      wave: 'sine',
      gain: 0.14,
      attack: 0.02,
      decay: 0.7,
      cutoff: 4800,
    });
    playNote(root * 3, {
      wave: 'triangle',
      gain: 0.1,
      attack: 0.03,
      decay: 0.85,
      delay: 0.05,
      cutoff: 5200,
    });
  };

  return {
    unlock(): void {
      const audioCtx = ensureContext();
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {
          // Ignore resume errors before user gesture
        });
      }
      applyVolumes();
    },

    setPack(packId: AudioPackId): void {
      const next = getAudioPack(packId);
      if (next.id === pack.id) return;
      pack = next;
      if (ctx) {
        startPad();
      }
    },

    setVolumes(vols: VolumeSettings): void {
      volumes = {
        master: clamp01(vols.master),
        music: clamp01(vols.music),
        sfx: clamp01(vols.sfx),
        muted: Boolean(vols.muted),
      };
      applyVolumes();
    },

    handleEvents(events: readonly SimEvent[], state: GameState): void {
      if (!ctx || ctx.state !== 'running' || destroyed) return;

      updatePadForState(state);

      for (const ev of events) {
        switch (ev.type) {
          case 'hit':
            playHit(
              ev.combo,
              ev.judgment === 'perfect',
              ev.judgment === 'great',
            );
            break;
          case 'reverse':
            playFlip();
            break;
          case 'miss':
            playMiss();
            break;
          case 'levelComplete':
            playLevelComplete();
            break;
          case 'overdriveChange':
            if (ev.active) {
              playOverdriveIgnite();
            }
            break;
          case 'start':
            playNote(pack.scale[0] ?? 261.63, {
              wave: 'sine',
              gain: 0.11,
              attack: 0.01,
              decay: 0.25,
              cutoff: 2400,
            });
            break;
          default:
            break;
        }
      }
    },

    destroy(): void {
      destroyed = true;
      stopPad();
      if (ctx) {
        void ctx.close().catch(() => {
          // Ignore close errors
        });
        ctx = null;
      }
      masterGain = null;
      musicGain = null;
      sfxGain = null;
    },
  };
}

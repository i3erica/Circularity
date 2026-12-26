import type { AudioPackId } from '../core/types.ts';

export interface AudioPackPreset {
  id: AudioPackId;
  name: string;
  tagline: string;
  tier: 'free' | 'supporter';
  /** Pentatonic scale frequencies (Hz) starting from base tonic. */
  scale: readonly number[];
  /** Main hit voice waveform. */
  hitWave: OscillatorType;
  /** Optional overtone ratio & waveform layered for brightness. */
  overtoneRatio: number;
  overtoneWave: OscillatorType;
  overtoneGain: number;
  /** ADSR envelope (seconds) for hit notes. */
  attack: number;
  decay: number;
  /** Low-pass filter settings. */
  filterCutoff: number;
  filterQ: number;
  /** Ambient drone pad voicing. */
  padWave: OscillatorType;
  padRootHz: number;
  padFifthHz: number;
  padFilterHz: number;
  padGain: number;
  /** Flip tick character. */
  flipFreq: number;
  flipWave: OscillatorType;
  /** Optional vibrato depth in cents. */
  vibratoCents?: number;
  /** Master level compensation for this pack. */
  levelTrim: number;
}

export const FREE_AUDIO_PACK_IDS: readonly AudioPackId[] = [
  'sine-glass',
  'analog-warm',
];

export const SUPPORTER_AUDIO_PACK_IDS: readonly AudioPackId[] = [
  'marimba-wood',
  'chiptune-precision',
  'tibetan-harmonic',
];

export const AUDIO_PACKS: Record<AudioPackId, AudioPackPreset> = {
  'sine-glass': {
    id: 'sine-glass',
    name: 'Sine Glass',
    tagline: 'Minimalist crystalline mallet & bell',
    tier: 'free',
    // C major pentatonic
    scale: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0],
    hitWave: 'sine',
    overtoneRatio: 2.0,
    overtoneWave: 'triangle',
    overtoneGain: 0.22,
    attack: 0.005,
    decay: 0.34,
    filterCutoff: 3800,
    filterQ: 1.2,
    padWave: 'sine',
    padRootHz: 130.81,
    padFifthHz: 196.0,
    padFilterHz: 420,
    padGain: 0.08,
    flipFreq: 680,
    flipWave: 'sine',
    levelTrim: 1.0,
  },

  'analog-warm': {
    id: 'analog-warm',
    name: 'Analog Warm',
    tagline: 'Soft Juno-inspired filtered pluck',
    tier: 'free',
    // D major pentatonic
    scale: [293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0, 987.77],
    hitWave: 'triangle',
    overtoneRatio: 1.5,
    overtoneWave: 'sawtooth',
    overtoneGain: 0.14,
    attack: 0.008,
    decay: 0.38,
    filterCutoff: 1900,
    filterQ: 2.4,
    padWave: 'triangle',
    padRootHz: 146.83,
    padFifthHz: 220.0,
    padFilterHz: 360,
    padGain: 0.085,
    flipFreq: 480,
    flipWave: 'triangle',
    levelTrim: 0.92,
  },

  'marimba-wood': {
    id: 'marimba-wood',
    name: 'Marimba Wood',
    tagline: 'Warm rosewood acoustic resonance',
    tier: 'supporter',
    // F major pentatonic
    scale: [261.63, 293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99, 880.0],
    hitWave: 'sine',
    overtoneRatio: 3.98,
    overtoneWave: 'sine',
    overtoneGain: 0.18,
    attack: 0.003,
    decay: 0.22,
    filterCutoff: 2600,
    filterQ: 1.8,
    padWave: 'triangle',
    padRootHz: 174.61,
    padFifthHz: 261.63,
    padFilterHz: 320,
    padGain: 0.065,
    flipFreq: 360,
    flipWave: 'triangle',
    levelTrim: 1.05,
  },

  'chiptune-precision': {
    id: 'chiptune-precision',
    name: 'Chiptune Precision',
    tagline: 'Crisp arcade pulse & square sparkle',
    tier: 'supporter',
    // A minor / C pentatonic arcade feel
    scale: [329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66],
    hitWave: 'square',
    overtoneRatio: 2.0,
    overtoneWave: 'triangle',
    overtoneGain: 0.26,
    attack: 0.002,
    decay: 0.16,
    filterCutoff: 2800,
    filterQ: 1.1,
    padWave: 'triangle',
    padRootHz: 164.81,
    padFifthHz: 246.94,
    padFilterHz: 480,
    padGain: 0.055,
    flipFreq: 860,
    flipWave: 'square',
    levelTrim: 0.65,
  },

  'tibetan-harmonic': {
    id: 'tibetan-harmonic',
    name: 'Tibetan Harmonic',
    tagline: 'Singing bowl overtones & calm drift',
    tier: 'supporter',
    // G Lydian-pentatonic ethereal voicing
    scale: [196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25],
    hitWave: 'sine',
    overtoneRatio: 2.756,
    overtoneWave: 'sine',
    overtoneGain: 0.24,
    attack: 0.018,
    decay: 0.92,
    filterCutoff: 2400,
    filterQ: 2.2,
    padWave: 'sine',
    padRootHz: 98.0,
    padFifthHz: 146.83,
    padFilterHz: 290,
    padGain: 0.1,
    flipFreq: 420,
    flipWave: 'sine',
    vibratoCents: 6,
    levelTrim: 0.95,
  },
};

export function getAudioPack(id: AudioPackId): AudioPackPreset {
  return typeof id === 'string' && Object.hasOwn(AUDIO_PACKS, id)
    ? AUDIO_PACKS[id]
    : AUDIO_PACKS['sine-glass'];
}

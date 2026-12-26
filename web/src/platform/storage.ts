import type { AudioPackId, GameMode, ThemeId, TrailId } from '../core/types.ts';
import { AUDIO_PACKS } from '../audio/packs.ts';
import { THEMES, TRAILS } from '../render/themes.ts';

export const STATE_STORAGE_KEY = 'circularity.state.v1';
export const ENTITLEMENTS_STORAGE_KEY = 'circularity.entitlements.v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DailyBestRecord {
  score: number;
  hits: number;
  perfectCount: number;
}

export interface AudioSettings {
  master: number;
  music: number;
  sfx: number;
  muted: boolean;
}

export interface AccessibilitySettings {
  reducedMotion: boolean;
  reducedMotionExplicit: boolean;
  colorblindCues: boolean;
  hapticsEnabled: boolean;
}

export interface LifetimeStats {
  totalGames: number;
  totalHits: number;
  totalPerfects: number;
}

export interface PersistedState {
  version: 1;
  bestLevelClassic: number;
  bestScores: Record<GameMode, number>;
  dailyBest: Record<string, DailyBestRecord>;
  selectedMode: GameMode;
  selectedTheme: ThemeId;
  selectedTrail: TrailId;
  selectedAudioPack: AudioPackId;
  audio: AudioSettings;
  accessibility: AccessibilitySettings;
  stats: LifetimeStats;
}

export interface PersistedEntitlements {
  version: 1;
  supporter: boolean;
  previewMode: boolean;
  activatedAt?: string;
  keyHash?: string;
}

const VALID_MODES: readonly GameMode[] = [
  'classic',
  'endless',
  'surge',
  'daily',
  'zen',
];

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return globalThis.localStorage;
    }
  } catch {
    // Accessing localStorage can throw SecurityError in restricted contexts.
  }
  return null;
}

function clampUnit(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

function nonNegInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.floor(value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createDefaultPersistedState(): PersistedState {
  return {
    version: 1,
    bestLevelClassic: 1,
    bestScores: {
      classic: 0,
      endless: 0,
      surge: 0,
      daily: 0,
      zen: 0,
    },
    dailyBest: {},
    selectedMode: 'classic',
    selectedTheme: 'obsidian-cyan',
    selectedTrail: 'comet',
    selectedAudioPack: 'sine-glass',
    audio: {
      master: 0.75,
      music: 0.55,
      sfx: 0.85,
      muted: false,
    },
    accessibility: {
      reducedMotion: false,
      reducedMotionExplicit: false,
      colorblindCues: false,
      hapticsEnabled: true,
    },
    stats: {
      totalGames: 0,
      totalHits: 0,
      totalPerfects: 0,
    },
  };
}

export function createDefaultEntitlements(): PersistedEntitlements {
  return {
    version: 1,
    supporter: false,
    previewMode: false,
  };
}

export function sanitizePersistedState(raw: unknown): PersistedState {
  const defaults = createDefaultPersistedState();
  if (!isRecord(raw)) return defaults;

  const bestScores: Record<GameMode, number> = { ...defaults.bestScores };
  if (isRecord(raw.bestScores)) {
    for (const mode of VALID_MODES) {
      bestScores[mode] = nonNegInt(raw.bestScores[mode], 0);
    }
  }

  const dailyBest: Record<string, DailyBestRecord> = {};
  if (isRecord(raw.dailyBest)) {
    for (const [dateKey, entry] of Object.entries(raw.dailyBest)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !isRecord(entry)) continue;
      dailyBest[dateKey] = {
        score: nonNegInt(entry.score, 0),
        hits: nonNegInt(entry.hits, 0),
        perfectCount: nonNegInt(entry.perfectCount, 0),
      };
    }
  }

  const selectedMode =
    typeof raw.selectedMode === 'string' &&
    VALID_MODES.includes(raw.selectedMode as GameMode)
      ? (raw.selectedMode as GameMode)
      : defaults.selectedMode;

  const selectedTheme =
    typeof raw.selectedTheme === 'string' &&
    Object.hasOwn(THEMES, raw.selectedTheme)
      ? (raw.selectedTheme as ThemeId)
      : defaults.selectedTheme;

  const selectedTrail =
    typeof raw.selectedTrail === 'string' &&
    Object.hasOwn(TRAILS, raw.selectedTrail)
      ? (raw.selectedTrail as TrailId)
      : defaults.selectedTrail;

  const selectedAudioPack =
    typeof raw.selectedAudioPack === 'string' &&
    Object.hasOwn(AUDIO_PACKS, raw.selectedAudioPack)
      ? (raw.selectedAudioPack as AudioPackId)
      : defaults.selectedAudioPack;

  const rawAudio = isRecord(raw.audio) ? raw.audio : {};
  const audio: AudioSettings = {
    master: clampUnit(rawAudio.master, defaults.audio.master),
    music: clampUnit(rawAudio.music, defaults.audio.music),
    sfx: clampUnit(rawAudio.sfx, defaults.audio.sfx),
    muted: typeof rawAudio.muted === 'boolean' ? rawAudio.muted : false,
  };

  const rawA11y = isRecord(raw.accessibility) ? raw.accessibility : {};
  const accessibility: AccessibilitySettings = {
    reducedMotion:
      typeof rawA11y.reducedMotion === 'boolean'
        ? rawA11y.reducedMotion
        : defaults.accessibility.reducedMotion,
    reducedMotionExplicit:
      typeof rawA11y.reducedMotionExplicit === 'boolean'
        ? rawA11y.reducedMotionExplicit
        : defaults.accessibility.reducedMotionExplicit,
    colorblindCues:
      typeof rawA11y.colorblindCues === 'boolean'
        ? rawA11y.colorblindCues
        : defaults.accessibility.colorblindCues,
    hapticsEnabled:
      typeof rawA11y.hapticsEnabled === 'boolean'
        ? rawA11y.hapticsEnabled
        : defaults.accessibility.hapticsEnabled,
  };

  const rawStats = isRecord(raw.stats) ? raw.stats : {};
  const stats: LifetimeStats = {
    totalGames: nonNegInt(rawStats.totalGames, 0),
    totalHits: nonNegInt(rawStats.totalHits, 0),
    totalPerfects: nonNegInt(rawStats.totalPerfects, 0),
  };

  return {
    version: 1,
    bestLevelClassic: Math.max(1, nonNegInt(raw.bestLevelClassic, 1)),
    bestScores,
    dailyBest,
    selectedMode,
    selectedTheme,
    selectedTrail,
    selectedAudioPack,
    audio,
    accessibility,
    stats,
  };
}

export function sanitizeEntitlements(raw: unknown): PersistedEntitlements {
  const defaults = createDefaultEntitlements();
  if (!isRecord(raw)) return defaults;

  const supporter = raw.supporter === true;
  const previewMode = raw.previewMode === true;
  const activatedAt =
    typeof raw.activatedAt === 'string' && raw.activatedAt.length <= 64
      ? raw.activatedAt
      : undefined;
  const keyHash =
    typeof raw.keyHash === 'string' && /^[a-f0-9]{1,32}$/i.test(raw.keyHash)
      ? raw.keyHash
      : undefined;

  return {
    version: 1,
    supporter,
    previewMode,
    ...(activatedAt ? { activatedAt } : {}),
    ...(keyHash ? { keyHash } : {}),
  };
}

export function loadPersistedState(
  storage: StorageLike | null = getDefaultStorage(),
): PersistedState {
  if (!storage) return createDefaultPersistedState();
  try {
    const raw = storage.getItem(STATE_STORAGE_KEY);
    if (!raw) return createDefaultPersistedState();
    return sanitizePersistedState(JSON.parse(raw));
  } catch {
    return createDefaultPersistedState();
  }
}

export function savePersistedState(
  state: PersistedState,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadPersistedEntitlements(
  storage: StorageLike | null = getDefaultStorage(),
): PersistedEntitlements {
  if (!storage) return createDefaultEntitlements();
  try {
    const raw = storage.getItem(ENTITLEMENTS_STORAGE_KEY);
    if (!raw) return createDefaultEntitlements();
    return sanitizeEntitlements(JSON.parse(raw));
  } catch {
    return createDefaultEntitlements();
  }
}

export function savePersistedEntitlements(
  entitlements: PersistedEntitlements,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(ENTITLEMENTS_STORAGE_KEY, JSON.stringify(entitlements));
    return true;
  } catch {
    return false;
  }
}

export function clearPersistedEntitlements(
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(ENTITLEMENTS_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function formatStatsCsv(state: PersistedState): string {
  const lines: string[] = [
    'category,key,value',
    `stats,totalGames,${state.stats.totalGames}`,
    `stats,totalHits,${state.stats.totalHits}`,
    `stats,totalPerfects,${state.stats.totalPerfects}`,
    `best,classicLevel,${state.bestLevelClassic}`,
  ];
  for (const mode of VALID_MODES) {
    lines.push(`bestScore,${mode},${state.bestScores[mode]}`);
  }
  const dates = Object.keys(state.dailyBest).sort();
  for (const dateKey of dates) {
    const rec = state.dailyBest[dateKey];
    lines.push(
      `dailyBest,${dateKey},"score=${rec.score};hits=${rec.hits};perfects=${rec.perfectCount}"`,
    );
  }
  return lines.join('\n') + '\n';
}

function triggerLocalDownload(
  content: string,
  filename: string,
  mimeType: string,
): boolean {
  if (
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors.
      }
    }, 1000);
    return true;
  } catch {
    return false;
  }
}

export function exportStatsJson(state: PersistedState): boolean {
  const payload = {
    app: 'Circularity',
    exportedAt: new Date().toISOString(),
    ...state,
  };
  return triggerLocalDownload(
    JSON.stringify(payload, null, 2),
    'circularity-stats.json',
    'application/json',
  );
}

export function exportStatsCsv(state: PersistedState): boolean {
  return triggerLocalDownload(
    formatStatsCsv(state),
    'circularity-stats.csv',
    'text/csv;charset=utf-8',
  );
}

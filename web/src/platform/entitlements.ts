import type { AudioPackId, ThemeId, TrailId } from '../core/types.ts';
import { FREE_AUDIO_PACK_IDS } from '../audio/packs.ts';
import { FREE_THEME_IDS, FREE_TRAIL_IDS } from '../render/themes.ts';
import {
  clearPersistedEntitlements,
  createDefaultEntitlements,
  loadPersistedEntitlements,
  savePersistedEntitlements,
  type PersistedEntitlements,
  type StorageLike,
} from './storage.ts';

/**
 * Unambiguous 32-character uppercase alphabet (omits 0/O/1/I) for offline keys.
 */
const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const KEY_FORMAT_RE = /^CIRC-([A-Z2-9]{4})-([A-Z2-9]{4})-([A-Z2-9]{4})$/;
const KEY_DOMAIN_SALT = 'CIRCULARITY-2026-OFFLINE-V1';

export interface EntitlementStatus {
  supporter: boolean;
  previewMode: boolean;
  activatedAt?: string;
}

export interface ActivationResult {
  ok: boolean;
  error?: string;
}

export interface EntitlementService {
  isSupporter(): boolean;
  isThemeUnlocked(id: ThemeId): boolean;
  isTrailUnlocked(id: TrailId): boolean;
  isAudioPackUnlocked(id: AudioPackId): boolean;
  activateKey(key: string): ActivationResult;
  grantStoreEntitlement(productId?: string): void;
  setPreviewMode(enabled: boolean): void;
  resetEntitlements(): void;
  getStatus(): EntitlementStatus;
}

function fnv1aHash(input: string): number {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b) >>> 0;
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35) >>> 0;
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/**
 * Deterministic 4-character checksum derived from the first two key groups.
 * Used locally to verify offline Supporter license keys with zero network calls.
 */
export function computeKeyChecksum(group1: string, group2: string): string {
  const g1 = group1.trim().toUpperCase();
  const g2 = group2.trim().toUpperCase();
  const mixed = fnv1aHash(`${g1}:${g2}:${KEY_DOMAIN_SALT}`);
  let out = '';
  for (let i = 0; i < 4; i++) {
    const idx = (mixed >>> (i * 5)) & 31;
    out += KEY_ALPHABET[idx];
  }
  return out;
}

/**
 * Generates a syntactically and checksum-valid offline demo key for unit tests.
 */
export function generateValidDemoKey(seed = 'TEST'): string {
  const h1 = fnv1aHash(`G1:${seed}:${KEY_DOMAIN_SALT}`);
  const h2 = fnv1aHash(`G2:${seed}:${KEY_DOMAIN_SALT}`);
  let g1 = '';
  let g2 = '';
  for (let i = 0; i < 4; i++) {
    g1 += KEY_ALPHABET[(h1 >>> (i * 5)) & 31];
    g2 += KEY_ALPHABET[(h2 >>> (i * 5)) & 31];
  }
  const chk = computeKeyChecksum(g1, g2);
  return `CIRC-${g1}-${g2}-${chk}`;
}

function normalizeKey(raw: string): string {
  return raw.trim().toUpperCase();
}

export function createEntitlementService(options?: {
  storage?: StorageLike | null;
}): EntitlementService {
  const storage = options?.storage;
  let state: PersistedEntitlements = loadPersistedEntitlements(storage);

  const persist = (): void => {
    savePersistedEntitlements(state, storage);
  };

  const hasCosmeticAccess = (): boolean => state.supporter || state.previewMode;

  return {
    isSupporter(): boolean {
      return state.supporter;
    },

    isThemeUnlocked(id: ThemeId): boolean {
      return FREE_THEME_IDS.includes(id) || hasCosmeticAccess();
    },

    isTrailUnlocked(id: TrailId): boolean {
      return FREE_TRAIL_IDS.includes(id) || hasCosmeticAccess();
    },

    isAudioPackUnlocked(id: AudioPackId): boolean {
      return FREE_AUDIO_PACK_IDS.includes(id) || hasCosmeticAccess();
    },

    activateKey(rawKey: string): ActivationResult {
      if (typeof rawKey !== 'string') {
        return { ok: false, error: 'Enter a valid license key.' };
      }

      const cleaned = normalizeKey(rawKey);
      if (!cleaned) {
        return { ok: false, error: 'License key cannot be empty.' };
      }

      const match = KEY_FORMAT_RE.exec(cleaned);
      if (!match) {
        return {
          ok: false,
          error: 'Invalid format. Expected CIRC-XXXX-XXXX-XXXX.',
        };
      }

      const [, group1, group2, providedChecksum] = match;
      const expectedChecksum = computeKeyChecksum(group1, group2);
      if (providedChecksum !== expectedChecksum) {
        return {
          ok: false,
          error: 'License key checksum did not match.',
        };
      }

      state = {
        version: 1,
        supporter: true,
        previewMode: false,
        activatedAt: new Date().toISOString(),
        keyHash: fnv1aHash(cleaned).toString(16).padStart(8, '0'),
      };
      persist();
      return { ok: true };
    },

    grantStoreEntitlement(productId?: string): void {
      state = {
        version: 1,
        supporter: true,
        previewMode: false,
        activatedAt: state.activatedAt ?? new Date().toISOString(),
        ...(productId ? { keyHash: `sk:${productId.slice(-12)}` } : {}),
      };
      persist();
    },

    setPreviewMode(enabled: boolean): void {
      state = {
        ...state,
        previewMode: Boolean(enabled),
      };
      persist();
    },

    resetEntitlements(): void {
      state = createDefaultEntitlements();
      clearPersistedEntitlements(storage);
    },

    getStatus(): EntitlementStatus {
      return {
        supporter: state.supporter,
        previewMode: state.previewMode,
        ...(state.activatedAt ? { activatedAt: state.activatedAt } : {}),
      };
    },
  };
}

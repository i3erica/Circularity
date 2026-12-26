import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  computeKeyChecksum,
  createEntitlementService,
  generateValidDemoKey,
} from '../../src/platform/entitlements.ts';
import {
  ENTITLEMENTS_STORAGE_KEY,
  STATE_STORAGE_KEY,
  formatStatsCsv,
  loadPersistedEntitlements,
  loadPersistedState,
  createDefaultPersistedState,
  type StorageLike,
} from '../../src/platform/storage.ts';
import {
  FREE_THEME_IDS,
  SUPPORTER_THEME_IDS,
  FREE_TRAIL_IDS,
  SUPPORTER_TRAIL_IDS,
  getTheme,
  getTrail,
} from '../../src/render/themes.ts';
import {
  FREE_AUDIO_PACK_IDS,
  SUPPORTER_AUDIO_PACK_IDS,
  getAudioPack,
} from '../../src/audio/packs.ts';

function createMemoryStorage(initial?: Record<string, string>): StorageLike {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function createThrowingStorage(): StorageLike {
  return {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  };
}

describe('EntitlementService & offline license verification', () => {
  it('unlocks only free themes, trails, and audio packs by default', () => {
    const storage = createMemoryStorage();
    const svc = createEntitlementService({ storage });

    assert.equal(svc.isSupporter(), false);
    assert.deepEqual(svc.getStatus(), { supporter: false, previewMode: false });

    for (const id of FREE_THEME_IDS) assert.equal(svc.isThemeUnlocked(id), true);
    for (const id of SUPPORTER_THEME_IDS) assert.equal(svc.isThemeUnlocked(id), false);

    for (const id of FREE_TRAIL_IDS) assert.equal(svc.isTrailUnlocked(id), true);
    for (const id of SUPPORTER_TRAIL_IDS) assert.equal(svc.isTrailUnlocked(id), false);

    for (const id of FREE_AUDIO_PACK_IDS) assert.equal(svc.isAudioPackUnlocked(id), true);
    for (const id of SUPPORTER_AUDIO_PACK_IDS) {
      assert.equal(svc.isAudioPackUnlocked(id), false);
    }
  });

  it('activates a valid offline license key and persists supporter status', () => {
    const storage = createMemoryStorage();
    const svc = createEntitlementService({ storage });
    const key = generateValidDemoKey('EMMA2026');

    const res = svc.activateKey(key);
    assert.equal(res.ok, true);
    assert.equal(svc.isSupporter(), true);
    assert.ok(svc.getStatus().activatedAt);

    for (const id of SUPPORTER_THEME_IDS) assert.equal(svc.isThemeUnlocked(id), true);
    for (const id of SUPPORTER_TRAIL_IDS) assert.equal(svc.isTrailUnlocked(id), true);
    for (const id of SUPPORTER_AUDIO_PACK_IDS) {
      assert.equal(svc.isAudioPackUnlocked(id), true);
    }

    // Re-instantiating from same storage keeps unlocked state.
    const reloaded = createEntitlementService({ storage });
    assert.equal(reloaded.isSupporter(), true);
  });

  it('accepts case-insensitive and whitespace-padded valid keys', () => {
    const storage = createMemoryStorage();
    const svc = createEntitlementService({ storage });
    const key = generateValidDemoKey('LOWERCASE');
    const res = svc.activateKey(`  ${key.toLowerCase()}  `);
    assert.equal(res.ok, true);
    assert.equal(svc.isSupporter(), true);
  });

  it('rejects empty, malformed, injection, and wrong-checksum keys cleanly', () => {
    const storage = createMemoryStorage();
    const svc = createEntitlementService({ storage });

    assert.equal(svc.activateKey('').ok, false);
    assert.equal(svc.activateKey('   ').ok, false);
    assert.equal(svc.activateKey('CIRC-ABCD-EFGH').ok, false);
    assert.equal(svc.activateKey('CIRC-0000-1111-OOOO').ok, false);
    assert.equal(svc.activateKey('<script>alert(1)</script>').ok, false);
    assert.equal(svc.activateKey("'; DROP TABLE users; --").ok, false);

    // Tamper checksum group
    const valid = generateValidDemoKey('TAMPER');
    const parts = valid.split('-');
    const badChk = parts[3] === 'AAAA' ? 'BBBB' : 'AAAA';
    const tampered = `${parts[0]}-${parts[1]}-${parts[2]}-${badChk}`;
    const tamperedRes = svc.activateKey(tampered);
    assert.equal(tamperedRes.ok, false);
    assert.match(tamperedRes.error ?? '', /checksum/i);

    assert.equal(svc.isSupporter(), false);
  });

  it('supports deterministic checksum calculation', () => {
    const c1 = computeKeyChecksum('ABCD', 'EFGH');
    const c2 = computeKeyChecksum('abcd', ' efgh ');
    const c3 = computeKeyChecksum('ABCD', 'EFGJ');
    assert.equal(c1.length, 4);
    assert.equal(c1, c2);
    assert.notEqual(c1, c3);
  });

  it('grants temporary cosmetic access in preview mode without granting supporter status', () => {
    const storage = createMemoryStorage();
    const svc = createEntitlementService({ storage });

    svc.setPreviewMode(true);
    assert.equal(svc.isSupporter(), false);
    assert.equal(svc.getStatus().previewMode, true);
    for (const id of SUPPORTER_THEME_IDS) assert.equal(svc.isThemeUnlocked(id), true);

    svc.setPreviewMode(false);
    for (const id of SUPPORTER_THEME_IDS) assert.equal(svc.isThemeUnlocked(id), false);
  });

  it('resets entitlements cleanly and re-locks supporter items', () => {
    const storage = createMemoryStorage();
    const svc = createEntitlementService({ storage });
    svc.activateKey(generateValidDemoKey('RESET'));
    assert.equal(svc.isSupporter(), true);

    svc.resetEntitlements();
    assert.equal(svc.isSupporter(), false);
    assert.equal(storage.getItem(ENTITLEMENTS_STORAGE_KEY), null);
    for (const id of SUPPORTER_THEME_IDS) assert.equal(svc.isThemeUnlocked(id), false);
  });
});

describe('Storage resilience & CSV export', () => {
  it('recovers gracefully from corrupt JSON in both storage keys', () => {
    const storage = createMemoryStorage({
      [STATE_STORAGE_KEY]: '{not valid json!!!',
      [ENTITLEMENTS_STORAGE_KEY]: '[{"bad":true}]',
    });

    const state = loadPersistedState(storage);
    assert.equal(state.version, 1);
    assert.equal(state.selectedMode, 'classic');
    assert.equal(state.selectedTheme, 'obsidian-cyan');

    const ent = loadPersistedEntitlements(storage);
    assert.equal(ent.supporter, false);
    assert.equal(ent.previewMode, false);
  });

  it('sanitizes invalid fields inside otherwise valid JSON', () => {
    const storage = createMemoryStorage({
      [STATE_STORAGE_KEY]: JSON.stringify({
        selectedMode: 'unknown-mode',
        selectedTheme: 'hacker-theme',
        bestLevelClassic: -10,
        audio: { master: 99, music: -2, sfx: 'loud', muted: 'yes' },
        dailyBest: {
          '2026-12-26': { score: 500, hits: 10, perfectCount: 4 },
          'bad-date': { score: 999999, hits: 99, perfectCount: 99 },
        },
      }),
    });

    const state = loadPersistedState(storage);
    assert.equal(state.selectedMode, 'classic');
    assert.equal(state.selectedTheme, 'obsidian-cyan');
    assert.equal(state.bestLevelClassic, 1);
    assert.equal(state.audio.master, 1);
    assert.equal(state.audio.music, 0);
    assert.equal(state.audio.sfx, 0.85);
    assert.equal(state.audio.muted, false);
    assert.deepEqual(state.dailyBest['2026-12-26'], {
      score: 500,
      hits: 10,
      perfectCount: 4,
    });
    assert.equal(state.dailyBest['bad-date'], undefined);
  });

  it('handles unavailable or throwing storage without crashing', () => {
    const badStorage = createThrowingStorage();
    const svc = createEntitlementService({ storage: badStorage });
    assert.equal(svc.isSupporter(), false);
    assert.equal(svc.activateKey(generateValidDemoKey('SAFE')).ok, true);
    assert.equal(svc.isSupporter(), true);
    assert.equal(loadPersistedState(badStorage).version, 1);
  });

  it('formats local stats as valid CSV', () => {
    const state = createDefaultPersistedState();
    state.stats.totalGames = 3;
    state.stats.totalHits = 25;
    state.stats.totalPerfects = 12;
    state.bestLevelClassic = 5;
    state.dailyBest['2026-12-26'] = { score: 1200, hits: 8, perfectCount: 5 };

    const csv = formatStatsCsv(state);
    assert.match(csv, /^category,key,value/m);
    assert.match(csv, /stats,totalGames,3/);
    assert.match(csv, /best,classicLevel,5/);
    assert.match(csv, /dailyBest,2026-12-26,"score=1200;hits=8;perfects=5"/);
  });

  it('rejects Object.prototype keys in storage and direct cosmetic getters', () => {
    const storage = createMemoryStorage({
      [STATE_STORAGE_KEY]: JSON.stringify({
        version: 1,
        selectedTheme: 'toString',
        selectedTrail: 'constructor',
        selectedAudioPack: '__proto__',
      }),
    });

    const state = loadPersistedState(storage);
    assert.equal(state.selectedTheme, 'obsidian-cyan');
    assert.equal(state.selectedTrail, 'comet');
    assert.equal(state.selectedAudioPack, 'sine-glass');

    for (const key of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
      const theme = getTheme(key as never);
      assert.equal(typeof theme, 'object');
      assert.equal(theme.id, 'obsidian-cyan');

      const trail = getTrail(key as never);
      assert.equal(typeof trail, 'object');
      assert.equal(trail.id, 'comet');

      const pack = getAudioPack(key as never);
      assert.equal(typeof pack, 'object');
      assert.equal(pack.id, 'sine-glass');
    }
  });
});

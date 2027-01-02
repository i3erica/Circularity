import './ui/styles.css';

import {
  createGameState,
  formatDailyShareCard,
  handleTap,
  setMode,
  setPaused,
  type AudioPackId,
  type GameMode,
  type GameState,
  type SimEvent,
  type ThemeId,
  type TrailId,
  stepSimulation,
  todayDateKey,
} from './core/index.ts';
import { createRenderer, getTheme } from './render/index.ts';
import { createAudioEngine } from './audio/index.ts';
import {
  checkStoreKitEntitlements,
  copyTextToClipboard,
  createEntitlementService,
  createHapticsAdapter,
  exportStatsCsv,
  exportStatsJson,
  FALLBACK_STOREKIT_PRODUCTS,
  isNativeIos,
  listenStoreKitEntitlements,
  loadPersistedState,
  loadStoreKitProducts,
  purchaseStoreKitProduct,
  restoreStoreKitPurchases,
  savePersistedState,
  type AccessibilitySettings,
  type AudioSettings,
  type StoreKitProduct,
} from './platform/index.ts';
import { createDrawer, createHud } from './ui/index.ts';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    tag === 'BUTTON' ||
    tag === 'A' ||
    target.isContentEditable
  );
}

function registerOfflineServiceWorker(): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (!('serviceWorker' in navigator)) return;
  const protocol = window.location.protocol;
  if (protocol !== 'http:' && protocol !== 'https:') return;

  window.addEventListener('load', () => {
    try {
      void navigator.serviceWorker.register('./sw.js').catch(() => {
        // Ignore SW registration failures in restricted or preview contexts.
      });
    } catch {
      // Ignore unexpected registration errors.
    }
  });
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud-root');
  const drawerRoot = document.getElementById('drawer-root');
  if (!canvas || !hudRoot || !drawerRoot) return;

  const persisted = loadPersistedState();
  const entitlements = createEntitlementService();
  const iosNative = isNativeIos();
  let storeProducts: StoreKitProduct[] = iosNative
    ? [...FALLBACK_STOREKIT_PRODUCTS]
    : [];
  let storeBusy = false;

  // Respect OS reduced-motion preference as initial default if user hasn't toggled.
  if (
    !persisted.accessibility.reducedMotionExplicit &&
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function'
  ) {
    try {
      persisted.accessibility.reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches;
    } catch {
      // Ignore matchMedia errors.
    }
  }

  let activeTheme: ThemeId = entitlements.isThemeUnlocked(persisted.selectedTheme)
    ? persisted.selectedTheme
    : 'obsidian-cyan';
  let activeTrail: TrailId = entitlements.isTrailUnlocked(persisted.selectedTrail)
    ? persisted.selectedTrail
    : 'comet';
  let activeAudioPack: AudioPackId = entitlements.isAudioPackUnlocked(
    persisted.selectedAudioPack,
  )
    ? persisted.selectedAudioPack
    : 'sine-glass';

  let gameState: GameState = createGameState(persisted.selectedMode, {
    dateKey: todayDateKey(),
  });
  let drawerOpen = false;
  let autoPausedForDrawer = false;
  let rafId: number | null = null;
  let lastFrameTime = performance.now();

  const renderer = createRenderer(canvas);
  const audio = createAudioEngine();
  const haptics = createHapticsAdapter({
    enabled: persisted.accessibility.hapticsEnabled,
    reducedMotion: persisted.accessibility.reducedMotion,
  });

  const applyThemeCss = (themeId: ThemeId): void => {
    const palette = getTheme(themeId);
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--bg', palette.bgEdge);
    rootStyle.setProperty('--accent', palette.uiAccent);
    rootStyle.setProperty('--text', palette.uiText);
    rootStyle.setProperty('--muted', palette.uiMuted);
  };

  const applyAccessibility = (): void => {
    document.documentElement.setAttribute(
      'data-reduced-motion',
      String(persisted.accessibility.reducedMotion),
    );
    renderer.setOptions({
      reducedMotion: persisted.accessibility.reducedMotion,
      colorblindCues: persisted.accessibility.colorblindCues,
    });
    haptics.setEnabled(persisted.accessibility.hapticsEnabled);
    haptics.setReducedMotion(persisted.accessibility.reducedMotion);
  };

  renderer.setTheme(activeTheme);
  renderer.setTrail(activeTrail);
  applyThemeCss(activeTheme);
  applyAccessibility();
  audio.setPack(activeAudioPack);
  audio.setVolumes(persisted.audio);

  const getBestValue = (): number => {
    if (gameState.mode === 'classic') {
      return Math.max(persisted.bestLevelClassic, gameState.level);
    }
    return Math.max(persisted.bestScores[gameState.mode], gameState.score);
  };

  const persist = (): void => {
    savePersistedState(persisted);
  };

  const handleEvents = (events: SimEvent[]): void => {
    if (events.length === 0) return;

    renderer.handleEvents(events, gameState);
    audio.handleEvents(events, gameState);
    haptics.handleEvents(events, gameState);

    let shouldSave = false;
    for (const ev of events) {
      switch (ev.type) {
        case 'start':
          persisted.stats.totalGames += 1;
          shouldSave = true;
          break;
        case 'hit':
          persisted.stats.totalHits += 1;
          if (ev.judgment === 'perfect') {
            persisted.stats.totalPerfects += 1;
          }
          if (gameState.score > persisted.bestScores[gameState.mode]) {
            persisted.bestScores[gameState.mode] = gameState.score;
            shouldSave = true;
          }
          break;
        case 'levelComplete':
          if (ev.level + 1 > persisted.bestLevelClassic) {
            persisted.bestLevelClassic = ev.level + 1;
          }
          if (ev.score > persisted.bestScores.classic) {
            persisted.bestScores.classic = ev.score;
          }
          shouldSave = true;
          break;
        case 'gameOver': {
          if (ev.mode === 'classic' && ev.level > persisted.bestLevelClassic) {
            persisted.bestLevelClassic = ev.level;
          }
          if (ev.score > persisted.bestScores[ev.mode]) {
            persisted.bestScores[ev.mode] = ev.score;
          }
          if (ev.mode === 'daily') {
            const prev = persisted.dailyBest[gameState.dateKey];
            if (!prev || ev.score > prev.score || ev.hits > prev.hits) {
              persisted.dailyBest[gameState.dateKey] = {
                score: Math.max(prev?.score ?? 0, ev.score),
                hits: Math.max(prev?.hits ?? 0, ev.hits),
                perfectCount: Math.max(prev?.perfectCount ?? 0, ev.perfectCount),
              };
            }
          }
          shouldSave = true;
          break;
        }
        default:
          break;
      }
    }

    if (shouldSave) {
      persist();
    }
  };

  const syncUi = (): void => {
    hud.update({
      state: gameState,
      bestValue: getBestValue(),
      muted: persisted.audio.muted,
      drawerOpen,
    });
    drawer.update({
      open: drawerOpen,
      mode: gameState.mode,
      dateKey: gameState.dateKey,
      activeTheme,
      activeTrail,
      activeAudioPack,
      audio: persisted.audio,
      accessibility: persisted.accessibility,
      entitlements,
      stats: persisted.stats,
      ...(iosNative
        ? { iosStore: { products: storeProducts, busy: storeBusy } }
        : {}),
    });
  };

  const copyDailyShare = async (): Promise<boolean> => {
    const shareState: GameState =
      gameState.mode === 'daily'
        ? gameState
        : {
            ...gameState,
            totalHits: persisted.dailyBest[gameState.dateKey]?.hits ?? 0,
            perfectCount:
              persisted.dailyBest[gameState.dateKey]?.perfectCount ?? 0,
          };
    const result = await copyTextToClipboard(formatDailyShareCard(shareState));
    return result.ok;
  };

  const openDrawer = (): void => {
    if (drawerOpen) return;
    drawerOpen = true;
    if (gameState.phase === 'playing') {
      const res = setPaused(gameState, true);
      gameState = res.state;
      handleEvents(res.events);
      autoPausedForDrawer = true;
    }
    syncUi();
  };

  const closeDrawer = (): void => {
    if (!drawerOpen) return;
    drawerOpen = false;
    if (autoPausedForDrawer && gameState.phase === 'paused') {
      const res = setPaused(gameState, false);
      gameState = res.state;
      handleEvents(res.events);
    }
    autoPausedForDrawer = false;
    syncUi();
  };

  const togglePause = (): void => {
    if (gameState.phase === 'playing') {
      const res = setPaused(gameState, true);
      gameState = res.state;
      handleEvents(res.events);
      autoPausedForDrawer = false;
      syncUi();
    } else if (gameState.phase === 'paused') {
      const res = setPaused(gameState, false);
      gameState = res.state;
      handleEvents(res.events);
      autoPausedForDrawer = false;
      syncUi();
    }
  };

  const toggleMute = (): void => {
    audio.unlock();
    persisted.audio.muted = !persisted.audio.muted;
    audio.setVolumes(persisted.audio);
    persist();
    syncUi();
  };

  const handleTapAction = (): void => {
    if (drawerOpen) return;
    audio.unlock();
    const res = handleTap(gameState);
    gameState = res.state;
    handleEvents(res.events);
    syncUi();
  };

  const selectMode = (mode: GameMode): void => {
    const res = setMode(gameState, mode, { dateKey: todayDateKey() });
    gameState = res.state;
    persisted.selectedMode = mode;
    autoPausedForDrawer = false;
    persist();
    handleEvents(res.events);
    syncUi();
  };

  const selectTheme = (id: ThemeId): void => {
    activeTheme = id;
    renderer.setTheme(id);
    applyThemeCss(id);
    // Live-preview locked themes without persisting them as owned entitlements.
    if (entitlements.isThemeUnlocked(id)) {
      persisted.selectedTheme = id;
      persist();
    }
    syncUi();
  };

  const selectTrail = (id: TrailId): void => {
    activeTrail = id;
    renderer.setTrail(id);
    if (entitlements.isTrailUnlocked(id)) {
      persisted.selectedTrail = id;
      persist();
    }
    syncUi();
  };

  const selectAudioPack = (id: AudioPackId): void => {
    audio.unlock();
    activeAudioPack = id;
    audio.setPack(id);
    if (entitlements.isAudioPackUnlocked(id)) {
      persisted.selectedAudioPack = id;
      persist();
    }
    syncUi();
  };

  const updateAudio = (next: Partial<AudioSettings>): void => {
    audio.unlock();
    persisted.audio = { ...persisted.audio, ...next };
    audio.setVolumes(persisted.audio);
    persist();
    syncUi();
  };

  const updateAccessibility = (next: Partial<AccessibilitySettings>): void => {
    persisted.accessibility = { ...persisted.accessibility, ...next };
    applyAccessibility();
    persist();
    syncUi();
  };

  const hud = createHud(hudRoot, {
    onToggleMute: toggleMute,
    onTogglePause: togglePause,
    onOpenDrawer: openDrawer,
    onCopyDailyShare: copyDailyShare,
  });

  const drawer = createDrawer(drawerRoot, {
    onClose: closeDrawer,
    onSelectMode: selectMode,
    onSelectTheme: selectTheme,
    onSelectTrail: selectTrail,
    onSelectAudioPack: selectAudioPack,
    onChangeAudio: updateAudio,
    onChangeAccessibility: updateAccessibility,
    onActivateKey: (key) => {
      const res = entitlements.activateKey(key);
      if (res.ok) {
        persisted.selectedTheme = activeTheme;
        persisted.selectedTrail = activeTrail;
        persisted.selectedAudioPack = activeAudioPack;
        persist();
      }
      syncUi();
      return res;
    },
    onStorePurchase: async (productId) => {
      storeBusy = true;
      syncUi();
      const res = await purchaseStoreKitProduct(productId);
      storeBusy = false;
      if (res.supporter) {
        entitlements.grantStoreEntitlement(res.productId ?? productId);
        persisted.selectedTheme = activeTheme;
        persisted.selectedTrail = activeTrail;
        persisted.selectedAudioPack = activeAudioPack;
        persist();
      }
      syncUi();
      return res;
    },
    onStoreRestore: async () => {
      storeBusy = true;
      syncUi();
      const res = await restoreStoreKitPurchases();
      storeBusy = false;
      if (res.ok && res.supporter) {
        entitlements.grantStoreEntitlement(res.activeProductIds[0]);
        persist();
      }
      syncUi();
      return res;
    },
    onTogglePreviewMode: (enabled) => {
      entitlements.setPreviewMode(enabled);
      syncUi();
    },
    onResetEntitlements: () => {
      entitlements.resetEntitlements();
      if (!entitlements.isThemeUnlocked(activeTheme)) {
        activeTheme = 'obsidian-cyan';
        persisted.selectedTheme = activeTheme;
        renderer.setTheme(activeTheme);
        applyThemeCss(activeTheme);
      }
      if (!entitlements.isTrailUnlocked(activeTrail)) {
        activeTrail = 'comet';
        persisted.selectedTrail = activeTrail;
        renderer.setTrail(activeTrail);
      }
      if (!entitlements.isAudioPackUnlocked(activeAudioPack)) {
        activeAudioPack = 'sine-glass';
        persisted.selectedAudioPack = activeAudioPack;
        audio.setPack(activeAudioPack);
      }
      persist();
      syncUi();
    },
    onCopyDailyShare: copyDailyShare,
    onExportJson: () => {
      exportStatsJson(persisted);
    },
    onExportCsv: () => {
      exportStatsCsv(persisted);
    },
  });

  // Responsive canvas sizing with devicePixelRatio
  const handleResize = (): void => {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    renderer.resize(window.innerWidth, window.innerHeight, dpr);
  };
  handleResize();
  window.addEventListener('resize', handleResize);

  // Listen to OS reduced-motion changes if user hasn't explicitly overridden.
  if (typeof window.matchMedia === 'function') {
    try {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onMqChange = (ev: MediaQueryListEvent): void => {
        if (!persisted.accessibility.reducedMotionExplicit) {
          persisted.accessibility.reducedMotion = ev.matches;
          applyAccessibility();
          syncUi();
        }
      };
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onMqChange);
      }
    } catch {
      // Ignore matchMedia listener errors.
    }
  }

  // Canvas pointer input
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    handleTapAction();
  });

  // Keyboard parity: Space / Enter / P / Escape
  window.addEventListener('keydown', (ev) => {
    if (ev.code === 'Escape') {
      if (drawerOpen) {
        ev.preventDefault();
        closeDrawer();
      } else if (gameState.phase === 'playing' || gameState.phase === 'paused') {
        ev.preventDefault();
        togglePause();
      }
      return;
    }

    if (ev.code === 'KeyP' && !drawerOpen && !isEditableElement(ev.target)) {
      if (gameState.phase === 'playing' || gameState.phase === 'paused') {
        ev.preventDefault();
        togglePause();
      }
      return;
    }

    if (
      (ev.code === 'Space' || ev.code === 'Enter') &&
      !ev.repeat &&
      !drawerOpen &&
      !isEditableElement(ev.target)
    ) {
      ev.preventDefault();
      handleTapAction();
    }
  });

  // Fixed-timestep-friendly rAF loop (dt clamped <= 0.05s)
  const loop = (now: number): void => {
    const rawDt = (now - lastFrameTime) / 1000;
    lastFrameTime = now;
    const dt = Math.max(0, Math.min(Number.isFinite(rawDt) ? rawDt : 0, 0.05));

    const prevPhase = gameState.phase;
    const res = stepSimulation(gameState, dt);
    gameState = res.state;
    handleEvents(res.events);

    if (res.events.length > 0 || gameState.phase !== prevPhase) {
      syncUi();
    }

    renderer.render(gameState, dt);
    rafId = window.requestAnimationFrame(loop);
  };

  syncUi();
  rafId = window.requestAnimationFrame(loop);

  let stopStoreListener: (() => void) | null = null;
  if (iosNative) {
    void loadStoreKitProducts().then((products) => {
      if (products.length > 0) {
        storeProducts = products;
        syncUi();
      }
    });
    void checkStoreKitEntitlements().then((res) => {
      if (res.supporter) {
        entitlements.grantStoreEntitlement(res.activeProductIds[0]);
        persist();
        syncUi();
      }
    });
    void listenStoreKitEntitlements((res) => {
      if (res.supporter) {
        entitlements.grantStoreEntitlement(res.activeProductIds[0]);
        persist();
        syncUi();
      }
    }).then((unsub) => {
      stopStoreListener = unsub;
    });
  }

  window.addEventListener(
    'pagehide',
    () => {
      if (stopStoreListener) {
        stopStoreListener();
        stopStoreListener = null;
      }
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      window.removeEventListener('resize', handleResize);
      renderer.destroy();
      audio.destroy();
      hud.destroy();
      drawer.destroy();
    },
    { once: true },
  );

  registerOfflineServiceWorker();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
}

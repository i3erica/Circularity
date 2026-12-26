import type { GameMode, GameState } from '../core/types.ts';

const MODE_LABELS: Record<GameMode, string> = {
  classic: 'Classic',
  endless: 'Endless',
  surge: 'Surge',
  daily: 'Daily',
  zen: 'Zen',
};

export interface HudCallbacks {
  onToggleMute: () => void;
  onTogglePause: () => void;
  onOpenDrawer: () => void;
  onCopyDailyShare: () => Promise<boolean>;
}

export interface HudViewModel {
  state: GameState;
  bestValue: number;
  muted: boolean;
  drawerOpen: boolean;
}

export interface HudController {
  update(vm: HudViewModel): void;
  destroy(): void;
}

const SVG_VOLUME_ON = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
  <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
  <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
</svg>`;

const SVG_VOLUME_OFF = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
  <line x1="23" y1="9" x2="17" y2="15"></line>
  <line x1="17" y1="9" x2="23" y2="15"></line>
</svg>`;

const SVG_PAUSE = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <rect x="6" y="4" width="4" height="16" rx="1"></rect>
  <rect x="14" y="4" width="4" height="16" rx="1"></rect>
</svg>`;

const SVG_PLAY = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <polygon points="6 4 20 12 6 20 6 4"></polygon>
</svg>`;

const SVG_MENU = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <line x1="4" y1="7" x2="20" y2="7"></line>
  <line x1="4" y1="12" x2="20" y2="12"></line>
  <line x1="4" y1="17" x2="20" y2="17"></line>
</svg>`;

export function createHud(
  container: HTMLElement,
  callbacks: HudCallbacks,
): HudController {
  container.innerHTML = '';

  const top = document.createElement('div');
  top.className = 'hud-top';

  const stats = document.createElement('div');
  stats.className = 'hud-stats';

  const modePill = document.createElement('div');
  modePill.className = 'hud-pill hud-pill--mode';
  modePill.dataset.testid = 'hud-mode';
  const modeVal = document.createElement('span');
  modeVal.className = 'hud-pill__value';
  modePill.appendChild(modeVal);

  const scorePill = document.createElement('div');
  scorePill.className = 'hud-pill tabular';
  scorePill.dataset.testid = 'hud-score';
  const scoreLbl = document.createElement('span');
  scoreLbl.className = 'hud-pill__label';
  scoreLbl.textContent = 'Score';
  const scoreVal = document.createElement('span');
  scoreVal.className = 'hud-pill__value';
  scorePill.append(scoreLbl, scoreVal);

  const bestPill = document.createElement('div');
  bestPill.className = 'hud-pill tabular';
  bestPill.dataset.testid = 'hud-best';
  const bestLbl = document.createElement('span');
  bestLbl.className = 'hud-pill__label';
  const bestVal = document.createElement('span');
  bestVal.className = 'hud-pill__value';
  bestPill.append(bestLbl, bestVal);

  const levelPill = document.createElement('div');
  levelPill.className = 'hud-pill tabular';
  levelPill.dataset.testid = 'hud-level';
  const levelLbl = document.createElement('span');
  levelLbl.className = 'hud-pill__label';
  levelLbl.textContent = 'Lvl';
  const levelVal = document.createElement('span');
  levelVal.className = 'hud-pill__value';
  levelPill.append(levelLbl, levelVal);

  const comboPill = document.createElement('div');
  comboPill.className = 'hud-pill hud-pill--combo tabular';
  comboPill.dataset.testid = 'hud-combo';
  comboPill.hidden = true;

  stats.append(modePill, levelPill, scorePill, bestPill, comboPill);

  const actions = document.createElement('div');
  actions.className = 'hud-actions';

  const muteBtn = document.createElement('button');
  muteBtn.type = 'button';
  muteBtn.className = 'icon-btn';
  muteBtn.setAttribute('aria-label', 'Toggle mute');
  muteBtn.dataset.testid = 'btn-mute';
  muteBtn.innerHTML = SVG_VOLUME_ON;
  muteBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    callbacks.onToggleMute();
  });

  const pauseBtn = document.createElement('button');
  pauseBtn.type = 'button';
  pauseBtn.className = 'icon-btn';
  pauseBtn.setAttribute('aria-label', 'Pause game');
  pauseBtn.dataset.testid = 'btn-pause';
  pauseBtn.innerHTML = SVG_PAUSE;
  pauseBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    callbacks.onTogglePause();
  });

  const menuBtn = document.createElement('button');
  menuBtn.type = 'button';
  menuBtn.className = 'icon-btn';
  menuBtn.setAttribute('aria-label', 'Open menu');
  menuBtn.dataset.testid = 'btn-menu';
  menuBtn.innerHTML = SVG_MENU;
  menuBtn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    callbacks.onOpenDrawer();
  });

  actions.append(muteBtn, pauseBtn, menuBtn);
  top.append(stats, actions);

  const center = document.createElement('div');
  center.className = 'hud-center';
  center.dataset.testid = 'hud-center';

  const centerEyebrow = document.createElement('div');
  centerEyebrow.className = 'hud-center__eyebrow';

  const centerPrimary = document.createElement('div');
  centerPrimary.className = 'hud-center__primary tabular';

  const centerHint = document.createElement('div');
  centerHint.className = 'hud-center__hint';

  const centerSub = document.createElement('div');
  centerSub.className = 'hud-center__sub';

  const shareBtn = document.createElement('button');
  shareBtn.type = 'button';
  shareBtn.className = 'hud-share-btn';
  shareBtn.dataset.testid = 'btn-daily-share';
  shareBtn.textContent = 'Copy Share Card';
  shareBtn.hidden = true;
  shareBtn.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    const ok = await callbacks.onCopyDailyShare();
    shareBtn.textContent = ok ? 'Copied!' : 'Copy Failed';
    setTimeout(() => {
      shareBtn.textContent = 'Copy Share Card';
    }, 1800);
  });

  center.append(centerEyebrow, centerPrimary, centerHint, centerSub, shareBtn);

  const bottom = document.createElement('div');
  bottom.className = 'hud-bottom';

  const dailyBadge = document.createElement('div');
  dailyBadge.className = 'hud-daily-badge tabular';
  dailyBadge.dataset.testid = 'hud-daily-date';
  dailyBadge.hidden = true;
  bottom.appendChild(dailyBadge);

  container.append(top, center, bottom);

  let lastMuted: boolean | null = null;
  let lastPaused: boolean | null = null;

  return {
    update(vm: HudViewModel): void {
      const { state, bestValue, muted, drawerOpen } = vm;
      const isClassic = state.mode === 'classic';
      const isDaily = state.mode === 'daily';

      modeVal.textContent = MODE_LABELS[state.mode];
      levelVal.textContent = String(state.level);
      scoreVal.textContent = String(state.score);
      bestLbl.textContent = isClassic ? 'Best Lvl' : 'Best';
      bestVal.textContent = String(bestValue);

      if (state.overdriveActive) {
        comboPill.hidden = false;
        comboPill.className = 'hud-pill hud-pill--flow tabular';
        comboPill.textContent = `FLOW x${state.multiplier}`;
      } else if (state.combo >= 2) {
        comboPill.hidden = false;
        comboPill.className = 'hud-pill hud-pill--combo tabular';
        comboPill.textContent = `x${state.multiplier} · ${state.combo}`;
      } else {
        comboPill.hidden = true;
      }

      if (lastMuted !== muted) {
        lastMuted = muted;
        muteBtn.setAttribute('aria-pressed', String(muted));
        muteBtn.setAttribute(
          'aria-label',
          muted ? 'Unmute audio' : 'Toggle mute',
        );
        muteBtn.innerHTML = muted ? SVG_VOLUME_OFF : SVG_VOLUME_ON;
      }

      const isPaused = state.phase === 'paused';
      if (lastPaused !== isPaused) {
        lastPaused = isPaused;
        pauseBtn.setAttribute('aria-pressed', String(isPaused));
        pauseBtn.setAttribute(
          'aria-label',
          isPaused ? 'Resume game' : 'Pause game',
        );
        pauseBtn.innerHTML = isPaused ? SVG_PLAY : SVG_PAUSE;
      }
      pauseBtn.disabled = state.phase !== 'playing' && state.phase !== 'paused';
      pauseBtn.style.opacity = pauseBtn.disabled ? '0.45' : '1';
      menuBtn.setAttribute('aria-expanded', String(drawerOpen));

      // Bottom daily date key badge
      if (isDaily) {
        dailyBadge.hidden = false;
        dailyBadge.textContent = `Daily Ring · ${state.dateKey}`;
      } else {
        dailyBadge.hidden = true;
      }

      // Center diegetic readout
      shareBtn.hidden = true;
      centerEyebrow.textContent = '';
      centerHint.textContent = '';
      centerSub.textContent = '';
      centerPrimary.className = 'hud-center__primary tabular';

      switch (state.phase) {
        case 'title':
          centerEyebrow.textContent = 'Circularity';
          centerPrimary.textContent = 'TAP';
          centerPrimary.className =
            'hud-center__primary hud-center__primary--word';
          centerHint.textContent = 'OR SPACE';
          if (isDaily) {
            centerSub.textContent = state.dateKey;
          }
          break;

        case 'playing':
          if (isClassic) {
            const remaining = Math.max(0, state.requiredHits - state.hitsInLevel);
            centerEyebrow.textContent = `LVL ${state.level}`;
            centerPrimary.textContent = String(remaining);
          } else {
            centerEyebrow.textContent =
              state.mode === 'zen' ? 'FLOW' : `${state.totalHits} HITS`;
            centerPrimary.textContent = String(state.score);
          }
          break;

        case 'paused':
          centerPrimary.textContent = 'PAUSED';
          centerPrimary.className =
            'hud-center__primary hud-center__primary--word';
          centerHint.textContent = 'P OR ESC TO RESUME';
          break;

        case 'levelComplete':
          centerEyebrow.textContent = `LVL ${state.level}`;
          centerPrimary.textContent = 'CLEAR';
          centerPrimary.className =
            'hud-center__primary hud-center__primary--word';
          centerHint.textContent = 'TAP / SPACE · NEXT';
          break;

        case 'gameOver':
          centerEyebrow.textContent = isClassic
            ? `LVL ${state.level}`
            : `${state.totalHits} HITS`;
          centerPrimary.textContent = 'TRY AGAIN';
          centerPrimary.className =
            'hud-center__primary hud-center__primary--word';
          centerHint.textContent = 'TAP / SPACE';
          if (isDaily) {
            centerSub.textContent = `${state.perfectCount} Perfect · ${state.dateKey}`;
            shareBtn.hidden = false;
          }
          break;
      }
    },

    destroy(): void {
      container.innerHTML = '';
    },
  };
}

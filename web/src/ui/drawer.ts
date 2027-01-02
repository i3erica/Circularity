import type {
  AudioPackId,
  GameMode,
  ThemeId,
  TrailId,
} from '../core/types.ts';
import { ALL_MODES } from '../core/modes.ts';
import { AUDIO_PACKS } from '../audio/packs.ts';
import { THEMES, TRAILS } from '../render/themes.ts';
import type {
  AccessibilitySettings,
  AudioSettings,
} from '../platform/storage.ts';
import type { EntitlementService } from '../platform/entitlements.ts';
import type {
  StoreKitProduct,
  StoreKitPurchaseResult,
} from '../platform/storekit.ts';

const MODE_META: Record<GameMode, { name: string; tag: string }> = {
  classic: { name: 'Classic', tag: 'Countdown levels, reverse on hit' },
  endless: { name: 'Endless', tag: 'Escalating speed, chase your best' },
  surge: { name: 'Surge', tag: 'Speed shifts & double-pulse nodes' },
  daily: { name: 'Daily Ring', tag: 'Same deterministic ring worldwide' },
  zen: { name: 'Zen', tag: 'Calm flow, zero fail state' },
};

export interface DrawerViewModel {
  open: boolean;
  mode: GameMode;
  dateKey: string;
  activeTheme: ThemeId;
  activeTrail: TrailId;
  activeAudioPack: AudioPackId;
  audio: AudioSettings;
  accessibility: AccessibilitySettings;
  entitlements: EntitlementService;
  stats: { totalGames: number; totalHits: number; totalPerfects: number };
  iosStore?: {
    products: readonly StoreKitProduct[];
    busy: boolean;
  };
}

export interface DrawerCallbacks {
  onClose: () => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectTheme: (id: ThemeId) => void;
  onSelectTrail: (id: TrailId) => void;
  onSelectAudioPack: (id: AudioPackId) => void;
  onChangeAudio: (next: Partial<AudioSettings>) => void;
  onChangeAccessibility: (next: Partial<AccessibilitySettings>) => void;
  onActivateKey: (key: string) => { ok: boolean; error?: string };
  onStorePurchase?: (productId: string) => Promise<StoreKitPurchaseResult>;
  onStoreRestore?: () => Promise<{ ok: boolean; supporter: boolean; error?: string }>;
  onTogglePreviewMode: (enabled: boolean) => void;
  onResetEntitlements: () => void;
  onCopyDailyShare: () => Promise<boolean>;
  onExportJson: () => void;
  onExportCsv: () => void;
}

export interface DrawerController {
  update(vm: DrawerViewModel): void;
  isOpen(): boolean;
  destroy(): void;
}

const SVG_CLOSE = `
<svg viewBox="0 0 24 24" aria-hidden="true">
  <line x1="18" y1="6" x2="6" y2="18"></line>
  <line x1="6" y1="6" x2="18" y2="18"></line>
</svg>`;

export function createDrawer(
  container: HTMLElement,
  callbacks: DrawerCallbacks,
): DrawerController {
  container.innerHTML = '';

  const backdrop = document.createElement('div');
  backdrop.className = 'drawer-backdrop';
  backdrop.addEventListener('click', () => callbacks.onClose());

  const panel = document.createElement('aside');
  panel.className = 'drawer-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Menu and Settings');
  panel.setAttribute('aria-hidden', 'true');
  panel.dataset.testid = 'drawer';

  // Header
  const header = document.createElement('div');
  header.className = 'drawer-header';
  const titleWrap = document.createElement('div');
  const title = document.createElement('h2');
  title.className = 'drawer-title';
  title.textContent = 'Circularity';
  const subtitle = document.createElement('p');
  subtitle.className = 'drawer-subtitle';
  subtitle.textContent = '2026 Elite Edition · Zero Tracking';
  titleWrap.append(title, subtitle);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'icon-btn';
  closeBtn.setAttribute('aria-label', 'Close menu');
  closeBtn.dataset.testid = 'btn-close-menu';
  closeBtn.innerHTML = SVG_CLOSE;
  closeBtn.addEventListener('click', () => callbacks.onClose());
  header.append(titleWrap, closeBtn);

  const body = document.createElement('div');
  body.className = 'drawer-body';

  // Helper: section builder
  const makeSection = (heading: string, meta?: string) => {
    const sec = document.createElement('section');
    sec.className = 'drawer-section';
    const head = document.createElement('div');
    head.className = 'drawer-section__head';
    const h3 = document.createElement('h3');
    h3.className = 'drawer-section__title';
    h3.textContent = heading;
    head.appendChild(h3);
    let metaEl: HTMLSpanElement | null = null;
    if (meta !== undefined) {
      metaEl = document.createElement('span');
      metaEl.className = 'drawer-section__meta tabular';
      metaEl.textContent = meta;
      head.appendChild(metaEl);
    }
    sec.appendChild(head);
    return { sec, metaEl };
  };

  // 1. Modes
  const modesSec = makeSection('Modes', '');
  const modesGrid = document.createElement('div');
  modesGrid.className = 'option-grid option-grid--modes';
  const modeButtons = new Map<GameMode, HTMLButtonElement>();
  for (const mode of ALL_MODES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-card';
    btn.dataset.testid = `mode-${mode}`;
    const name = document.createElement('span');
    name.className = 'option-card__name';
    name.textContent = MODE_META[mode].name;
    const tag = document.createElement('span');
    tag.className = 'option-card__tag';
    tag.textContent = MODE_META[mode].tag;
    btn.append(name, tag);
    btn.addEventListener('click', () => callbacks.onSelectMode(mode));
    modesGrid.appendChild(btn);
    modeButtons.set(mode, btn);
  }

  const dailyBox = document.createElement('div');
  dailyBox.className = 'daily-box';
  const dailyDateEl = document.createElement('span');
  dailyDateEl.className = 'daily-box__date tabular';
  const dailyCopyBtn = document.createElement('button');
  dailyCopyBtn.type = 'button';
  dailyCopyBtn.className = 'btn';
  dailyCopyBtn.textContent = 'Copy Share Card';
  dailyCopyBtn.addEventListener('click', async () => {
    const ok = await callbacks.onCopyDailyShare();
    dailyCopyBtn.textContent = ok ? 'Copied!' : 'Copy Failed';
    setTimeout(() => {
      dailyCopyBtn.textContent = 'Copy Share Card';
    }, 1800);
  });
  dailyBox.append(dailyDateEl, dailyCopyBtn);
  modesSec.sec.append(modesGrid, dailyBox);

  // 2. Themes (Live Preview)
  const themesSec = makeSection('Themes', 'Live Preview');
  const themesGrid = document.createElement('div');
  themesGrid.className = 'option-grid';
  const themeButtons = new Map<
    ThemeId,
    { btn: HTMLButtonElement; badge: HTMLSpanElement }
  >();
  for (const theme of Object.values(THEMES)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-card';
    btn.dataset.testid = `theme-${theme.id}`;

    const row = document.createElement('div');
    row.className = 'option-card__row';
    const swatches = document.createElement('span');
    swatches.className = 'swatches';
    for (const color of theme.swatches) {
      const dot = document.createElement('span');
      dot.className = 'swatch';
      dot.style.background = color;
      swatches.appendChild(dot);
    }
    const badge = document.createElement('span');
    badge.className = 'badge';
    row.append(swatches, badge);

    const name = document.createElement('span');
    name.className = 'option-card__name';
    name.textContent = theme.name;
    const tag = document.createElement('span');
    tag.className = 'option-card__tag';
    tag.textContent = theme.tagline;

    btn.append(row, name, tag);
    btn.addEventListener('click', () => callbacks.onSelectTheme(theme.id));
    themesGrid.appendChild(btn);
    themeButtons.set(theme.id, { btn, badge });
  }
  themesSec.sec.appendChild(themesGrid);

  // 3. Trails
  const trailsSec = makeSection('Trails', 'Live Preview');
  const trailsGrid = document.createElement('div');
  trailsGrid.className = 'option-grid';
  const trailButtons = new Map<
    TrailId,
    { btn: HTMLButtonElement; badge: HTMLSpanElement }
  >();
  for (const trail of Object.values(TRAILS)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-card';
    btn.dataset.testid = `trail-${trail.id}`;
    const row = document.createElement('div');
    row.className = 'option-card__row';
    const name = document.createElement('span');
    name.className = 'option-card__name';
    name.textContent = trail.name;
    const badge = document.createElement('span');
    badge.className = 'badge';
    row.append(name, badge);
    const tag = document.createElement('span');
    tag.className = 'option-card__tag';
    tag.textContent = trail.tagline;
    btn.append(row, tag);
    btn.addEventListener('click', () => callbacks.onSelectTrail(trail.id));
    trailsGrid.appendChild(btn);
    trailButtons.set(trail.id, { btn, badge });
  }
  trailsSec.sec.appendChild(trailsGrid);

  // 4. Audio
  const audioSec = makeSection('Audio', 'Procedural Synth');
  const audioGrid = document.createElement('div');
  audioGrid.className = 'option-grid';
  const audioButtons = new Map<
    AudioPackId,
    { btn: HTMLButtonElement; badge: HTMLSpanElement }
  >();
  for (const pack of Object.values(AUDIO_PACKS)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'option-card';
    btn.dataset.testid = `audio-${pack.id}`;
    const row = document.createElement('div');
    row.className = 'option-card__row';
    const name = document.createElement('span');
    name.className = 'option-card__name';
    name.textContent = pack.name;
    const badge = document.createElement('span');
    badge.className = 'badge';
    row.append(name, badge);
    const tag = document.createElement('span');
    tag.className = 'option-card__tag';
    tag.textContent = pack.tagline;
    btn.append(row, tag);
    btn.addEventListener('click', () => callbacks.onSelectAudioPack(pack.id));
    audioGrid.appendChild(btn);
    audioButtons.set(pack.id, { btn, badge });
  }

  const makeToggle = (
    id: string,
    label: string,
    desc: string,
    onChange: (checked: boolean) => void,
  ) => {
    const row = document.createElement('label');
    row.className = 'toggle-row';
    row.htmlFor = id;
    const textWrap = document.createElement('span');
    textWrap.className = 'toggle-row__label';
    const main = document.createElement('span');
    main.textContent = label;
    const sub = document.createElement('span');
    sub.className = 'toggle-row__desc';
    sub.textContent = desc;
    textWrap.append(main, sub);
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = id;
    input.addEventListener('change', () => onChange(input.checked));
    row.append(textWrap, input);
    return { row, input };
  };

  const makeSlider = (
    id: string,
    labelText: string,
    onInput: (value: number) => void,
  ) => {
    const row = document.createElement('div');
    row.className = 'slider-row';
    const lbl = document.createElement('label');
    lbl.htmlFor = id;
    lbl.textContent = labelText;
    const input = document.createElement('input');
    input.type = 'range';
    input.id = id;
    input.min = '0';
    input.max = '100';
    input.step = '1';
    const val = document.createElement('span');
    val.className = 'slider-row__val tabular';
    input.addEventListener('input', () => {
      const pct = Number(input.value);
      val.textContent = `${pct}%`;
      onInput(pct / 100);
    });
    row.append(lbl, input, val);
    return { row, input, val };
  };

  const muteToggle = makeToggle(
    'toggle-mute',
    'Mute Audio',
    'Silence synth layers and effects',
    (muted) => callbacks.onChangeAudio({ muted }),
  );
  const masterSlider = makeSlider('vol-master', 'Master', (master) =>
    callbacks.onChangeAudio({ master }),
  );
  const musicSlider = makeSlider('vol-music', 'Ambient', (music) =>
    callbacks.onChangeAudio({ music }),
  );
  const sfxSlider = makeSlider('vol-sfx', 'SFX', (sfx) =>
    callbacks.onChangeAudio({ sfx }),
  );

  const audioControls = document.createElement('div');
  audioControls.className = 'control-list';
  audioControls.append(
    muteToggle.row,
    masterSlider.row,
    musicSlider.row,
    sfxSlider.row,
  );
  audioSec.sec.append(audioGrid, audioControls);

  // 5. Accessibility & Feel
  const a11ySec = makeSection('Accessibility & Feel');
  const a11yList = document.createElement('div');
  a11yList.className = 'control-list';

  const reducedMotionToggle = makeToggle(
    'toggle-reduced-motion',
    'Reduced Motion',
    'Disable screen shake & intense flashes',
    (reducedMotion) =>
      callbacks.onChangeAccessibility({
        reducedMotion,
        reducedMotionExplicit: true,
      }),
  );
  const colorblindToggle = makeToggle(
    'toggle-colorblind',
    'Colorblind Shape Cues',
    'Add double-ring & diamond target markers',
    (colorblindCues) =>
      callbacks.onChangeAccessibility({ colorblindCues }),
  );
  const hapticsToggle = makeToggle(
    'toggle-haptics',
    'Haptics',
    'Subtle vibration feedback on supported devices',
    (hapticsEnabled) =>
      callbacks.onChangeAccessibility({ hapticsEnabled }),
  );
  a11yList.append(
    reducedMotionToggle.row,
    colorblindToggle.row,
    hapticsToggle.row,
  );
  a11ySec.sec.appendChild(a11yList);

  // 6. Supporter Edition & Tip Jar (ethical, zero-tracking)
  const supporterSec = makeSection('Supporter Edition', '');
  const supporterBox = document.createElement('div');
  supporterBox.className = 'supporter-box';

  const copy = document.createElement('p');
  copy.className = 'supporter-copy';
  copy.textContent =
    'Made independently. Zero ads. Zero tracking. Full game free forever.';

  const dedication = document.createElement('p');
  dedication.className = 'supporter-dedication';
  dedication.textContent = 'Dedicated to my Emma.';

  const licenseForm = document.createElement('form');
  licenseForm.className = 'license-form';
  licenseForm.noValidate = true;

  const licenseInput = document.createElement('input');
  licenseInput.type = 'text';
  licenseInput.className = 'license-input';
  licenseInput.setAttribute('aria-label', 'Supporter license key');
  licenseInput.setAttribute('autocomplete', 'off');
  licenseInput.setAttribute('spellcheck', 'false');
  licenseInput.placeholder = 'CIRC-XXXX-XXXX-XXXX';
  licenseInput.dataset.testid = 'license-input';

  const activateBtn = document.createElement('button');
  activateBtn.type = 'submit';
  activateBtn.className = 'btn btn--primary';
  activateBtn.textContent = 'Activate';
  activateBtn.dataset.testid = 'btn-activate-license';

  licenseForm.append(licenseInput, activateBtn);

  const licenseFeedback = document.createElement('p');
  licenseFeedback.className = 'feedback';
  licenseFeedback.setAttribute('aria-live', 'polite');
  licenseFeedback.dataset.testid = 'license-feedback';

  licenseForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const res = callbacks.onActivateKey(licenseInput.value);
    if (res.ok) {
      licenseFeedback.className = 'feedback feedback--ok';
      licenseFeedback.textContent =
        'Supporter Edition unlocked locally. Thank you!';
      licenseInput.value = '';
    } else {
      licenseFeedback.className = 'feedback feedback--error';
      licenseFeedback.textContent = res.error ?? 'Invalid license key.';
    }
  });

  const previewToggle = makeToggle(
    'toggle-preview-mode',
    'Local Demo Preview Mode',
    'Temporarily unlock all cosmetics locally (not a license)',
    (enabled) => callbacks.onTogglePreviewMode(enabled),
  );

  const linkRow = document.createElement('div');
  linkRow.className = 'btn-row';

  const checkoutLink = document.createElement('a');
  checkoutLink.className = 'btn';
  checkoutLink.href = 'https://example.com/circularity-supporter';
  checkoutLink.target = '_blank';
  checkoutLink.rel = 'noopener noreferrer';
  checkoutLink.textContent = 'Support Circularity ↗';

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn';
  resetBtn.textContent = 'Reset Unlock';
  resetBtn.addEventListener('click', () => {
    callbacks.onResetEntitlements();
    licenseFeedback.className = 'feedback';
    licenseFeedback.textContent = 'Local entitlements cleared.';
  });
  linkRow.append(checkoutLink, resetBtn);

  // Local Stats Export
  const statsSummary = document.createElement('p');
  statsSummary.className = 'drawer-section__tag tabular option-card__tag';

  const exportRow = document.createElement('div');
  exportRow.className = 'btn-row';
  const exportJsonBtn = document.createElement('button');
  exportJsonBtn.type = 'button';
  exportJsonBtn.className = 'btn';
  exportJsonBtn.textContent = 'Export JSON';
  exportJsonBtn.addEventListener('click', () => callbacks.onExportJson());
  const exportCsvBtn = document.createElement('button');
  exportCsvBtn.type = 'button';
  exportCsvBtn.className = 'btn';
  exportCsvBtn.textContent = 'Export CSV';
  exportCsvBtn.addEventListener('click', () => callbacks.onExportCsv());
  exportRow.append(exportJsonBtn, exportCsvBtn);

  // Native iOS StoreKit 2 container (hidden on Web/PWA; replaces external checkout & license key for App Store compliance)
  const storeBox = document.createElement('div');
  storeBox.className = 'supporter-store';
  storeBox.hidden = true;
  storeBox.dataset.testid = 'storekit-section';

  const storeProductsList = document.createElement('div');
  storeProductsList.className = 'option-grid';
  let renderedProductKey = '';

  const storeFeedback = document.createElement('p');
  storeFeedback.className = 'feedback';
  storeFeedback.setAttribute('aria-live', 'polite');

  const storeRestoreRow = document.createElement('div');
  storeRestoreRow.className = 'btn-row';
  const restoreBtn = document.createElement('button');
  restoreBtn.type = 'button';
  restoreBtn.className = 'btn';
  restoreBtn.textContent = 'Restore Purchases';
  restoreBtn.addEventListener('click', () => {
    if (!callbacks.onStoreRestore) return;
    storeFeedback.className = 'feedback';
    storeFeedback.textContent = 'Checking App Store receipts…';
    void callbacks.onStoreRestore().then((res) => {
      if (res.ok && res.supporter) {
        storeFeedback.className = 'feedback feedback--ok';
        storeFeedback.textContent = 'Supporter access restored. Thank you!';
      } else if (res.ok) {
        storeFeedback.className = 'feedback';
        storeFeedback.textContent = 'No active Supporter purchases found.';
      } else {
        storeFeedback.className = 'feedback feedback--error';
        storeFeedback.textContent = res.error ?? 'Unable to restore purchases.';
      }
    });
  });
  storeRestoreRow.appendChild(restoreBtn);

  const storeLegal = document.createElement('p');
  storeLegal.className = 'drawer-section__tag option-card__tag';
  storeLegal.textContent =
    'Subscriptions auto-renew unless cancelled at least 24 hours before the end of the current period. Manage or cancel anytime in iOS Settings → Apple Account → Subscriptions. Zero data collected.';

  const storeLegalLinks = document.createElement('div');
  storeLegalLinks.className = 'btn-row';
  const termsLink = document.createElement('a');
  termsLink.className = 'btn';
  termsLink.href =
    'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
  termsLink.target = '_blank';
  termsLink.rel = 'noopener noreferrer';
  termsLink.textContent = 'Terms (EULA)';
  const privacyLink = document.createElement('a');
  privacyLink.className = 'btn';
  privacyLink.href = 'https://github.com/i3erica/Circularity/blob/master/PRIVACY_POLICY.md';
  privacyLink.target = '_blank';
  privacyLink.rel = 'noopener noreferrer';
  privacyLink.textContent = 'Privacy Policy';
  storeLegalLinks.append(termsLink, privacyLink);

  storeBox.append(
    storeProductsList,
    storeRestoreRow,
    storeFeedback,
    storeLegal,
    storeLegalLinks,
  );

  supporterBox.append(
    copy,
    dedication,
    storeBox,
    licenseForm,
    licenseFeedback,
    previewToggle.row,
    linkRow,
    statsSummary,
    exportRow,
  );
  supporterSec.sec.appendChild(supporterBox);

  body.append(
    modesSec.sec,
    themesSec.sec,
    trailsSec.sec,
    audioSec.sec,
    a11ySec.sec,
    supporterSec.sec,
  );
  panel.append(header, body);
  container.append(backdrop, panel);

  let openState = false;

  return {
    isOpen(): boolean {
      return openState;
    },

    update(vm: DrawerViewModel): void {
      const wasOpen = openState;
      openState = vm.open;

      container.classList.toggle('is-open', vm.open);
      panel.setAttribute('aria-hidden', String(!vm.open));
      if (vm.open && !wasOpen) {
        closeBtn.focus({ preventScroll: true });
      }

      // Modes
      if (modesSec.metaEl) {
        modesSec.metaEl.textContent =
          vm.mode === 'daily' ? vm.dateKey : MODE_META[vm.mode].name;
      }
      for (const [mode, btn] of modeButtons) {
        btn.setAttribute('aria-pressed', String(mode === vm.mode));
      }
      dailyDateEl.textContent = `Today: ${vm.dateKey}`;

      // Entitlements status
      const entStatus = vm.entitlements.getStatus();
      if (supporterSec.metaEl) {
        supporterSec.metaEl.textContent = entStatus.supporter
          ? 'Unlocked'
          : entStatus.previewMode
            ? 'Preview'
            : 'Free Forever';
      }
      previewToggle.input.checked = entStatus.previewMode;
      resetBtn.hidden = !entStatus.supporter && !entStatus.previewMode;

      // Toggle native iOS StoreKit 2 UI vs web offline key / external checkout
      const isIosStore = Boolean(vm.iosStore);
      storeBox.hidden = !isIosStore;
      licenseForm.hidden = isIosStore;
      licenseFeedback.hidden = isIosStore;
      checkoutLink.hidden = isIosStore;
      previewToggle.row.hidden = isIosStore;

      if (vm.iosStore) {
        const key = vm.iosStore.products
          .map((p) => `${p.id}:${p.displayPrice}`)
          .join('|');
        if (key !== renderedProductKey) {
          renderedProductKey = key;
          storeProductsList.innerHTML = '';
          for (const product of vm.iosStore.products) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'option-card';
            btn.disabled = vm.iosStore.busy || entStatus.supporter;

            const top = document.createElement('div');
            top.className = 'option-card__top';
            const title = document.createElement('span');
            title.className = 'option-card__name';
            title.textContent = product.displayName;
            const price = document.createElement('span');
            price.className = 'badge badge--active tabular';
            price.textContent = entStatus.supporter
              ? 'Unlocked'
              : product.displayPrice;
            top.append(title, price);

            const desc = document.createElement('span');
            desc.className = 'option-card__tag';
            desc.textContent = product.description;

            btn.append(top, desc);
            btn.addEventListener('click', () => {
              if (!callbacks.onStorePurchase) return;
              storeFeedback.className = 'feedback';
              storeFeedback.textContent = 'Opening App Store…';
              void callbacks.onStorePurchase(product.id).then((res) => {
                if (res.status === 'purchased' && res.supporter) {
                  storeFeedback.className = 'feedback feedback--ok';
                  storeFeedback.textContent =
                    'Supporter unlocked! All themes, trails, and audio packs are yours.';
                } else if (res.status === 'pending') {
                  storeFeedback.className = 'feedback';
                  storeFeedback.textContent =
                    'Purchase is pending approval. It will unlock automatically once approved.';
                } else if (res.status === 'cancelled') {
                  storeFeedback.className = 'feedback';
                  storeFeedback.textContent = '';
                } else {
                  storeFeedback.className = 'feedback feedback--error';
                  storeFeedback.textContent =
                    res.error ?? 'Could not complete purchase.';
                }
              });
            });
            storeProductsList.appendChild(btn);
          }
        } else {
          for (const el of Array.from(storeProductsList.querySelectorAll('button'))) {
            el.disabled = vm.iosStore.busy || entStatus.supporter;
          }
        }
        restoreBtn.disabled = vm.iosStore.busy;
      }

      // Themes
      for (const [id, entry] of themeButtons) {
        const unlocked = vm.entitlements.isThemeUnlocked(id);
        const active = id === vm.activeTheme;
        entry.btn.setAttribute('aria-pressed', String(active));
        if (active) {
          entry.badge.className = 'badge badge--active';
          entry.badge.textContent = unlocked ? 'Equipped' : 'Preview';
        } else if (!unlocked) {
          entry.badge.className = 'badge badge--locked';
          entry.badge.textContent = 'Supporter';
        } else {
          entry.badge.className = 'badge';
          entry.badge.textContent = '';
        }
      }

      // Trails
      for (const [id, entry] of trailButtons) {
        const unlocked = vm.entitlements.isTrailUnlocked(id);
        const active = id === vm.activeTrail;
        entry.btn.setAttribute('aria-pressed', String(active));
        if (active) {
          entry.badge.className = 'badge badge--active';
          entry.badge.textContent = unlocked ? 'Equipped' : 'Preview';
        } else if (!unlocked) {
          entry.badge.className = 'badge badge--locked';
          entry.badge.textContent = 'Supporter';
        } else {
          entry.badge.className = 'badge';
          entry.badge.textContent = '';
        }
      }

      // Audio Packs
      for (const [id, entry] of audioButtons) {
        const unlocked = vm.entitlements.isAudioPackUnlocked(id);
        const active = id === vm.activeAudioPack;
        entry.btn.setAttribute('aria-pressed', String(active));
        if (active) {
          entry.badge.className = 'badge badge--active';
          entry.badge.textContent = unlocked ? 'Equipped' : 'Preview';
        } else if (!unlocked) {
          entry.badge.className = 'badge badge--locked';
          entry.badge.textContent = 'Supporter';
        } else {
          entry.badge.className = 'badge';
          entry.badge.textContent = '';
        }
      }

      // Audio controls
      muteToggle.input.checked = vm.audio.muted;
      const mPct = Math.round(vm.audio.master * 100);
      masterSlider.input.value = String(mPct);
      masterSlider.val.textContent = `${mPct}%`;
      const muPct = Math.round(vm.audio.music * 100);
      musicSlider.input.value = String(muPct);
      musicSlider.val.textContent = `${muPct}%`;
      const sPct = Math.round(vm.audio.sfx * 100);
      sfxSlider.input.value = String(sPct);
      sfxSlider.val.textContent = `${sPct}%`;

      // A11y controls
      reducedMotionToggle.input.checked = vm.accessibility.reducedMotion;
      colorblindToggle.input.checked = vm.accessibility.colorblindCues;
      hapticsToggle.input.checked = vm.accessibility.hapticsEnabled;

      // Lifetime stats
      statsSummary.textContent = `Local stats · ${vm.stats.totalGames} games · ${vm.stats.totalHits} hits · ${vm.stats.totalPerfects} perfects`;
    },

    destroy(): void {
      container.innerHTML = '';
    },
  };
}

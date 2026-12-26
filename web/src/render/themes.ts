import type { ThemeId, TrailId } from '../core/types.ts';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  tagline: string;
  tier: 'free' | 'supporter';
  /** Deep background vignette center & outer edge. */
  bgCenter: string;
  bgEdge: string;
  /** Subtle ambient glow tint behind the ring. */
  ambientGlow: string;
  /** Main ring track & inner precision rail. */
  ringTrack: string;
  ringTrackBorder: string;
  ringRail: string;
  ringGlow: string;
  /** Directional chevrons showing CW/CCW travel. */
  chevron: string;
  /** Orbiting radial cursor pill. */
  cursorFill: string;
  cursorCore: string;
  cursorGlow: string;
  /** Prism Dot (target node) layers. */
  targetOuter: string;
  targetFill: string;
  targetRing: string;
  targetPerfectCore: string;
  targetReticle: string;
  /** Double-pulse Surge target accent. */
  doublePulseAccent: string;
  /** Overdrive / flow outer progress arc & aura. */
  overdriveArc: string;
  overdriveGlow: string;
  /** Flash overlays on clear / miss / overdrive. */
  clearFlash: string;
  missFlash: string;
  overdriveFlash: string;
  /** Floating judgment popup colors. */
  judgmentPerfect: string;
  judgmentGreat: string;
  judgmentGood: string;
  judgmentMiss: string;
  /** Particle burst palettes by judgment. */
  particlesPerfect: readonly string[];
  particlesGreat: readonly string[];
  particlesGood: readonly string[];
  particlesMiss: readonly string[];
  /** Primary UI accent matching the theme. */
  uiAccent: string;
  uiText: string;
  uiMuted: string;
  /** Small color swatches for theme selector UI. */
  swatches: readonly [string, string, string];
  /** If true, trail & ring subtly cycle prism hues. */
  prismHueShift?: boolean;
  /** Subtle film grain opacity multiplier. */
  grainOpacity: number;
}

export interface TrailDefinition {
  id: TrailId;
  name: string;
  tagline: string;
  tier: 'free' | 'supporter';
}

export const FREE_THEME_IDS: readonly ThemeId[] = [
  'obsidian-cyan',
  'spectrum-prism',
  'solar-dusk',
];

export const SUPPORTER_THEME_IDS: readonly ThemeId[] = [
  'emerald-circuit',
  'sakura-quartz',
  'ultraviolet-glass',
  'monochrome-leica',
  'aurora-frost',
];

export const THEMES: Record<ThemeId, ThemePalette> = {
  'obsidian-cyan': {
    id: 'obsidian-cyan',
    name: 'Obsidian Cyan',
    tagline: 'Precision homage to the 2018 original',
    tier: 'free',
    bgCenter: '#101828',
    bgEdge: '#06080f',
    ambientGlow: 'rgba(34, 211, 238, 0.14)',
    ringTrack: '#0e2433',
    ringTrackBorder: 'rgba(103, 232, 249, 0.32)',
    ringRail: 'rgba(165, 243, 252, 0.22)',
    ringGlow: '#22d3ee',
    chevron: 'rgba(103, 232, 249, 0.55)',
    cursorFill: '#a855f7',
    cursorCore: '#f5f3ff',
    cursorGlow: '#c084fc',
    targetOuter: 'rgba(34, 211, 238, 0.28)',
    targetFill: '#a855f7',
    targetRing: '#67e8f9',
    targetPerfectCore: '#fef08a',
    targetReticle: 'rgba(165, 243, 252, 0.65)',
    doublePulseAccent: '#f472b6',
    overdriveArc: '#facc15',
    overdriveGlow: 'rgba(250, 204, 21, 0.55)',
    clearFlash: 'rgba(46, 204, 113, 0.32)',
    missFlash: 'rgba(149, 165, 166, 0.28)',
    overdriveFlash: 'rgba(250, 204, 21, 0.16)',
    judgmentPerfect: '#fef08a',
    judgmentGreat: '#67e8f9',
    judgmentGood: '#e0f2fe',
    judgmentMiss: '#cbd5e1',
    particlesPerfect: ['#ffffff', '#fef08a', '#facc15', '#67e8f9'],
    particlesGreat: ['#67e8f9', '#22d3ee', '#c084fc', '#e0f2fe'],
    particlesGood: ['#a5f3fc', '#c084fc', '#e2e8f0'],
    particlesMiss: ['#94a3b8', '#64748b', '#475569'],
    uiAccent: '#22d3ee',
    uiText: '#f1f5f9',
    uiMuted: '#94a3b8',
    swatches: ['#06080f', '#22d3ee', '#a855f7'],
    grainOpacity: 0.032,
  },

  'spectrum-prism': {
    id: 'spectrum-prism',
    name: 'Spectrum Prism',
    tagline: 'Chromatic glass inspired by the icon',
    tier: 'free',
    bgCenter: '#141224',
    bgEdge: '#07070e',
    ambientGlow: 'rgba(168, 85, 247, 0.16)',
    ringTrack: '#18182b',
    ringTrackBorder: 'rgba(244, 114, 182, 0.34)',
    ringRail: 'rgba(255, 255, 255, 0.2)',
    ringGlow: '#38bdf8',
    chevron: 'rgba(253, 224, 71, 0.6)',
    cursorFill: '#ffffff',
    cursorCore: '#fef9c3',
    cursorGlow: '#f472b6',
    targetOuter: 'rgba(244, 114, 182, 0.3)',
    targetFill: '#ec4899',
    targetRing: '#38bdf8',
    targetPerfectCore: '#ffffff',
    targetReticle: 'rgba(253, 224, 71, 0.72)',
    doublePulseAccent: '#34d399',
    overdriveArc: '#f472b6',
    overdriveGlow: 'rgba(56, 189, 248, 0.55)',
    clearFlash: 'rgba(52, 211, 153, 0.3)',
    missFlash: 'rgba(148, 163, 184, 0.24)',
    overdriveFlash: 'rgba(244, 114, 182, 0.18)',
    judgmentPerfect: '#ffffff',
    judgmentGreat: '#f9a8d4',
    judgmentGood: '#bae6fd',
    judgmentMiss: '#cbd5e1',
    particlesPerfect: ['#ffffff', '#fde047', '#f472b6', '#38bdf8', '#34d399'],
    particlesGreat: ['#f472b6', '#a855f7', '#38bdf8'],
    particlesGood: ['#e0f2fe', '#fbcfe8', '#ddd6fe'],
    particlesMiss: ['#94a3b8', '#64748b'],
    uiAccent: '#f472b6',
    uiText: '#f8fafc',
    uiMuted: '#a1a1aa',
    swatches: ['#38bdf8', '#f472b6', '#facc15'],
    prismHueShift: true,
    grainOpacity: 0.03,
  },

  'solar-dusk': {
    id: 'solar-dusk',
    name: 'Solar Dusk',
    tagline: 'Amber horizon & burnt coral glass',
    tier: 'free',
    bgCenter: '#231618',
    bgEdge: '#0b080a',
    ambientGlow: 'rgba(251, 146, 60, 0.15)',
    ringTrack: '#261816',
    ringTrackBorder: 'rgba(253, 186, 116, 0.34)',
    ringRail: 'rgba(254, 215, 170, 0.2)',
    ringGlow: '#f97316',
    chevron: 'rgba(253, 186, 116, 0.58)',
    cursorFill: '#fb7185',
    cursorCore: '#fff7ed',
    cursorGlow: '#fdba74',
    targetOuter: 'rgba(251, 146, 60, 0.28)',
    targetFill: '#f43f5e',
    targetRing: '#fbbf24',
    targetPerfectCore: '#fef9c3',
    targetReticle: 'rgba(253, 224, 71, 0.65)',
    doublePulseAccent: '#38bdf8',
    overdriveArc: '#fde047',
    overdriveGlow: 'rgba(251, 146, 60, 0.6)',
    clearFlash: 'rgba(52, 211, 153, 0.28)',
    missFlash: 'rgba(120, 113, 108, 0.28)',
    overdriveFlash: 'rgba(251, 146, 60, 0.16)',
    judgmentPerfect: '#fef9c3',
    judgmentGreat: '#fdba74',
    judgmentGood: '#fed7aa',
    judgmentMiss: '#d6d3d1',
    particlesPerfect: ['#ffffff', '#fef08a', '#fbbf24', '#fb7185'],
    particlesGreat: ['#fb923c', '#f43f5e', '#fde68a'],
    particlesGood: ['#fed7aa', '#fda4af'],
    particlesMiss: ['#a8a29e', '#78716c'],
    uiAccent: '#fb923c',
    uiText: '#fff7ed',
    uiMuted: '#d6b6a3',
    swatches: ['#0b080a', '#f97316', '#fb7185'],
    grainOpacity: 0.036,
  },

  'emerald-circuit': {
    id: 'emerald-circuit',
    name: 'Emerald Circuit',
    tagline: 'Razor-sharp phosphor laboratory',
    tier: 'supporter',
    bgCenter: '#0d201a',
    bgEdge: '#040a08',
    ambientGlow: 'rgba(16, 185, 129, 0.15)',
    ringTrack: '#0a2119',
    ringTrackBorder: 'rgba(52, 211, 153, 0.36)',
    ringRail: 'rgba(167, 243, 208, 0.22)',
    ringGlow: '#10b981',
    chevron: 'rgba(110, 231, 183, 0.6)',
    cursorFill: '#bef264',
    cursorCore: '#f7fee7',
    cursorGlow: '#4ade80',
    targetOuter: 'rgba(16, 185, 129, 0.28)',
    targetFill: '#10b981',
    targetRing: '#bef264',
    targetPerfectCore: '#ffffff',
    targetReticle: 'rgba(190, 242, 100, 0.68)',
    doublePulseAccent: '#2dd4bf',
    overdriveArc: '#a3e635',
    overdriveGlow: 'rgba(163, 230, 53, 0.55)',
    clearFlash: 'rgba(52, 211, 153, 0.32)',
    missFlash: 'rgba(100, 116, 139, 0.26)',
    overdriveFlash: 'rgba(163, 230, 53, 0.16)',
    judgmentPerfect: '#f7fee7',
    judgmentGreat: '#6ee7b7',
    judgmentGood: '#d1fae5',
    judgmentMiss: '#94a3b8',
    particlesPerfect: ['#ffffff', '#bef264', '#34d399', '#a7f3d0'],
    particlesGreat: ['#10b981', '#34d399', '#bef264'],
    particlesGood: ['#a7f3d0', '#d9f99d'],
    particlesMiss: ['#64748b', '#475569'],
    uiAccent: '#34d399',
    uiText: '#ecfdf5',
    uiMuted: '#8fb9a8',
    swatches: ['#040a08', '#10b981', '#bef264'],
    grainOpacity: 0.032,
  },

  'sakura-quartz': {
    id: 'sakura-quartz',
    name: 'Sakura Quartz',
    tagline: 'Velvet plum & translucent rose petal',
    tier: 'supporter',
    bgCenter: '#231521',
    bgEdge: '#0b060b',
    ambientGlow: 'rgba(244, 114, 182, 0.15)',
    ringTrack: '#261423',
    ringTrackBorder: 'rgba(249, 168, 212, 0.36)',
    ringRail: 'rgba(252, 231, 243, 0.22)',
    ringGlow: '#f472b6',
    chevron: 'rgba(251, 207, 232, 0.6)',
    cursorFill: '#fff1f2',
    cursorCore: '#ffffff',
    cursorGlow: '#fda4af',
    targetOuter: 'rgba(251, 113, 133, 0.26)',
    targetFill: '#f472b6',
    targetRing: '#fde68a',
    targetPerfectCore: '#ffffff',
    targetReticle: 'rgba(253, 230, 138, 0.72)',
    doublePulseAccent: '#c084fc',
    overdriveArc: '#fde68a',
    overdriveGlow: 'rgba(244, 114, 182, 0.55)',
    clearFlash: 'rgba(110, 231, 183, 0.26)',
    missFlash: 'rgba(148, 163, 184, 0.24)',
    overdriveFlash: 'rgba(249, 168, 212, 0.18)',
    judgmentPerfect: '#fffbeb',
    judgmentGreat: '#f9a8d4',
    judgmentGood: '#fce7f3',
    judgmentMiss: '#cbd5e1',
    particlesPerfect: ['#ffffff', '#fde68a', '#f9a8d4', '#fecdd3'],
    particlesGreat: ['#f472b6', '#fda4af', '#fbcfe8'],
    particlesGood: ['#fce7f3', '#e9d5ff'],
    particlesMiss: ['#a8a29e', '#94a3b8'],
    uiAccent: '#f9a8d4',
    uiText: '#fdf2f8',
    uiMuted: '#c8a5bc',
    swatches: ['#0b060b', '#f472b6', '#fde68a'],
    grainOpacity: 0.03,
  },

  'ultraviolet-glass': {
    id: 'ultraviolet-glass',
    name: 'Ultraviolet Glass',
    tagline: 'Deep indigo prism with electric violet',
    tier: 'supporter',
    bgCenter: '#18112d',
    bgEdge: '#070412',
    ambientGlow: 'rgba(139, 92, 246, 0.18)',
    ringTrack: '#160f2b',
    ringTrackBorder: 'rgba(167, 139, 250, 0.38)',
    ringRail: 'rgba(221, 214, 254, 0.22)',
    ringGlow: '#8b5cf6',
    chevron: 'rgba(196, 181, 253, 0.6)',
    cursorFill: '#38bdf8',
    cursorCore: '#f0f9ff',
    cursorGlow: '#818cf8',
    targetOuter: 'rgba(139, 92, 246, 0.3)',
    targetFill: '#7c3aed',
    targetRing: '#e879f9',
    targetPerfectCore: '#f0f9ff',
    targetReticle: 'rgba(232, 121, 249, 0.72)',
    doublePulseAccent: '#38bdf8',
    overdriveArc: '#e879f9',
    overdriveGlow: 'rgba(192, 132, 252, 0.6)',
    clearFlash: 'rgba(56, 189, 248, 0.28)',
    missFlash: 'rgba(148, 163, 184, 0.26)',
    overdriveFlash: 'rgba(232, 121, 249, 0.18)',
    judgmentPerfect: '#f5f3ff',
    judgmentGreat: '#e879f9',
    judgmentGood: '#c4b5fd',
    judgmentMiss: '#a5b4fc',
    particlesPerfect: ['#ffffff', '#e879f9', '#38bdf8', '#c4b5fd'],
    particlesGreat: ['#8b5cf6', '#a855f7', '#38bdf8'],
    particlesGood: ['#ddd6fe', '#bae6fd'],
    particlesMiss: ['#64748b', '#475569'],
    uiAccent: '#a78bfa',
    uiText: '#f5f3ff',
    uiMuted: '#a79ec7',
    swatches: ['#070412', '#8b5cf6', '#e879f9'],
    grainOpacity: 0.032,
  },

  'monochrome-leica': {
    id: 'monochrome-leica',
    name: 'Monochrome Leica',
    tagline: 'Editorial matte black, bone & vermilion',
    tier: 'supporter',
    bgCenter: '#1b1b1c',
    bgEdge: '#09090a',
    ambientGlow: 'rgba(244, 244, 245, 0.08)',
    ringTrack: '#18181b',
    ringTrackBorder: 'rgba(244, 244, 245, 0.34)',
    ringRail: 'rgba(244, 244, 245, 0.2)',
    ringGlow: '#e4e4e7',
    chevron: 'rgba(244, 244, 245, 0.5)',
    cursorFill: '#ef4444',
    cursorCore: '#fef2f2',
    cursorGlow: '#f87171',
    targetOuter: 'rgba(239, 68, 68, 0.24)',
    targetFill: '#e4e4e7',
    targetRing: '#ef4444',
    targetPerfectCore: '#ef4444',
    targetReticle: 'rgba(244, 244, 245, 0.6)',
    doublePulseAccent: '#ef4444',
    overdriveArc: '#ef4444',
    overdriveGlow: 'rgba(239, 68, 68, 0.52)',
    clearFlash: 'rgba(244, 244, 245, 0.22)',
    missFlash: 'rgba(239, 68, 68, 0.22)',
    overdriveFlash: 'rgba(239, 68, 68, 0.14)',
    judgmentPerfect: '#ffffff',
    judgmentGreat: '#f87171',
    judgmentGood: '#d4d4d8',
    judgmentMiss: '#a1a1aa',
    particlesPerfect: ['#ffffff', '#ef4444', '#e4e4e7', '#fca5a5'],
    particlesGreat: ['#e4e4e7', '#f87171', '#a1a1aa'],
    particlesGood: ['#d4d4d8', '#a1a1aa'],
    particlesMiss: ['#71717a', '#52525b'],
    uiAccent: '#ef4444',
    uiText: '#fafafa',
    uiMuted: '#a1a1aa',
    swatches: ['#09090a', '#e4e4e7', '#ef4444'],
    grainOpacity: 0.044,
  },

  'aurora-frost': {
    id: 'aurora-frost',
    name: 'Aurora Frost',
    tagline: 'Arctic twilight & glacial teal ribbon',
    tier: 'supporter',
    bgCenter: '#0d1f26',
    bgEdge: '#040a0e',
    ambientGlow: 'rgba(45, 212, 191, 0.15)',
    ringTrack: '#0b1e24',
    ringTrackBorder: 'rgba(94, 234, 212, 0.34)',
    ringRail: 'rgba(204, 251, 241, 0.22)',
    ringGlow: '#2dd4bf',
    chevron: 'rgba(153, 246, 228, 0.58)',
    cursorFill: '#60a5fa',
    cursorCore: '#f0f9ff',
    cursorGlow: '#5eead4',
    targetOuter: 'rgba(56, 189, 248, 0.26)',
    targetFill: '#14b8a6',
    targetRing: '#93c5fd',
    targetPerfectCore: '#ecfeff',
    targetReticle: 'rgba(153, 246, 228, 0.68)',
    doublePulseAccent: '#a78bfa',
    overdriveArc: '#5eead4',
    overdriveGlow: 'rgba(96, 165, 250, 0.58)',
    clearFlash: 'rgba(45, 212, 191, 0.3)',
    missFlash: 'rgba(148, 163, 184, 0.25)',
    overdriveFlash: 'rgba(94, 234, 212, 0.16)',
    judgmentPerfect: '#ecfeff',
    judgmentGreat: '#5eead4',
    judgmentGood: '#bae6fd',
    judgmentMiss: '#94a3b8',
    particlesPerfect: ['#ffffff', '#5eead4', '#93c5fd', '#a7f3d0'],
    particlesGreat: ['#2dd4bf', '#60a5fa', '#ccfbf1'],
    particlesGood: ['#bae6fd', '#99f6e4'],
    particlesMiss: ['#64748b', '#475569'],
    uiAccent: '#2dd4bf',
    uiText: '#f0fdfa',
    uiMuted: '#8eb5b8',
    swatches: ['#040a0e', '#2dd4bf', '#60a5fa'],
    grainOpacity: 0.03,
  },
};

export const FREE_TRAIL_IDS: readonly TrailId[] = ['comet'];

export const SUPPORTER_TRAIL_IDS: readonly TrailId[] = [
  'prism-ribbon',
  'dual-helix',
  'laser',
];

export const TRAILS: Record<TrailId, TrailDefinition> = {
  comet: {
    id: 'comet',
    name: 'Comet',
    tagline: 'Smooth tapered luminous tail',
    tier: 'free',
  },
  'prism-ribbon': {
    id: 'prism-ribbon',
    name: 'Prism Ribbon',
    tagline: 'Multi-band chromatic silk arc',
    tier: 'supporter',
  },
  'dual-helix': {
    id: 'dual-helix',
    name: 'Dual Helix',
    tagline: 'Braided orbital light filaments',
    tier: 'supporter',
  },
  laser: {
    id: 'laser',
    name: 'Laser',
    tagline: 'Crisp high-energy blade beam',
    tier: 'supporter',
  },
};

export function getTheme(id: ThemeId): ThemePalette {
  return typeof id === 'string' && Object.hasOwn(THEMES, id)
    ? THEMES[id]
    : THEMES['obsidian-cyan'];
}

export function getTrail(id: TrailId): TrailDefinition {
  return typeof id === 'string' && Object.hasOwn(TRAILS, id)
    ? TRAILS[id]
    : TRAILS.comet;
}

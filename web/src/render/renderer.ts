import { angularDistanceInDirection } from '../core/math.ts';
import type {
  AudioPackId,
  GameState,
  SimEvent,
  ThemeId,
  TrailId,
} from '../core/types.ts';
import { EffectsManager } from './effects.ts';
import { getTheme, type ThemePalette } from './themes.ts';

export type { AudioPackId };

export interface RendererOptions {
  reducedMotion: boolean;
  colorblindCues: boolean;
}

export interface GameRenderer {
  setTheme(themeId: ThemeId): void;
  setTrail(trailId: TrailId): void;
  setOptions(opts: RendererOptions): void;
  handleEvents(events: readonly SimEvent[], state: GameState): void;
  render(state: GameState, dt: number): void;
  resize(width: number, height: number, dpr: number): void;
  destroy(): void;
}

interface TrailSample {
  angle: number;
  direction: 1 | -1;
  age: number;
}

interface RingGeometry {
  cx: number;
  cy: number;
  radius: number;
  trackWidth: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function computeGeometry(width: number, height: number): RingGeometry {
  const minDim = Math.max(240, Math.min(width, height));
  const radius = clamp(minDim * 0.34, 100, 210);
  const trackWidth = radius * 0.255;
  return {
    cx: width * 0.5,
    cy: height * 0.5,
    radius,
    trackWidth,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function createGrainPattern(
  ctx: CanvasRenderingContext2D,
): CanvasPattern | null {
  if (typeof document === 'undefined') return null;
  const tile = document.createElement('canvas');
  tile.width = 128;
  tile.height = 128;
  const gctx = tile.getContext('2d');
  if (!gctx) return null;

  const img = gctx.createImageData(tile.width, tile.height);
  const data = img.data;
  // Deterministic lightweight noise (no Math.random spikes needed)
  let s = 0x51f15e;
  for (let i = 0; i < data.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const v = (s >>> 24) & 0xff;
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  gctx.putImageData(img, 0, 0);
  return ctx.createPattern(tile, 'repeat');
}

export function createRenderer(canvas: HTMLCanvasElement): GameRenderer {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    // Graceful no-op fallback if 2D context is unavailable.
    return {
      setTheme() {},
      setTrail() {},
      setOptions() {},
      handleEvents() {},
      render() {},
      resize() {},
      destroy() {},
    };
  }

  let theme: ThemePalette = getTheme('obsidian-cyan');
  let trailId: TrailId = 'comet';
  let options: RendererOptions = {
    reducedMotion: false,
    colorblindCues: false,
  };

  let width = Math.max(1, canvas.clientWidth || 800);
  let height = Math.max(1, canvas.clientHeight || 600);
  let dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2.5));
  let geom: RingGeometry = computeGeometry(width, height);
  let grainPattern: CanvasPattern | null = createGrainPattern(ctx);

  const effects = new EffectsManager();
  const trail: TrailSample[] = [];
  let visualTime = 0;
  let lastAngle: number | null = null;
  let smoothedOverdrive = 0;
  let targetSpawnPulse = 0;

  const angleToPoint = (
    angle: number,
    radius = geom.radius,
  ): { x: number; y: number } => ({
    x: geom.cx + Math.cos(angle) * radius,
    y: geom.cy + Math.sin(angle) * radius,
  });

  const resize = (nextW: number, nextH: number, nextDpr: number): void => {
    width = Math.max(1, Math.floor(nextW));
    height = Math.max(1, Math.floor(nextH));
    dpr = clamp(nextDpr || 1, 1, 2.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    geom = computeGeometry(width, height);
  };

  resize(width, height, dpr);

  const drawBackdrop = (state: GameState): void => {
    // Deep radial vignette
    const maxR = Math.hypot(width, height) * 0.68;
    const bg = ctx.createRadialGradient(
      geom.cx,
      geom.cy,
      geom.radius * 0.25,
      geom.cx,
      geom.cy,
      maxR,
    );
    bg.addColorStop(0, theme.bgCenter);
    bg.addColorStop(1, theme.bgEdge);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle cached film grain texture
    if (grainPattern) {
      ctx.save();
      ctx.globalAlpha = theme.grainOpacity;
      ctx.fillStyle = grainPattern;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Living ambient glow halo behind ring
    const breath = options.reducedMotion
      ? 1
      : 0.94 + Math.sin(visualTime * 1.35) * 0.06;
    const comboLift = Math.min(0.45, state.combo * 0.025);
    const bloomBoost = effects.overdriveBloom * 0.55;
    const haloRadius = geom.radius * (1.72 + bloomBoost * 0.22) * breath;

    const halo = ctx.createRadialGradient(
      geom.cx,
      geom.cy,
      geom.radius * 0.5,
      geom.cx,
      geom.cy,
      haloRadius,
    );
    halo.addColorStop(0, theme.ambientGlow);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.save();
    ctx.globalAlpha = clamp(0.85 + comboLift + bloomBoost, 0, 1.35);
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  };

  const applyAlphaToColor = (color: string, alpha: number): string => {
    const a = clamp(alpha, 0, 1);
    const trimmed = color.trim();
    if (trimmed.startsWith('#')) {
      const hex = trimmed.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        const r = parseInt(hex[0] + hex[0], 16);
        const g = parseInt(hex[1] + hex[1], 16);
        const b = parseInt(hex[2] + hex[2], 16);
        return `rgba(${r}, ${g}, ${b}, ${a})`;
      }
      if (hex.length === 6 || hex.length === 8) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        return `rgba(${r}, ${g}, ${b}, ${a})`;
      }
    }
    const rgbMatch = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*[\d.]+)?\s*\)$/i.exec(trimmed);
    if (rgbMatch) {
      return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${a})`;
    }
    return trimmed;
  };

  const getRingAccentColor = (alpha = 1): string => {
    if (theme.prismHueShift) {
      const hue = (visualTime * 28) % 360;
      return `hsla(${hue.toFixed(1)}, 90%, 66%, ${clamp(alpha, 0, 1)})`;
    }
    if (alpha >= 0.999) return theme.ringGlow;
    return applyAlphaToColor(theme.ringGlow, alpha);
  };

  const drawRingTrack = (state: GameState, ringR: number): void => {
    const { cx, cy, trackWidth } = geom;
    const outerR = ringR + trackWidth * 0.5;
    const innerR = ringR - trackWidth * 0.5;

    ctx.save();

    // Soft additive bloom beneath the ring
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = getRingAccentColor();
    ctx.lineWidth = trackWidth * 1.18;
    ctx.globalAlpha =
      0.06 +
      effects.overdriveBloom * 0.1 +
      Math.min(0.06, state.combo * 0.004) +
      effects.ringKick * 0.05;
    ctx.stroke();
    ctx.restore();

    // Main track body
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = theme.ringTrack;
    ctx.lineWidth = trackWidth;
    ctx.stroke();

    // Outer & inner architectural bevel borders
    ctx.beginPath();
    ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
    ctx.strokeStyle = theme.ringTrackBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.strokeStyle = theme.ringTrackBorder;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Inner precision rail (subtle architectural hairline)
    ctx.beginPath();
    ctx.arc(cx, cy, innerR - 8, 0, Math.PI * 2);
    ctx.strokeStyle = theme.ringRail;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Center quiet dial tick marks (12 subtle architectural ticks)
    const tickInner = innerR - 14;
    const tickOuter = innerR - 9;
    ctx.strokeStyle = theme.ringRail;
    ctx.lineWidth = 1;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * tickInner, cy + Math.sin(a) * tickInner);
      ctx.lineTo(cx + Math.cos(a) * tickOuter, cy + Math.sin(a) * tickOuter);
      ctx.stroke();
    }

    // Center readiness ring on title screen
    if (state.phase === 'title') {
      const pulse = options.reducedMotion
        ? 0.35
        : 0.25 + 0.15 * Math.sin(visualTime * 2.4);
      ctx.beginPath();
      ctx.arc(cx, cy, innerR * 0.44, 0, Math.PI * 2);
      ctx.strokeStyle = theme.uiAccent;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Outer radial Overdrive / Flow progress arc
    const odRadius = outerR + 11;
    ctx.beginPath();
    ctx.arc(cx, cy, odRadius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 3;
    ctx.stroke();

    if (smoothedOverdrive > 0.008 || state.overdriveActive) {
      const arcSpan = state.overdriveActive
        ? Math.PI * 2
        : smoothedOverdrive * Math.PI * 2;
      const startA = -Math.PI * 0.5;
      const endA = startA + arcSpan;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, odRadius, startA, endA, false);
      ctx.strokeStyle = state.overdriveActive
        ? theme.overdriveArc
        : theme.uiAccent;
      ctx.lineWidth = state.overdriveActive ? 4 : 3;
      ctx.shadowColor = state.overdriveActive
        ? theme.overdriveGlow
        : theme.ringGlow;
      ctx.shadowBlur = state.overdriveActive ? 14 : 8;
      ctx.stroke();

      // Luminous leading tip dot on partial charge
      if (!state.overdriveActive && arcSpan > 0.08) {
        const tipX = cx + Math.cos(endA) * odRadius;
        const tipY = cy + Math.sin(endA) * odRadius;
        ctx.beginPath();
        ctx.arc(tipX, tipY, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
      ctx.restore();
    }

    // Directional chevrons along the track indicating CW vs CCW travel
    drawDirectionalChevrons(state, ringR);

    ctx.restore();
  };

  const drawDirectionalChevrons = (state: GameState, ringR: number): void => {
    const count = options.colorblindCues ? 8 : 6;
    const baseAlpha = options.colorblindCues ? 0.8 : 0.34;
    const alpha = clamp(
      baseAlpha + effects.directionPulse * 0.5,
      0.15,
      0.95,
    );
    const dir = state.direction;
    const drift = options.reducedMotion
      ? 0
      : visualTime * dir * 0.16;
    const size = options.colorblindCues ? 7.5 : 5.5;

    ctx.save();
    ctx.strokeStyle = options.colorblindCues ? theme.uiText : theme.chevron;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = options.colorblindCues ? 2.2 : 1.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + drift;
      const x = geom.cx + Math.cos(a) * ringR;
      const y = geom.cy + Math.sin(a) * ringR;

      // Tangent angle in the direction of travel: CW = a + π/2, CCW = a - π/2
      const tangent = a + dir * Math.PI * 0.5;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tangent);
      ctx.beginPath();
      ctx.moveTo(-size * 0.6, -size * 0.75);
      ctx.lineTo(size * 0.6, 0);
      ctx.lineTo(-size * 0.6, size * 0.75);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  };

  const drawTrail = (state: GameState, ringR: number): void => {
    if (trail.length < 2) return;

    const comboFactor = Math.min(1, state.combo / 16);
    const odFactor = effects.overdriveBloom;
    const maxAlpha = 0.55 + comboFactor * 0.25 + odFactor * 0.18;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (trailId === 'comet') {
      for (let i = 1; i < trail.length; i++) {
        const prev = trail[i - 1];
        const curr = trail[i];
        const t = i / (trail.length - 1); // 0 = oldest, 1 = newest
        const p0 = angleToPoint(prev.angle, ringR);
        const p1 = angleToPoint(curr.angle, ringR);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = theme.prismHueShift
          ? `hsl(${((visualTime * 60 + i * 9) % 360).toFixed(0)}, 92%, 68%)`
          : i > trail.length - 6
            ? theme.cursorCore
            : theme.cursorGlow;
        ctx.globalAlpha = t * t * maxAlpha;
        ctx.lineWidth = Math.max(1.5, geom.trackWidth * (0.06 + t * 0.24));
        ctx.stroke();
      }
    } else if (trailId === 'prism-ribbon') {
      const bands = 3;
      const bandOffsets = [-geom.trackWidth * 0.22, 0, geom.trackWidth * 0.22];
      for (let b = 0; b < bands; b++) {
        const rBand = ringR + bandOffsets[b];
        for (let i = 1; i < trail.length; i++) {
          const prev = trail[i - 1];
          const curr = trail[i];
          const t = i / (trail.length - 1);
          const p0 = angleToPoint(prev.angle, rBand);
          const p1 = angleToPoint(curr.angle, rBand);
          const hue = (visualTime * 95 + b * 75 + i * 7) % 360;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = `hsl(${hue.toFixed(0)}, 95%, 66%)`;
          ctx.globalAlpha = t * maxAlpha * (b === 1 ? 0.9 : 0.62);
          ctx.lineWidth = Math.max(1.5, geom.trackWidth * (0.05 + t * 0.16));
          ctx.stroke();
        }
      }
    } else if (trailId === 'dual-helix') {
      const amp = geom.trackWidth * 0.34;
      for (let strand = 0; strand < 2; strand++) {
        const phaseOffset = strand * Math.PI;
        const strandColor = strand === 0 ? theme.cursorGlow : theme.uiAccent;
        for (let i = 1; i < trail.length; i++) {
          const prev = trail[i - 1];
          const curr = trail[i];
          const t = i / (trail.length - 1);
          const w0 = Math.sin((i - 1) * 0.62 + visualTime * 11 + phaseOffset) * amp * (1 - t * 0.3);
          const w1 = Math.sin(i * 0.62 + visualTime * 11 + phaseOffset) * amp * (1 - t * 0.3);
          const p0 = angleToPoint(prev.angle, ringR + w0);
          const p1 = angleToPoint(curr.angle, ringR + w1);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = strandColor;
          ctx.globalAlpha = t * maxAlpha * 0.85;
          ctx.lineWidth = Math.max(1.4, 1.5 + t * 4.5);
          ctx.stroke();
        }
      }
    } else if (trailId === 'laser') {
      // Crisp high-energy blade along the ring centerline with bright core
      ctx.beginPath();
      for (let i = 0; i < trail.length; i++) {
        const p = angleToPoint(trail[i].angle, ringR);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = theme.cursorGlow;
      ctx.globalAlpha = maxAlpha * 0.55;
      ctx.lineWidth = geom.trackWidth * 0.3;
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = maxAlpha * 0.92;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    ctx.restore();
  };

  const drawTarget = (state: GameState, ringR: number): void => {
    const tAngle = state.target.angle;
    const isDouble = Boolean(state.target.isDouble);
    const pulseStage = state.target.pulseStage ?? 1;
    const pos = angleToPoint(tAngle, ringR);

    const breathe = options.reducedMotion
      ? 1
      : 1 + Math.sin(visualTime * 4.5) * 0.055;
    const spawnScale = 1 + targetSpawnPulse * 0.35;
    const dotRadius = geom.trackWidth * 0.36 * state.target.radiusScale * breathe * spawnScale;

    ctx.save();

    // Subtle target zone arc painted on the ring track
    ctx.beginPath();
    ctx.arc(
      geom.cx,
      geom.cy,
      ringR,
      tAngle - state.targetHalfWidth,
      tAngle + state.targetHalfWidth,
      false,
    );
    ctx.strokeStyle = isDouble && pulseStage === 2
      ? theme.doublePulseAccent
      : theme.targetOuter;
    ctx.lineWidth = options.colorblindCues ? geom.trackWidth * 0.96 : geom.trackWidth * 0.88;
    ctx.lineCap = 'butt';
    ctx.globalAlpha = options.colorblindCues ? 0.58 : 0.46;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Colorblind-safe thick notch markers flanking the target arc edges
    if (options.colorblindCues) {
      const notchAngles = [
        tAngle - state.targetHalfWidth,
        tAngle + state.targetHalfWidth,
      ];
      ctx.strokeStyle = theme.uiText;
      ctx.lineWidth = 3;
      for (const na of notchAngles) {
        const inner = angleToPoint(na, ringR - geom.trackWidth * 0.54);
        const outer = angleToPoint(na, ringR + geom.trackWidth * 0.54);
        ctx.beginPath();
        ctx.moveTo(inner.x, inner.y);
        ctx.lineTo(outer.x, outer.y);
        ctx.stroke();
      }
    }

    // Approach reticle that tightens softly as the cursor nears the target
    if (state.phase === 'playing') {
      const dist = angularDistanceInDirection(
        state.cursorAngle,
        tAngle,
        state.direction,
      );
      if (dist < 1.35 && dist > 0.02) {
        const closeness = 1 - clamp(dist / 1.35, 0, 1);
        const reticleR = dotRadius * (1.1 + (1 - closeness) * 1.1);
        ctx.save();
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, reticleR, 0, Math.PI * 2);
        ctx.strokeStyle = isDouble
          ? theme.doublePulseAccent
          : theme.targetReticle;
        ctx.globalAlpha = 0.2 + closeness * 0.65;
        ctx.lineWidth = 1.6 + closeness * 1.2;
        ctx.setLineDash(options.colorblindCues ? [4, 3] : []);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Outer ambient orb glow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const orbGlow = ctx.createRadialGradient(
      pos.x,
      pos.y,
      dotRadius * 0.2,
      pos.x,
      pos.y,
      dotRadius * 2.1,
    );
    orbGlow.addColorStop(
      0,
      isDouble && pulseStage === 2 ? theme.doublePulseAccent : theme.targetRing,
    );
    orbGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, dotRadius * 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Double-pulse outer ring cue for Surge targets
    if (isDouble) {
      const dpRadius =
        dotRadius * (pulseStage === 1 ? 1.48 : 1.32) +
        (options.reducedMotion ? 0 : Math.sin(visualTime * 11) * 1.8);
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, dpRadius, 0, Math.PI * 2);
      ctx.strokeStyle = theme.doublePulseAccent;
      ctx.lineWidth = pulseStage === 2 ? 3 : 2;
      ctx.setLineDash(pulseStage === 1 ? [5, 4] : []);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Prism Dot body
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, dotRadius, 0, Math.PI * 2);
    ctx.fillStyle =
      isDouble && pulseStage === 2 ? theme.doublePulseAccent : theme.targetFill;
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = theme.targetRing;
    ctx.stroke();

    // Inner Perfect-zone micro-core
    const coreR = Math.max(3.5, dotRadius * 0.36);
    if (options.colorblindCues) {
      // Double ring + crisp diamond core for shape-based distinction
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, dotRadius * 0.68, 0, Math.PI * 2);
      ctx.strokeStyle = theme.targetPerfectCore;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(Math.PI * 0.25);
      ctx.fillStyle = theme.targetPerfectCore;
      ctx.fillRect(-coreR * 0.9, -coreR * 0.9, coreR * 1.8, coreR * 1.8);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, coreR, 0, Math.PI * 2);
      ctx.fillStyle = theme.targetPerfectCore;
      ctx.shadowColor = theme.targetPerfectCore;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.restore();
  };

  const drawCursor = (state: GameState, ringR: number): void => {
    const angle = state.cursorAngle;
    const pos = angleToPoint(angle, ringR);

    // Subtle anticipation stretch at high speed or during double-pulse hold
    const speedNorm = clamp((state.angularSpeed - 2.0) / 3.0, 0, 1);
    const holdBoost = state.doublePulseTimer && state.doublePulseTimer > 0 ? 0.14 : 0;
    const pillLength = geom.trackWidth * (0.94 + holdBoost);
    const pillThickness = Math.max(7, geom.trackWidth * (0.24 - speedNorm * 0.03));

    ctx.save();
    ctx.translate(pos.x, pos.y);
    // Rotate to radial outward angle so pill always spans RADIALLY across the track!
    ctx.rotate(angle);

    // Soft additive aura
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = theme.cursorGlow;
    ctx.shadowBlur = 18 + effects.overdriveBloom * 12;
    drawRoundedRect(
      ctx,
      -pillLength * 0.52,
      -pillThickness * 0.65,
      pillLength * 1.04,
      pillThickness * 1.3,
      pillThickness * 0.65,
    );
    ctx.fillStyle = theme.cursorGlow;
    ctx.globalAlpha = 0.52;
    ctx.fill();
    ctx.restore();

    // Main pill body
    drawRoundedRect(
      ctx,
      -pillLength * 0.5,
      -pillThickness * 0.5,
      pillLength,
      pillThickness,
      pillThickness * 0.5,
    );
    ctx.fillStyle = theme.cursorFill;
    ctx.fill();

    // Crisp luminous center spine
    drawRoundedRect(
      ctx,
      -pillLength * 0.36,
      -pillThickness * 0.2,
      pillLength * 0.72,
      pillThickness * 0.4,
      pillThickness * 0.2,
    );
    ctx.fillStyle = theme.cursorCore;
    ctx.fill();

    // High-contrast outline
    drawRoundedRect(
      ctx,
      -pillLength * 0.5,
      -pillThickness * 0.5,
      pillLength,
      pillThickness,
      pillThickness * 0.5,
    );
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  };

  const handleEvents = (events: readonly SimEvent[], state: GameState): void => {
    for (const ev of events) {
      switch (ev.type) {
        case 'hit': {
          const p = angleToPoint(ev.angle, geom.radius);
          const tangent = ev.angle + ev.direction * Math.PI * 0.5;
          effects.spawnHitParticles(
            p.x,
            p.y,
            tangent,
            ev.judgment,
            theme,
            ev.combo,
          );

          if (ev.judgment === 'perfect') {
            effects.triggerHitstop(0.022);
            effects.triggerRingKick(0.8);
            effects.spawnShockwave(
              p.x,
              p.y,
              10,
              geom.trackWidth * 2.2,
              theme.judgmentPerfect,
              2.6,
              0.38,
            );
            if (ev.combo >= 8) {
              effects.addShake(2.2, ev.angle);
            }
            effects.spawnPopup(
              p.x,
              p.y - 26,
              ev.isDoubleFirst ? 'PULSE 1' : 'PERFECT',
              theme.judgmentPerfect,
              {
                subtext:
                  ev.multiplier > 1 ? `+${ev.points} · ×${ev.multiplier}` : `+${ev.points}`,
                size: 16,
              },
            );
          } else if (ev.judgment === 'great') {
            effects.spawnShockwave(
              p.x,
              p.y,
              8,
              geom.trackWidth * 1.65,
              theme.judgmentGreat,
              2.0,
              0.32,
            );
            effects.spawnPopup(
              p.x,
              p.y - 24,
              ev.isDoubleFirst ? 'PULSE 1' : 'GREAT',
              theme.judgmentGreat,
              {
                subtext: `+${ev.points}`,
                size: 14,
                duration: 0.52,
              },
            );
          } else {
            effects.spawnPopup(p.x, p.y - 22, 'GOOD', theme.judgmentGood, {
              subtext: `+${ev.points}`,
              size: 13,
              duration: 0.46,
            });
          }
          break;
        }

        case 'reverse': {
          effects.triggerDirectionPulse();
          const p = angleToPoint(ev.angle, geom.radius);
          effects.spawnShockwave(
            p.x,
            p.y,
            6,
            geom.trackWidth * 1.1,
            theme.chevron,
            1.6,
            0.24,
          );
          break;
        }

        case 'miss': {
          const p = angleToPoint(ev.angle, geom.radius);
          effects.spawnHitParticles(p.x, p.y, ev.angle, 'miss', theme, 0);
          effects.addShake(3.8, ev.angle + Math.PI);
          effects.triggerFlash(theme.missFlash, 0.28, 2.2);
          effects.spawnPopup(
            p.x,
            p.y - 22,
            ev.reason === 'passed' ? 'PASSED' : 'MISS',
            theme.judgmentMiss,
            { size: 15, duration: 0.65 },
          );
          break;
        }

        case 'levelComplete': {
          effects.triggerHitstop(0.026);
          effects.triggerFlash(theme.clearFlash, 0.34, 1.8);
          effects.spawnShockwave(
            geom.cx,
            geom.cy,
            geom.radius,
            geom.radius * 2.15,
            theme.uiAccent,
            4.5,
            0.62,
          );
          effects.spawnShockwave(
            geom.cx,
            geom.cy,
            geom.radius * 0.72,
            geom.radius * 1.65,
            theme.judgmentPerfect,
            2.6,
            0.48,
          );
          effects.spawnPopup(
            geom.cx,
            geom.cy - geom.radius * 0.24,
            `LEVEL ${ev.level} CLEAR`,
            theme.judgmentPerfect,
            {
              subtext: ev.perfectCount > 0 ? `${ev.perfectCount} Perfect` : undefined,
              size: 18,
              duration: 0.85,
            },
          );
          break;
        }

        case 'gameOver': {
          effects.addShake(4.2);
          effects.triggerFlash(theme.missFlash, 0.32, 1.6);
          break;
        }

        case 'overdriveChange': {
          if (ev.active) {
            effects.triggerFlash(theme.overdriveFlash, 0.22, 2.1);
            effects.spawnShockwave(
              geom.cx,
              geom.cy,
              geom.radius * 0.92,
              geom.radius * 1.78,
              theme.overdriveArc,
              3.5,
              0.52,
            );
            effects.spawnPopup(
              geom.cx,
              geom.cy - geom.radius - 36,
              'OVERDRIVE',
              theme.overdriveArc,
              { size: 15, duration: 0.72 },
            );
          }
          break;
        }

        case 'targetSpawn': {
          targetSpawnPulse = 1;
          if (ev.target.isDouble) {
            const p = angleToPoint(ev.target.angle, geom.radius);
            effects.spawnShockwave(
              p.x,
              p.y,
              6,
              geom.trackWidth * 1.4,
              theme.doublePulseAccent,
              2.2,
              0.38,
            );
          }
          break;
        }

        case 'start': {
          trail.length = 0;
          lastAngle = state.cursorAngle;
          effects.clearTransient();
          effects.triggerDirectionPulse();
          break;
        }
      }
    }
  };

  const render = (state: GameState, dt: number): void => {
    const safeDt = clamp(dt, 0, 0.05);
    visualTime += safeDt;
    targetSpawnPulse = Math.max(0, targetSpawnPulse - safeDt * 4.5);
    smoothedOverdrive +=
      (state.overdriveCharge - smoothedOverdrive) * Math.min(1, safeDt * 8);

    effects.update(safeDt, state.overdriveActive);

    // Record cursor trail samples
    const shouldTrail = state.phase === 'playing' || state.phase === 'title';
    if (shouldTrail) {
      const moved =
        lastAngle === null || Math.abs(state.cursorAngle - lastAngle) > 0.0005;
      if (moved) {
        trail.push({
          angle: state.cursorAngle,
          direction: state.direction,
          age: 0,
        });
        lastAngle = state.cursorAngle;
      }
    }
    const maxSamples = options.reducedMotion
      ? 10
      : Math.min(44, 18 + Math.floor(state.combo * 1.1) + (state.overdriveActive ? 10 : 0));
    const maxAge = options.reducedMotion ? 0.14 : 0.28 + Math.min(0.18, state.combo * 0.01);

    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].age += safeDt;
      if (trail[i].age > maxAge) {
        trail.splice(i, 1);
      }
    }
    if (trail.length > maxSamples) {
      trail.splice(0, trail.length - maxSamples);
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Apply micro screen shake
    const sx = effects.shakeX;
    const sy = effects.shakeY;
    if (sx !== 0 || sy !== 0) {
      ctx.translate(sx, sy);
    }

    drawBackdrop(state);

    const ringR =
      geom.radius +
      effects.ringKick * 3.5 +
      (options.reducedMotion ? 0 : Math.sin(visualTime * 1.9) * (state.phase === 'title' ? 1.5 : 0));

    drawRingTrack(state, ringR);
    drawTrail(state, ringR);
    drawTarget(state, ringR);
    drawCursor(state, ringR);

    effects.renderShockwaves(ctx);
    effects.renderParticles(ctx);
    effects.renderPopups(ctx);
    effects.renderFlash(ctx, width, height);

    ctx.restore();
  };

  return {
    setTheme(themeId: ThemeId): void {
      theme = getTheme(themeId);
    },
    setTrail(nextTrail: TrailId): void {
      trailId = nextTrail;
    },
    setOptions(opts: RendererOptions): void {
      options = { ...opts };
      effects.setReducedMotion(opts.reducedMotion);
    },
    handleEvents,
    render,
    resize,
    destroy(): void {
      effects.clearTransient();
      trail.length = 0;
      grainPattern = null;
    },
  };
}

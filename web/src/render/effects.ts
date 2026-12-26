import type { Judgment } from '../core/types.ts';
import type { ThemePalette } from './themes.ts';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  drag: number;
  spark?: boolean;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  lineWidth: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  subtext?: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

interface FlashState {
  color: string;
  alpha: number;
  decay: number;
}

export class EffectsManager {
  public hitstopTimer = 0;
  public shakeX = 0;
  public shakeY = 0;
  public directionPulse = 0;
  public ringKick = 0;
  public overdriveBloom = 0;

  private shakeVx = 0;
  private shakeVy = 0;
  private flash: FlashState = { color: 'transparent', alpha: 0, decay: 2.8 };
  private particles: Particle[] = [];
  private shockwaves: Shockwave[] = [];
  private popups: FloatingText[] = [];
  private reducedMotion = false;

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) {
      this.shakeX = 0;
      this.shakeY = 0;
      this.shakeVx = 0;
      this.shakeVy = 0;
      this.ringKick = 0;
      this.particles.length = Math.min(this.particles.length, 24);
    }
  }

  public triggerHitstop(durationSec: number): void {
    if (this.reducedMotion) {
      this.hitstopTimer = Math.max(this.hitstopTimer, durationSec * 0.35);
      return;
    }
    this.hitstopTimer = Math.max(this.hitstopTimer, Math.min(durationSec, 0.03));
  }

  public addShake(impulsePx: number, angle?: number): void {
    if (this.reducedMotion) return;
    const clamped = Math.min(impulsePx, 4.5);
    const theta = angle ?? Math.random() * Math.PI * 2;
    this.shakeVx += Math.cos(theta) * clamped * 38;
    this.shakeVy += Math.sin(theta) * clamped * 38;
  }

  public triggerFlash(color: string, peakAlpha = 0.28, decayRate = 2.6): void {
    const scale = this.reducedMotion ? 0.35 : 1;
    this.flash = {
      color,
      alpha: Math.min(peakAlpha * scale, 0.5),
      decay: decayRate,
    };
  }

  public triggerDirectionPulse(): void {
    this.directionPulse = 1;
  }

  public triggerRingKick(amount = 1): void {
    if (this.reducedMotion) return;
    this.ringKick = Math.min(1.4, Math.max(this.ringKick, amount));
  }

  public spawnShockwave(
    x: number,
    y: number,
    startRadius: number,
    maxRadius: number,
    color: string,
    lineWidth = 3,
    duration = 0.45,
  ): void {
    if (this.reducedMotion && this.shockwaves.length >= 2) return;
    this.shockwaves.push({
      x,
      y,
      radius: startRadius,
      maxRadius,
      lineWidth: this.reducedMotion ? Math.max(1.5, lineWidth * 0.7) : lineWidth,
      color,
      life: 0,
      maxLife: this.reducedMotion ? duration * 0.8 : duration,
    });
  }

  public spawnHitParticles(
    x: number,
    y: number,
    tangentAngle: number,
    judgment: Judgment,
    theme: ThemePalette,
    combo: number,
  ): void {
    const palette =
      judgment === 'perfect'
        ? theme.particlesPerfect
        : judgment === 'great'
          ? theme.particlesGreat
          : judgment === 'good'
            ? theme.particlesGood
            : theme.particlesMiss;

    const baseCount =
      judgment === 'perfect'
        ? 22
        : judgment === 'great'
          ? 14
          : judgment === 'good'
            ? 8
            : 16;
    const comboBonus = Math.min(10, Math.floor(combo / 4));
    const rawCount = baseCount + (judgment === 'miss' ? 0 : comboBonus);
    const count = this.reducedMotion ? Math.max(4, Math.floor(rawCount * 0.4)) : rawCount;
    const speedScale = this.reducedMotion ? 0.55 : 1;

    for (let i = 0; i < count; i++) {
      const spread = judgment === 'miss' ? Math.PI * 2 : Math.PI * 1.45;
      const dir = tangentAngle + (Math.random() - 0.5) * spread;
      const speed =
        (judgment === 'miss' ? 55 + Math.random() * 95 : 85 + Math.random() * 195) *
        speedScale;
      const color = palette[i % palette.length] ?? theme.uiAccent;
      const maxLife =
        judgment === 'perfect'
          ? 0.36 + Math.random() * 0.28
          : judgment === 'miss'
            ? 0.42 + Math.random() * 0.25
            : 0.28 + Math.random() * 0.22;

      this.particles.push({
        x,
        y,
        vx: Math.cos(dir) * speed,
        vy: Math.sin(dir) * speed,
        size: judgment === 'perfect' ? 2.2 + Math.random() * 2.4 : 1.8 + Math.random() * 2,
        alpha: 1,
        life: 0,
        maxLife,
        color,
        drag: judgment === 'miss' ? 3.2 : 4.2,
        spark: judgment === 'perfect' || judgment === 'great',
      });
    }

    // Hard cap to guarantee 60/120fps headroom
    if (this.particles.length > 180) {
      this.particles.splice(0, this.particles.length - 180);
    }
  }

  public spawnPopup(
    x: number,
    y: number,
    text: string,
    color: string,
    options?: { subtext?: string; size?: number; duration?: number },
  ): void {
    // Keep popup queue tidy
    if (this.popups.length >= 4) {
      this.popups.shift();
    }
    this.popups.push({
      x,
      y,
      vy: this.reducedMotion ? -14 : -34,
      text,
      subtext: options?.subtext,
      color,
      size: options?.size ?? 15,
      life: 0,
      maxLife: options?.duration ?? 0.62,
    });
  }

  public clearTransient(): void {
    this.hitstopTimer = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakeVx = 0;
    this.shakeVy = 0;
    this.particles = [];
    this.shockwaves = [];
    this.popups = [];
    this.flash.alpha = 0;
    this.ringKick = 0;
  }

  public update(dt: number, overdriveActive: boolean): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.05);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - safeDt);
    }

    // Spring-damped micro screen shake
    if (!this.reducedMotion) {
      const stiffness = 240;
      const damping = 22;
      const ax = -stiffness * this.shakeX - damping * this.shakeVx;
      const ay = -stiffness * this.shakeY - damping * this.shakeVy;
      this.shakeVx += ax * safeDt;
      this.shakeVy += ay * safeDt;
      this.shakeX += this.shakeVx * safeDt;
      this.shakeY += this.shakeVy * safeDt;

      // Clamp resting epsilon
      if (
        Math.abs(this.shakeX) < 0.05 &&
        Math.abs(this.shakeY) < 0.05 &&
        Math.abs(this.shakeVx) < 0.5 &&
        Math.abs(this.shakeVy) < 0.5
      ) {
        this.shakeX = 0;
        this.shakeY = 0;
        this.shakeVx = 0;
        this.shakeVy = 0;
      }
    }

    // Smooth decays
    this.directionPulse = Math.max(0, this.directionPulse - safeDt * 3.2);
    this.ringKick = Math.max(0, this.ringKick - safeDt * 5.2);
    const bloomTarget = overdriveActive ? 1 : 0;
    this.overdriveBloom += (bloomTarget - this.overdriveBloom) * Math.min(1, safeDt * 5);

    if (this.flash.alpha > 0) {
      this.flash.alpha = Math.max(0, this.flash.alpha - this.flash.decay * safeDt);
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += safeDt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      const damp = Math.exp(-p.drag * safeDt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.alpha = 1 - p.life / p.maxLife;
    }

    // Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life += safeDt;
      if (s.life >= s.maxLife) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const t = s.life / s.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      s.radius = s.radius + (s.maxRadius - s.radius) * Math.min(1, safeDt * 8 + eased * 0.14);
    }

    // Floating popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const f = this.popups[i];
      f.life += safeDt;
      if (f.life >= f.maxLife) {
        this.popups.splice(i, 1);
        continue;
      }
      f.y += f.vy * safeDt;
      f.vy *= Math.exp(-3.4 * safeDt);
    }
  }

  public renderFlash(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.flash.alpha <= 0.002) return;
    ctx.save();
    ctx.globalAlpha = this.flash.alpha;
    ctx.fillStyle = this.flash.color;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  public renderShockwaves(ctx: CanvasRenderingContext2D): void {
    if (this.shockwaves.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.shockwaves) {
      const t = s.life / s.maxLife;
      const alpha = (1 - t) * (1 - t) * 0.85;
      if (alpha <= 0.01) continue;
      ctx.beginPath();
      ctx.arc(s.x, s.y, Math.max(0.5, s.radius), 0, Math.PI * 2);
      ctx.strokeStyle = s.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = Math.max(0.5, s.lineWidth * (1 - t * 0.65));
      ctx.stroke();
    }
    ctx.restore();
  }

  public renderParticles(ctx: CanvasRenderingContext2D): void {
    if (this.particles.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.alpha * p.alpha);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;

      if (p.spark) {
        const speed = Math.hypot(p.vx, p.vy);
        if (speed > 18) {
          const tail = Math.min(10, speed * 0.032);
          const nx = p.vx / speed;
          const ny = p.vy / speed;
          ctx.beginPath();
          ctx.lineWidth = p.size * 0.72;
          ctx.lineCap = 'round';
          ctx.moveTo(p.x - nx * tail, p.y - ny * tail);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          continue;
        }
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.6, p.size * (0.4 + p.alpha * 0.6)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  public renderPopups(ctx: CanvasRenderingContext2D): void {
    if (this.popups.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const f of this.popups) {
      const t = f.life / f.maxLife;
      const alpha = t < 0.16 ? t / 0.16 : 1 - Math.pow((t - 0.16) / 0.84, 1.8);
      if (alpha <= 0.01) continue;

      const scale = t < 0.12 ? 0.86 + (t / 0.12) * 0.2 : 1.06 - t * 0.08;
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(scale, scale);
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `700 ${f.size}px "Inter", "SF Pro Display", system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = f.color;
      ctx.shadowColor = f.color;
      ctx.shadowBlur = 12;
      ctx.fillText(f.text, 0, 0);

      if (f.subtext) {
        ctx.shadowBlur = 0;
        ctx.globalAlpha = Math.max(0, alpha * 0.85);
        ctx.font = `600 ${Math.max(10, Math.round(f.size * 0.72))}px "Inter", "SF Pro Display", system-ui, -apple-system, sans-serif`;
        ctx.fillText(f.subtext, 0, f.size * 0.92);
      }
      ctx.restore();
    }
    ctx.restore();
  }
}

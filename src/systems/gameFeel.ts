import { WUXING_PALETTE } from "../engine/constants.js";
import type { IRenderer } from "../engine/renderer/IRenderer.js";
import type { ElementType, Vec2 } from "../engine/types/schemas.js";

export type FloatingTextKind =
  | "normal"
  | "crit"
  | "counter"
  | "shield_break"
  | "reaction"
  | "heal"
  | "armor_heal";

export interface FloatingTextItem {
  active: boolean;
  kind: FloatingTextKind;
  text: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  outlineColor: string;
  baseScale: number;
  popScale: number;
  elapsedMs: number;
  durationMs: number;
  scale: number;
  alpha: number;
}

export interface FloatingTextSpawnParams {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly kind: FloatingTextKind;
  readonly color?: string;
  readonly outlineColor?: string;
  readonly durationMs?: number;
  readonly rng?: () => number;
}

const DEFAULT_FLOATING_TEXT_STYLE: Readonly<
  Record<
    FloatingTextKind,
    {
      color: string;
      outlineColor: string;
      baseScale: number;
      popScale: number;
      durationMs: number;
      initialVy: number;
    }
  >
> = {
  normal: {
    color: "#F8FAFC",
    outlineColor: "#0F172A",
    baseScale: 1.0,
    popScale: 1.12,
    durationMs: 680,
    initialVy: -28,
  },
  crit: {
    color: "#F5D042",
    outlineColor: "#451A03",
    baseScale: 1.35,
    popScale: 1.62,
    durationMs: 840,
    initialVy: -36,
  },
  counter: {
    color: "#38BDF8",
    outlineColor: "#0F172A",
    baseScale: 1.16,
    popScale: 1.4,
    durationMs: 780,
    initialVy: -32,
  },
  shield_break: {
    color: "#FFFFFF",
    outlineColor: "#F5D042",
    baseScale: 1.4,
    popScale: 1.72,
    durationMs: 900,
    initialVy: -38,
  },
  reaction: {
    color: "#FB7128",
    outlineColor: "#0F172A",
    baseScale: 1.3,
    popScale: 1.58,
    durationMs: 920,
    initialVy: -34,
  },
  heal: {
    color: "#34D399",
    outlineColor: "#064E3B",
    baseScale: 1.1,
    popScale: 1.28,
    durationMs: 780,
    initialVy: -26,
  },
  armor_heal: {
    color: "#38BDF8",
    outlineColor: "#0C4A6E",
    baseScale: 1.1,
    popScale: 1.28,
    durationMs: 780,
    initialVy: -26,
  },
};

/**
 * Fixed-capacity pre-allocated Zero-GC object pool for pixel floating combat text.
 * Never allocates new item objects during gameplay; recycles the oldest active slot when full.
 */
export class FloatingTextPool {
  private readonly pool: FloatingTextItem[];

  constructor(capacity = 80) {
    const safeCapacity = Math.max(1, Math.floor(capacity));
    this.pool = new Array<FloatingTextItem>(safeCapacity);
    for (let i = 0; i < safeCapacity; i++) {
      this.pool[i] = {
        active: false,
        kind: "normal",
        text: "",
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        color: "#F8FAFC",
        outlineColor: "#0F172A",
        baseScale: 1,
        popScale: 1,
        elapsedMs: 0,
        durationMs: 700,
        scale: 1,
        alpha: 1,
      };
    }
  }

  public get capacity(): number {
    return this.pool.length;
  }

  public get activeCount(): number {
    let count = 0;
    for (let i = 0; i < this.pool.length; i++) {
      if (this.pool[i]!.active) {
        count += 1;
      }
    }
    return count;
  }

  public get allSlots(): readonly FloatingTextItem[] {
    return this.pool;
  }

  public getActiveItems(): FloatingTextItem[] {
    const out: FloatingTextItem[] = [];
    for (let i = 0; i < this.pool.length; i++) {
      const item = this.pool[i]!;
      if (item.active) {
        out.push(item);
      }
    }
    return out;
  }

  public spawn(params: FloatingTextSpawnParams): FloatingTextItem {
    let slot: FloatingTextItem | null = null;
    let oldestIdx = 0;
    let oldestProgress = -1;

    for (let i = 0; i < this.pool.length; i++) {
      const candidate = this.pool[i]!;
      if (!candidate.active) {
        slot = candidate;
        break;
      }
      const progress = candidate.elapsedMs / Math.max(1, candidate.durationMs);
      if (progress > oldestProgress) {
        oldestProgress = progress;
        oldestIdx = i;
      }
    }

    if (!slot) {
      slot = this.pool[oldestIdx]!;
    }

    const style = DEFAULT_FLOATING_TEXT_STYLE[params.kind];
    const rng = params.rng ?? Math.random;
    const jitterX = (rng() - 0.5) * 14;
    const jitterY = (rng() - 0.5) * 4;

    slot.active = true;
    slot.kind = params.kind;
    slot.text = params.text;
    slot.x = params.x + jitterX;
    slot.y = params.y + jitterY;
    slot.vx = (rng() - 0.5) * 18;
    slot.vy = style.initialVy;
    slot.color = params.color ?? style.color;
    slot.outlineColor = params.outlineColor ?? style.outlineColor;
    slot.baseScale = style.baseScale;
    slot.popScale = style.popScale;
    slot.elapsedMs = 0;
    slot.durationMs = Math.max(120, params.durationMs ?? style.durationMs);
    slot.scale = style.popScale;
    slot.alpha = 1;

    return slot;
  }

  public step(dtSec: number): void {
    const dtMs = dtSec * 1000;
    const drag = Math.exp(-3.2 * dtSec);

    for (let i = 0; i < this.pool.length; i++) {
      const item = this.pool[i]!;
      if (!item.active) continue;

      item.elapsedMs += dtMs;
      if (item.elapsedMs >= item.durationMs) {
        item.active = false;
        item.alpha = 0;
        continue;
      }

      item.x += item.vx * dtSec;
      item.y += item.vy * dtSec;
      item.vx *= drag;
      item.vy *= drag;

      const t = item.elapsedMs / item.durationMs;
      if (t < 0.18) {
        const popT = t / 0.18;
        item.scale = item.popScale + (item.baseScale - item.popScale) * popT;
      } else {
        item.scale = item.baseScale;
      }

      if (t > 0.65) {
        item.alpha = Math.max(0, 1 - (t - 0.65) / 0.35);
      } else {
        item.alpha = 1;
      }
    }
  }

  public render(renderer: IRenderer): void {
    if (!renderer.drawWorldText) {
      return;
    }
    for (let i = 0; i < this.pool.length; i++) {
      const item = this.pool[i]!;
      if (!item.active || item.alpha <= 0.01) continue;
      renderer.drawWorldText({
        x: item.x,
        y: item.y,
        text: item.text,
        color: item.color,
        outlineColor: item.outlineColor,
        font:
          item.kind === "crit" || item.kind === "shield_break" || item.kind === "reaction"
            ? "bold 11px ui-monospace, Menlo, Consolas, monospace"
            : "bold 9px ui-monospace, Menlo, Consolas, monospace",
        scale: item.scale,
        align: "center",
        alpha: item.alpha,
      });
    }
  }

  public clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      const item = this.pool[i]!;
      item.active = false;
      item.elapsedMs = 0;
      item.alpha = 0;
    }
  }
}

export interface MuzzleFlashVfx {
  x: number;
  y: number;
  radiusPx: number;
  color: string;
  remainingMs: number;
  totalMs: number;
  spriteId?: string;
  rotationRad?: number;
}

export interface SpriteVfxInstance {
  spriteId: string;
  animation: string;
  x: number;
  y: number;
  rotationRad: number;
  elapsedMs: number;
  durationMs: number;
  frameCount: number;
  fallbackColor: string;
  fallbackRadiusPx: number;
}

export interface ShellCasingVfx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  color: string;
  settled: boolean;
}

export interface ParticleVfx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  sizePx: number;
  color: string;
  remainingMs: number;
  totalMs: number;
}

export interface ShockwaveRingVfx {
  x: number;
  y: number;
  maxRadiusPx: number;
  color: string;
  elapsedMs: number;
  durationMs: number;
}

/**
 * Game Feel & VFX manager implementing docs/architecture.md §6:
 * - Hitstop (30ms micro-freeze on kills / heavy hits / shield break / Boss kill)
 * - Directional recoil screen shake (along opposite firing vector)
 * - Muzzle flash (real PNG sprite VFX with geometric fallback)
 * - 5 WuXing reaction PNG sprite VFX playback
 * - Parabolic spirit-spark / shell casings with bounded floor persistence
 * - Wall/table/hit debris particles
 * - Blank / reaction / explosion shockwave rings
 */
export class GameFeelSystem {
  private hitstopMs = 0;
  private shakeDirX = 0;
  private shakeDirY = 0;
  private shakeIntensityPx = 0;
  private shakeRemainingMs = 0;
  private shakeDurationMs = 1;

  public readonly muzzleFlashes: MuzzleFlashVfx[] = [];
  public readonly spriteEffects: SpriteVfxInstance[] = [];
  public readonly shellCasings: ShellCasingVfx[] = [];
  public readonly particles: ParticleVfx[] = [];
  public readonly shockwaves: ShockwaveRingVfx[] = [];
  public readonly floatingTexts = new FloatingTextPool(80);

  private readonly maxShellCasings = 80;

  public get hitstopRemainingMs(): number {
    return this.hitstopMs;
  }

  public get isInHitstop(): boolean {
    return this.hitstopMs > 0;
  }

  public triggerHitstop(durationMs: number): void {
    if (durationMs > this.hitstopMs) {
      this.hitstopMs = durationMs;
    }
  }

  /**
   * Consumes hitstop time. Returns true if simulation logic should stay frozen this tick.
   */
  public consumeHitstop(dtMs: number): boolean {
    if (this.hitstopMs <= 0) {
      return false;
    }
    this.hitstopMs = Math.max(0, this.hitstopMs - dtMs);
    return true;
  }

  public triggerDirectionalShake(
    recoilDirX: number,
    recoilDirY: number,
    intensityPx: number,
    durationMs: number,
  ): void {
    if (intensityPx <= 0 || durationMs <= 0) {
      return;
    }
    const len = Math.hypot(recoilDirX, recoilDirY) || 1;
    if (intensityPx >= this.shakeIntensityPx || this.shakeRemainingMs <= 0) {
      this.shakeDirX = recoilDirX / len;
      this.shakeDirY = recoilDirY / len;
      this.shakeIntensityPx = intensityPx;
      this.shakeDurationMs = durationMs;
      this.shakeRemainingMs = durationMs;
    }
  }

  public getCameraShakeOffset(): Vec2 {
    if (this.shakeRemainingMs <= 0 || this.shakeIntensityPx <= 0) {
      return { x: 0, y: 0 };
    }
    const ratio = this.shakeRemainingMs / Math.max(1, this.shakeDurationMs);
    const kick = ratio * this.shakeIntensityPx;
    return {
      x: this.shakeDirX * kick,
      y: this.shakeDirY * kick,
    };
  }

  public spawnMuzzleFlash(
    x: number,
    y: number,
    durationMs = 28,
    color = "#FFF8C4",
    radiusPx = 6,
    spriteId?: string,
    rotationRad = 0,
  ): void {
    const safeDuration = Math.max(16, durationMs);
    this.muzzleFlashes.push({
      x,
      y,
      radiusPx,
      color,
      remainingMs: safeDuration,
      totalMs: safeDuration,
      spriteId,
      rotationRad,
    });
  }

  public spawnSpriteEffect(params: {
    spriteId: string;
    animation?: string;
    x: number;
    y: number;
    rotationRad?: number;
    durationMs?: number;
    frameCount?: number;
    fallbackColor?: string;
    fallbackRadiusPx?: number;
  }): void {
    this.spriteEffects.push({
      spriteId: params.spriteId,
      animation: params.animation ?? "vfx_play",
      x: params.x,
      y: params.y,
      rotationRad: params.rotationRad ?? 0,
      elapsedMs: 0,
      durationMs: Math.max(60, params.durationMs ?? 300),
      frameCount: Math.max(1, params.frameCount ?? 4),
      fallbackColor: params.fallbackColor ?? "#7DD3FC",
      fallbackRadiusPx: params.fallbackRadiusPx ?? 24,
    });
  }

  public spawnShellCasing(
    x: number,
    y: number,
    aimAngleRad: number,
    color = "#EAB308",
    rng: () => number = Math.random,
  ): void {
    const ejectAngle = aimAngleRad - Math.PI / 2 + (rng() - 0.5) * 0.7;
    const speed = 35 + rng() * 25;
    this.shellCasings.push({
      x,
      y,
      vx: Math.cos(ejectAngle) * speed,
      vy: Math.sin(ejectAngle) * speed,
      z: 6,
      vz: 45 + rng() * 20,
      color,
      settled: false,
    });
    if (this.shellCasings.length > this.maxShellCasings) {
      this.shellCasings.shift();
    }
  }

  public spawnDebris(
    x: number,
    y: number,
    normalX: number,
    normalY: number,
    color: string,
    count = 5,
    rng: () => number = Math.random,
  ): void {
    const baseAngle = Math.atan2(normalY, normalX);
    for (let i = 0; i < count; i++) {
      const angle = baseAngle + (rng() - 0.5) * 1.4;
      const speed = 45 + rng() * 85;
      const lifetime = 150 + rng() * 100;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        sizePx: rng() > 0.5 ? 2 : 3,
        color,
        remainingMs: lifetime,
        totalMs: lifetime,
      });
    }
  }

  public spawnShockwave(
    x: number,
    y: number,
    maxRadiusPx = 220,
    color = "#38BDF8",
    durationMs = 260,
  ): void {
    this.shockwaves.push({
      x,
      y,
      maxRadiusPx,
      color,
      elapsedMs: 0,
      durationMs,
    });
  }

  public spawnFloatingText(params: FloatingTextSpawnParams): FloatingTextItem {
    return this.floatingTexts.spawn(params);
  }

  public spawnDamageNumber(params: {
    x: number;
    y: number;
    damage: number;
    isCrit?: boolean;
    isCounter?: boolean;
    attackElement?: ElementType;
    rng?: () => number;
  }): FloatingTextItem {
    const rounded = Math.max(1, Math.round(params.damage));
    if (params.isCounter) {
      const elemColor =
        params.attackElement && params.attackElement !== "none"
          ? WUXING_PALETTE[params.attackElement].mark
          : "#38BDF8";
      return this.floatingTexts.spawn({
        x: params.x,
        y: params.y,
        text: params.isCrit ? `${rounded}! 克` : `${rounded} 克`,
        kind: "counter",
        color: elemColor,
        rng: params.rng,
      });
    }
    if (params.isCrit) {
      return this.floatingTexts.spawn({
        x: params.x,
        y: params.y,
        text: `${rounded}!`,
        kind: "crit",
        rng: params.rng,
      });
    }
    return this.floatingTexts.spawn({
      x: params.x,
      y: params.y,
      text: `${rounded}`,
      kind: "normal",
      rng: params.rng,
    });
  }

  public spawnHealNumber(
    x: number,
    y: number,
    amount: number,
    isArmor = false,
    rng?: () => number,
  ): FloatingTextItem {
    const rounded = Math.max(1, Math.round(amount));
    return this.floatingTexts.spawn({
      x,
      y,
      text: `+${rounded}`,
      kind: isArmor ? "armor_heal" : "heal",
      rng,
    });
  }

  public step(dtSec: number): void {
    const dtMs = dtSec * 1000;

    if (this.shakeRemainingMs > 0) {
      this.shakeRemainingMs = Math.max(0, this.shakeRemainingMs - dtMs);
      if (this.shakeRemainingMs <= 0) {
        this.shakeIntensityPx = 0;
      }
    }

    for (let i = this.muzzleFlashes.length - 1; i >= 0; i--) {
      const f = this.muzzleFlashes[i]!;
      f.remainingMs -= dtMs;
      if (f.remainingMs <= 0) {
        this.muzzleFlashes.splice(i, 1);
      }
    }

    for (let i = this.spriteEffects.length - 1; i >= 0; i--) {
      const fx = this.spriteEffects[i]!;
      fx.elapsedMs += dtMs;
      if (fx.elapsedMs >= fx.durationMs) {
        this.spriteEffects.splice(i, 1);
      }
    }

    for (const c of this.shellCasings) {
      if (c.settled) continue;
      c.x += c.vx * dtSec;
      c.y += c.vy * dtSec;
      c.vz -= 240 * dtSec;
      c.z += c.vz * dtSec;
      if (c.z <= 0) {
        c.z = 0;
        if (Math.abs(c.vz) < 18) {
          c.settled = true;
          c.vx = 0;
          c.vy = 0;
          c.vz = 0;
        } else {
          c.vz = -c.vz * 0.4;
          c.vx *= 0.55;
          c.vy *= 0.55;
        }
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.remainingMs -= dtMs;
      if (p.remainingMs <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i]!;
      s.elapsedMs += dtMs;
      if (s.elapsedMs >= s.durationMs) {
        this.shockwaves.splice(i, 1);
      }
    }

    this.floatingTexts.step(dtSec);
  }

  public renderFloorLayer(renderer: IRenderer): void {
    for (const c of this.shellCasings) {
      renderer.drawRect({
        x: c.x - 1,
        y: c.y - c.z,
        width: 2,
        height: 1,
        fillColor: c.color,
        alpha: c.settled ? 0.45 : 0.95,
      });
    }
  }

  public renderOverlayLayer(renderer: IRenderer): void {
    for (const f of this.muzzleFlashes) {
      if (f.spriteId) {
        const progress = Math.min(0.99, Math.max(0, 1 - f.remainingMs / Math.max(1, f.totalMs)));
        const frameIndex = Math.floor(progress * 2);
        renderer.drawSprite({
          spriteId: f.spriteId,
          animation: "vfx_play",
          frameIndex,
          x: f.x,
          y: f.y,
          rotationRad: f.rotationRad ?? 0,
          alpha: 0.95,
          fallbackOverride: {
            shape: "circle",
            fillColor: f.color,
            outlineColor: "#F5B82E",
            widthPx: f.radiusPx * 2,
            heightPx: f.radiusPx * 2,
          },
        });
      } else {
        renderer.drawCircle({
          x: f.x,
          y: f.y,
          radius: f.radiusPx,
          fillColor: f.color,
          strokeColor: "#F5B82E",
          lineWidth: 1,
          alpha: 0.95,
        });
      }
    }

    for (const fx of this.spriteEffects) {
      const t = Math.min(0.99, Math.max(0, fx.elapsedMs / Math.max(1, fx.durationMs)));
      const frameIndex = Math.floor(t * fx.frameCount);
      renderer.drawSprite({
        spriteId: fx.spriteId,
        animation: fx.animation,
        frameIndex,
        x: fx.x,
        y: fx.y,
        rotationRad: fx.rotationRad,
        alpha: Math.max(0.25, 1 - t * 0.45),
        fallbackOverride: {
          shape: "circle",
          fillColor: fx.fallbackColor,
          outlineColor: fx.fallbackColor,
          widthPx: fx.fallbackRadiusPx * 2,
          heightPx: fx.fallbackRadiusPx * 2,
        },
      });
    }

    for (const p of this.particles) {
      const alpha = Math.max(0.15, p.remainingMs / Math.max(1, p.totalMs));
      renderer.drawRect({
        x: p.x - p.sizePx / 2,
        y: p.y - p.sizePx / 2,
        width: p.sizePx,
        height: p.sizePx,
        fillColor: p.color,
        alpha,
      });
    }

    for (const s of this.shockwaves) {
      const t = Math.min(1, s.elapsedMs / Math.max(1, s.durationMs));
      const radius = 12 + t * s.maxRadiusPx;
      renderer.drawRing({
        x: s.x,
        y: s.y,
        radius,
        strokeColor: s.color,
        lineWidth: Math.max(1, Math.round(4 * (1 - t))),
        alpha: Math.max(0.1, 1 - t),
      });
    }

    this.floatingTexts.render(renderer);
  }

  public clear(): void {
    this.hitstopMs = 0;
    this.shakeRemainingMs = 0;
    this.shakeIntensityPx = 0;
    this.muzzleFlashes.length = 0;
    this.spriteEffects.length = 0;
    this.shellCasings.length = 0;
    this.particles.length = 0;
    this.shockwaves.length = 0;
    this.floatingTexts.clear();
  }
}

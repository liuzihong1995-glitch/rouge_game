import type {
  ApplyElementStatusConfig,
  ProjectileConfig,
  ProjectileFaction,
  WuXingElement,
} from "../engine/types/schemas.js";

export interface ProjectileEntity {
  readonly poolIndex: number;
  active: boolean;
  uid: number;
  config: ProjectileConfig;
  faction: ProjectileFaction;
  ownerId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radiusPx: number;
  damage: number;
  remainingLifeMs: number;
  remainingPierce: number;
  remainingBounces: number;
  homingStrengthDegPerSec: number;
  hitEntityIds: Set<string>;
  /** Secondary WuXing element infused via Spirit Forge (self-triggers dual-element reactions). */
  infusedElement: WuXingElement | null;
  secondaryElementMark: ApplyElementStatusConfig | null;
  /** Per-weapon forge combat modifiers stamped on spawn so weapon switches mid-flight preserve stats. */
  forgeCounterMultiplierBonus: number;
  forgeReactionDamageBonus: number;
  forgeShieldBreakBonus: number;
  forgeCritAmmoRefundChance: number;
}

export interface ProjectileSpawnParams {
  config: ProjectileConfig;
  ownerId: string;
  x: number;
  y: number;
  angleRad: number;
  speedOverride?: number;
  damageOverride?: number;
  infusedElement?: WuXingElement | null;
  secondaryElementMark?: ApplyElementStatusConfig | null;
  forgeCounterMultiplierBonus?: number;
  forgeReactionDamageBonus?: number;
  forgeShieldBreakBonus?: number;
  forgeCritAmmoRefundChance?: number;
}

const PLACEHOLDER_CONFIG: ProjectileConfig = {
  schemaVersion: "1.1.0",
  id: "proj_placeholder",
  faction: "neutral",
  element: "none",
  speedPxPerSec: 1,
  radiusPx: 2,
  damage: 0,
  lifetimeMs: 50,
  pierceCount: 0,
  bounceCount: 0,
  coreColor: "#FFFFFF",
  outlineColor: "#000000",
};

/**
 * Fixed-capacity pre-allocated projectile object pool.
 * Prevents per-shot GC spikes and guarantees zero-leak slot recycling.
 */
export class ProjectilePool {
  private readonly slots: ProjectileEntity[];
  private readonly freeIndices: number[];
  private activeCounter = 0;
  private nextUid = 1;
  private acquiredTotal = 0;
  private releasedTotal = 0;

  constructor(capacity = 512) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new Error(`ProjectilePool capacity must be a positive integer, got ${capacity}`);
    }

    this.slots = new Array<ProjectileEntity>(capacity);
    this.freeIndices = new Array<number>(capacity);

    for (let i = 0; i < capacity; i++) {
      this.slots[i] = {
        poolIndex: i,
        active: false,
        uid: 0,
        config: PLACEHOLDER_CONFIG,
        faction: "neutral",
        ownerId: "",
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radiusPx: 2,
        damage: 0,
        remainingLifeMs: 0,
        remainingPierce: 0,
        remainingBounces: 0,
        homingStrengthDegPerSec: 0,
        hitEntityIds: new Set<string>(),
        infusedElement: null,
        secondaryElementMark: null,
        forgeCounterMultiplierBonus: 0,
        forgeReactionDamageBonus: 0,
        forgeShieldBreakBonus: 0,
        forgeCritAmmoRefundChance: 0,
      };
      // Push in reverse so index 0 is popped first
      this.freeIndices[i] = capacity - 1 - i;
    }
  }

  public get capacity(): number {
    return this.slots.length;
  }

  public get activeCount(): number {
    return this.activeCounter;
  }

  public get freeCount(): number {
    return this.freeIndices.length;
  }

  public get totalAcquired(): number {
    return this.acquiredTotal;
  }

  public get totalReleased(): number {
    return this.releasedTotal;
  }

  /**
   * Acquires a pooled projectile slot. Returns `null` safely if capacity is exhausted.
   */
  public acquire(params: ProjectileSpawnParams): ProjectileEntity | null {
    const idx = this.freeIndices.pop();
    if (idx === undefined) {
      return null;
    }

    const p = this.slots[idx]!;
    const speed = params.speedOverride ?? params.config.speedPxPerSec;

    p.active = true;
    p.uid = this.nextUid++;
    p.config = params.config;
    p.faction = params.config.faction;
    p.ownerId = params.ownerId;
    p.x = params.x;
    p.y = params.y;
    p.vx = Math.cos(params.angleRad) * speed;
    p.vy = Math.sin(params.angleRad) * speed;
    p.radiusPx = params.config.radiusPx;
    p.damage = params.damageOverride ?? params.config.damage;
    p.remainingLifeMs = params.config.lifetimeMs;
    p.remainingPierce = params.config.pierceCount;
    p.remainingBounces = params.config.bounceCount;
    p.homingStrengthDegPerSec = params.config.homingStrengthDegPerSec ?? 0;
    p.hitEntityIds.clear();
    p.infusedElement = params.infusedElement ?? null;
    p.secondaryElementMark = params.secondaryElementMark ?? null;
    p.forgeCounterMultiplierBonus = params.forgeCounterMultiplierBonus ?? 0;
    p.forgeReactionDamageBonus = params.forgeReactionDamageBonus ?? 0;
    p.forgeShieldBreakBonus = params.forgeShieldBreakBonus ?? 0;
    p.forgeCritAmmoRefundChance = params.forgeCritAmmoRefundChance ?? 0;

    this.activeCounter += 1;
    this.acquiredTotal += 1;
    return p;
  }

  /**
   * Releases a projectile back into the pool. Safe against double-release.
   */
  public release(projectile: ProjectileEntity): boolean {
    if (!projectile.active) {
      return false;
    }
    const slot = this.slots[projectile.poolIndex];
    if (slot !== projectile) {
      return false;
    }

    projectile.active = false;
    projectile.uid = 0;
    projectile.ownerId = "";
    projectile.vx = 0;
    projectile.vy = 0;
    projectile.remainingLifeMs = 0;
    projectile.homingStrengthDegPerSec = 0;
    projectile.hitEntityIds.clear();
    projectile.infusedElement = null;
    projectile.secondaryElementMark = null;
    projectile.forgeCounterMultiplierBonus = 0;
    projectile.forgeReactionDamageBonus = 0;
    projectile.forgeShieldBreakBonus = 0;
    projectile.forgeCritAmmoRefundChance = 0;

    this.activeCounter -= 1;
    this.releasedTotal += 1;
    this.freeIndices.push(projectile.poolIndex);
    return true;
  }

  public forEachActive(callback: (projectile: ProjectileEntity) => void): void {
    for (let i = 0; i < this.slots.length; i++) {
      const p = this.slots[i]!;
      if (p.active) {
        callback(p);
      }
    }
  }

  public getActiveList(): ProjectileEntity[] {
    const list: ProjectileEntity[] = [];
    for (let i = 0; i < this.slots.length; i++) {
      const p = this.slots[i]!;
      if (p.active) {
        list.push(p);
      }
    }
    return list;
  }

  /**
   * Releases all active projectiles matching `faction` (and optional `predicate`).
   * Returns the number of projectiles cleared.
   */
  public clearByFaction(
    faction: ProjectileFaction,
    predicate?: (projectile: ProjectileEntity) => boolean,
  ): number {
    let cleared = 0;
    for (let i = 0; i < this.slots.length; i++) {
      const p = this.slots[i]!;
      if (p.active && p.faction === faction && (!predicate || predicate(p))) {
        if (this.release(p)) {
          cleared += 1;
        }
      }
    }
    return cleared;
  }

  public clearAll(): number {
    let cleared = 0;
    for (let i = 0; i < this.slots.length; i++) {
      const p = this.slots[i]!;
      if (p.active && this.release(p)) {
        cleared += 1;
      }
    }
    return cleared;
  }
}

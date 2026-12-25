import type { ElementType, ItemConfig } from "../engine/types/schemas.js";
import type { ActiveItemSnapshot } from "../ui/contract.js";
import type { ProjectilePool } from "./projectilePool.js";

export interface ActiveItemActivationResult {
  activated: boolean;
  effectType: string | null;
  clearedEnemyProjectiles: number;
  clearRadiusPx: number;
  buffDurationMs: number;
  damageBonusRatio: number;
  bannerText: string | null;
}

/**
 * Manages the equipped active cultivation artifact (e.g. `item_sword_ward` 护身剑罡):
 * - Supports damage-based, time-based, room-based, and single-use charging
 * - Executes Sword Ward close-range bullet clear + temporary damage buff
 * - Produces read-only ActiveItemSnapshot matching `src/ui/contract.ts`
 */
export class ActiveItemSystem {
  private item: ItemConfig | null = null;
  private charge = 0;
  private cooldownValue = 1;
  private buffRemainingMs = 0;
  private buffDurationMs = 0;
  private buffDamageBonusRatio = 0;
  private buffElement: ElementType = "none";

  constructor(initialItem: ItemConfig | null = null) {
    if (initialItem) {
      this.equip(initialItem, true);
    }
  }

  public get equippedItem(): ItemConfig | null {
    return this.item;
  }

  public get isReady(): boolean {
    if (!this.item || !this.item.activeConfig) {
      return false;
    }
    return this.charge >= this.cooldownValue;
  }

  public get cooldownProgress01(): number {
    if (!this.item || !this.item.activeConfig) {
      return 0;
    }
    if (this.cooldownValue <= 0) {
      return 1;
    }
    return Math.min(1, Math.max(0, this.charge / this.cooldownValue));
  }

  public get isBuffActive(): boolean {
    return this.buffRemainingMs > 0;
  }

  public get activeBuffRemainingMs(): number {
    return this.buffRemainingMs;
  }

  public get activeBuffDurationMs(): number {
    return this.buffDurationMs;
  }

  public equip(item: ItemConfig | null, startReady = true): void {
    this.item = item;
    this.cooldownValue = Math.max(1, item?.activeConfig?.cooldownValue ?? 1);
    this.charge = startReady && item ? this.cooldownValue : 0;
    this.buffRemainingMs = 0;
    this.buffDurationMs = 0;
    this.buffDamageBonusRatio = 0;
    this.buffElement = item?.element ?? "none";
  }

  public addDamageCharge(damageDealt: number): void {
    if (!this.item?.activeConfig || damageDealt <= 0) {
      return;
    }
    if (this.item.activeConfig.cooldownType === "damage") {
      this.charge = Math.min(this.cooldownValue, this.charge + damageDealt);
    }
  }

  public onRoomCleared(): void {
    if (!this.item?.activeConfig) {
      return;
    }
    if (this.item.activeConfig.cooldownType === "rooms") {
      this.charge = Math.min(this.cooldownValue, this.charge + 1);
    }
  }

  public step(dtMs: number): void {
    if (this.buffRemainingMs > 0) {
      this.buffRemainingMs = Math.max(0, this.buffRemainingMs - dtMs);
      if (this.buffRemainingMs <= 0) {
        this.buffDamageBonusRatio = 0;
      }
    }

    if (this.item?.activeConfig?.cooldownType === "time" && this.charge < this.cooldownValue) {
      this.charge = Math.min(this.cooldownValue, this.charge + dtMs / 1000);
    }
  }

  public getDamageMultiplierBonus(attackElement: ElementType): number {
    if (this.buffRemainingMs <= 0 || this.buffDamageBonusRatio <= 0) {
      return 0;
    }
    if (this.buffElement === "none" || attackElement === this.buffElement) {
      return this.buffDamageBonusRatio;
    }
    // Sword Ward gives full bonus to metal sword qi, half bonus to other elemental artifacts
    return this.buffDamageBonusRatio * 0.5;
  }

  public tryActivate(params: {
    playerX: number;
    playerY: number;
    projectilePool: ProjectilePool;
  }): ActiveItemActivationResult {
    const empty: ActiveItemActivationResult = {
      activated: false,
      effectType: null,
      clearedEnemyProjectiles: 0,
      clearRadiusPx: 0,
      buffDurationMs: 0,
      damageBonusRatio: 0,
      bannerText: null,
    };

    if (!this.item || !this.item.activeConfig || !this.isReady) {
      return empty;
    }

    const cfg = this.item.activeConfig;
    const effectParams = cfg.params ?? {};
    this.charge = 0;

    if (cfg.effectType === "sword_ward") {
      const clearRadiusPx =
        typeof effectParams.clearRadiusPx === "number" ? effectParams.clearRadiusPx : 72;
      const buffDurationMs =
        typeof effectParams.buffDurationMs === "number" ? effectParams.buffDurationMs : 4000;
      const damageBonusRatio =
        typeof effectParams.damageBonusRatio === "number" ? effectParams.damageBonusRatio : 0.25;

      const clearedEnemyProjectiles = params.projectilePool.clearByFaction("enemy", (proj) => {
        return Math.hypot(proj.x - params.playerX, proj.y - params.playerY) <= clearRadiusPx;
      });

      this.buffRemainingMs = buffDurationMs;
      this.buffDurationMs = buffDurationMs;
      this.buffDamageBonusRatio = damageBonusRatio;
      this.buffElement = this.item.element;

      return {
        activated: true,
        effectType: cfg.effectType,
        clearedEnemyProjectiles,
        clearRadiusPx,
        buffDurationMs,
        damageBonusRatio,
        bannerText: `${this.item.name}展开！剑气增幅 +${Math.round(damageBonusRatio * 100)}%`,
      };
    }

    if (cfg.effectType === "trigger_blank") {
      const clearedEnemyProjectiles = params.projectilePool.clearByFaction("enemy");
      return {
        activated: true,
        effectType: cfg.effectType,
        clearedEnemyProjectiles,
        clearRadiusPx: 320,
        buffDurationMs: 0,
        damageBonusRatio: 0,
        bannerText: `${this.item.name}催动！`,
      };
    }

    return {
      activated: true,
      effectType: cfg.effectType,
      clearedEnemyProjectiles: 0,
      clearRadiusPx: 0,
      buffDurationMs: 0,
      damageBonusRatio: 0,
      bannerText: `${this.item.name}已激活`,
    };
  }

  public toSnapshot(): ActiveItemSnapshot | null {
    if (!this.item || !this.item.activeConfig) {
      return null;
    }
    return {
      id: this.item.id,
      name: this.item.name,
      spriteId: this.item.spriteId,
      cooldownProgress01: this.cooldownProgress01,
      ready: this.isReady,
    };
  }
}

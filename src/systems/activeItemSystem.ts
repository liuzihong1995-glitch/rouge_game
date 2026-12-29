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
  slowField?: {
    radiusPx: number;
    durationMs: number;
    enemySlowMultiplier: number;
    bulletSlowMultiplier: number;
  };
  lockpick?: {
    successChance: number;
    rangePx: number;
  };
  fireCrowBurst?: {
    radiusPx: number;
    damage: number;
    applyElement: ElementType;
    buffDurationMs: number;
    damageBonusRatio: number;
  };
}

interface ActiveItemSlotRuntime {
  item: ItemConfig;
  charge: number;
  baseCooldownValue: number;
}

/**
 * Manages equipped active cultivation artifacts (supports multi-slot capacity for
 * `char_wood_water_wanderer` / `activeItemSlots`, synergy cooldown reduction, Sword Ward,
 * Xuanji Lockpick Talisman, and Xumi Time-Slow Field).
 */
export class ActiveItemSystem {
  private readonly slots: ActiveItemSlotRuntime[] = [];
  private activeIndex = 0;
  private maxSlots: number;
  private cooldownReductionRatio = 0;

  private buffRemainingMs = 0;
  private buffDurationMs = 0;
  private buffDamageBonusRatio = 0;
  private buffElement: ElementType = "none";

  constructor(initialItem: ItemConfig | null = null, maxSlots = 1) {
    this.maxSlots = Math.max(1, Math.floor(maxSlots));
    if (initialItem) {
      this.equip(initialItem, true);
    }
  }

  private get currentSlot(): ActiveItemSlotRuntime | null {
    return this.slots[this.activeIndex] ?? null;
  }

  public get equippedItem(): ItemConfig | null {
    return this.currentSlot?.item ?? null;
  }

  public get allEquippedItems(): readonly ItemConfig[] {
    return this.slots.map((s) => s.item);
  }

  public get slotCount(): number {
    return this.slots.length;
  }

  public get maxSlotCount(): number {
    return this.maxSlots;
  }

  public get activeSlotIndex(): number {
    return this.activeIndex;
  }

  public setMaxSlots(maxSlots: number): void {
    this.maxSlots = Math.max(1, Math.floor(maxSlots));
  }

  public setCooldownReductionRatio(ratio: number): void {
    this.cooldownReductionRatio = Math.min(0.85, Math.max(0, ratio));
    for (const slot of this.slots) {
      const eff = this.getEffectiveCooldown(slot);
      if (slot.charge > eff) {
        slot.charge = eff;
      }
    }
  }

  public cycleSlot(): boolean {
    if (this.slots.length <= 1) {
      return false;
    }
    this.activeIndex = (this.activeIndex + 1) % this.slots.length;
    return true;
  }

  public selectSlot(index: number): boolean {
    if (index < 0 || index >= this.slots.length) {
      return false;
    }
    this.activeIndex = index;
    return true;
  }

  private getEffectiveCooldown(slot: ActiveItemSlotRuntime): number {
    const type = slot.item.activeConfig?.cooldownType;
    if (type === "rooms" || type === "single_use") {
      return Math.max(1, Math.round(slot.baseCooldownValue * (1 - this.cooldownReductionRatio)));
    }
    return Math.max(1, slot.baseCooldownValue * (1 - this.cooldownReductionRatio));
  }

  public get isReady(): boolean {
    const slot = this.currentSlot;
    if (!slot || !slot.item.activeConfig) {
      return false;
    }
    return slot.charge >= this.getEffectiveCooldown(slot) - 1e-6;
  }

  public get cooldownProgress01(): number {
    const slot = this.currentSlot;
    if (!slot || !slot.item.activeConfig) {
      return 0;
    }
    const eff = this.getEffectiveCooldown(slot);
    if (eff <= 0) {
      return 1;
    }
    return Math.min(1, Math.max(0, slot.charge / eff));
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
    if (!item) {
      this.slots.length = 0;
      this.activeIndex = 0;
      this.buffRemainingMs = 0;
      this.buffDurationMs = 0;
      this.buffDamageBonusRatio = 0;
      this.buffElement = "none";
      return;
    }

    const baseCooldownValue = Math.max(1, item.activeConfig?.cooldownValue ?? 1);
    const existingIdx = this.slots.findIndex((s) => s.item.id === item.id);
    if (existingIdx !== -1) {
      this.activeIndex = existingIdx;
      const slot = this.slots[existingIdx]!;
      if (startReady) {
        slot.charge = this.getEffectiveCooldown(slot);
      }
      return;
    }

    const newSlot: ActiveItemSlotRuntime = {
      item,
      baseCooldownValue,
      charge: 0,
    };
    newSlot.charge = startReady ? this.getEffectiveCooldown(newSlot) : 0;

    if (this.slots.length < this.maxSlots) {
      this.slots.push(newSlot);
      this.activeIndex = this.slots.length - 1;
    } else {
      this.slots[this.activeIndex] = newSlot;
    }
  }

  public addDamageCharge(damageDealt: number): void {
    if (damageDealt <= 0) {
      return;
    }
    for (const slot of this.slots) {
      if (slot.item.activeConfig?.cooldownType === "damage") {
        const eff = this.getEffectiveCooldown(slot);
        slot.charge = Math.min(eff, slot.charge + damageDealt);
      }
    }
  }

  public onRoomCleared(): void {
    for (const slot of this.slots) {
      if (slot.item.activeConfig?.cooldownType === "rooms") {
        const eff = this.getEffectiveCooldown(slot);
        slot.charge = Math.min(eff, slot.charge + 1);
      }
    }
  }

  public step(dtMs: number): void {
    if (this.buffRemainingMs > 0) {
      this.buffRemainingMs = Math.max(0, this.buffRemainingMs - dtMs);
      if (this.buffRemainingMs <= 0) {
        this.buffDamageBonusRatio = 0;
      }
    }

    for (const slot of this.slots) {
      if (slot.item.activeConfig?.cooldownType === "time") {
        const eff = this.getEffectiveCooldown(slot);
        if (slot.charge < eff) {
          slot.charge = Math.min(eff, slot.charge + dtMs / 1000);
        }
      }
    }
  }

  public getDamageMultiplierBonus(attackElement: ElementType): number {
    if (this.buffRemainingMs <= 0 || this.buffDamageBonusRatio <= 0) {
      return 0;
    }
    if (this.buffElement === "none" || attackElement === this.buffElement) {
      return this.buffDamageBonusRatio;
    }
    return this.buffDamageBonusRatio * 0.5;
  }

  public tryActivate(params: {
    playerX: number;
    playerY: number;
    projectilePool: ProjectilePool;
    canActivateEffect?: (effectType: string, effectParams: Record<string, unknown>) => boolean;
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

    const slot = this.currentSlot;
    if (!slot || !slot.item.activeConfig || !this.isReady) {
      return empty;
    }

    const cfg = slot.item.activeConfig;
    const effectParams = cfg.params ?? {};

    if (params.canActivateEffect && !params.canActivateEffect(cfg.effectType, effectParams)) {
      return empty;
    }

    slot.charge = 0;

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
      this.buffElement = slot.item.element;

      return {
        activated: true,
        effectType: cfg.effectType,
        clearedEnemyProjectiles,
        clearRadiusPx,
        buffDurationMs,
        damageBonusRatio,
        bannerText: `${slot.item.name}展开！伤害增幅 +${Math.round(damageBonusRatio * 100)}%`,
      };
    }

    if (cfg.effectType === "time_slow_field") {
      const radiusPx = typeof effectParams.radiusPx === "number" ? effectParams.radiusPx : 96;
      const durationMs = typeof effectParams.durationMs === "number" ? effectParams.durationMs : 5000;
      const enemySlowMultiplier =
        typeof effectParams.enemySlowMultiplier === "number"
          ? effectParams.enemySlowMultiplier
          : typeof effectParams.enemyTimeScale === "number"
            ? effectParams.enemyTimeScale
            : 0.4;
      const bulletSlowMultiplier =
        typeof effectParams.bulletSlowMultiplier === "number"
          ? effectParams.bulletSlowMultiplier
          : typeof effectParams.projectileTimeScale === "number"
            ? effectParams.projectileTimeScale
            : 0.35;

      return {
        activated: true,
        effectType: cfg.effectType,
        clearedEnemyProjectiles: 0,
        clearRadiusPx: radiusPx,
        buffDurationMs: durationMs,
        damageBonusRatio: 0,
        bannerText: `${slot.item.name}展开！阵内妖弹与妖傀大幅迟滞`,
        slowField: {
          radiusPx,
          durationMs,
          enemySlowMultiplier,
          bulletSlowMultiplier,
        },
      };
    }

    if (cfg.effectType === "lockpick_chest") {
      const successChance =
        typeof effectParams.successChance === "number" ? effectParams.successChance : 0.5;
      const rangePx = typeof effectParams.rangePx === "number" ? effectParams.rangePx : 56;
      return {
        activated: true,
        effectType: cfg.effectType,
        clearedEnemyProjectiles: 0,
        clearRadiusPx: 0,
        buffDurationMs: 0,
        damageBonusRatio: 0,
        bannerText: null,
        lockpick: {
          successChance,
          rangePx,
        },
      };
    }

    if (cfg.effectType === "trigger_blank") {
      const clearRadiusPx =
        typeof effectParams.clearRadiusPx === "number" ? effectParams.clearRadiusPx : 320;
      const clearedEnemyProjectiles = params.projectilePool.clearByFaction("enemy");
      return {
        activated: true,
        effectType: cfg.effectType,
        clearedEnemyProjectiles,
        clearRadiusPx,
        buffDurationMs: 0,
        damageBonusRatio: 0,
        bannerText: `${slot.item.name}催动！`,
      };
    }

    if (
      cfg.effectType === "custom" &&
      (slot.item.id === "item_fire_crow_seal" ||
        slot.item.synergyTags.includes("fire_crow") ||
        typeof effectParams.burstRadiusPx === "number")
    ) {
      const burstRadiusPx =
        typeof effectParams.burstRadiusPx === "number" ? effectParams.burstRadiusPx : 92;
      const burstDamage =
        typeof effectParams.burstDamage === "number" ? effectParams.burstDamage : 34;
      const applyElementRaw =
        typeof effectParams.applyElement === "string"
          ? effectParams.applyElement
          : slot.item.element !== "none"
            ? slot.item.element
            : "fire";
      const applyElement: ElementType =
        applyElementRaw === "metal" ||
        applyElementRaw === "wood" ||
        applyElementRaw === "water" ||
        applyElementRaw === "fire" ||
        applyElementRaw === "earth"
          ? applyElementRaw
          : "fire";
      const buffDurationMs =
        typeof effectParams.buffDurationMs === "number" ? effectParams.buffDurationMs : 4500;
      const damageBonusRatio =
        typeof effectParams.damageBonusRatio === "number" ? effectParams.damageBonusRatio : 0.25;

      this.buffRemainingMs = buffDurationMs;
      this.buffDurationMs = buffDurationMs;
      this.buffDamageBonusRatio = damageBonusRatio;
      this.buffElement = applyElement;

      return {
        activated: true,
        effectType: cfg.effectType,
        clearedEnemyProjectiles: 0,
        clearRadiusPx: burstRadiusPx,
        buffDurationMs,
        damageBonusRatio,
        bannerText: `${slot.item.name}催动！火鸦盘旋爆燃，火系伤害 +${Math.round(damageBonusRatio * 100)}%`,
        fireCrowBurst: {
          radiusPx: burstRadiusPx,
          damage: burstDamage,
          applyElement,
          buffDurationMs,
          damageBonusRatio,
        },
      };
    }

    return {
      activated: true,
      effectType: cfg.effectType,
      clearedEnemyProjectiles: 0,
      clearRadiusPx: 0,
      buffDurationMs: 0,
      damageBonusRatio: 0,
      bannerText: `${slot.item.name}已激活`,
    };
  }

  public toSnapshot(): ActiveItemSnapshot | null {
    const slot = this.currentSlot;
    if (!slot || !slot.item.activeConfig) {
      return null;
    }
    return {
      id: slot.item.id,
      name: slot.item.name,
      spriteId: slot.item.spriteId,
      cooldownProgress01: this.cooldownProgress01,
      ready: this.isReady,
    };
  }
}

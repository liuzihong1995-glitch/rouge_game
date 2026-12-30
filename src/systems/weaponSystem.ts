import type { ProjectileConfig, WeaponConfig } from "../engine/types/schemas.js";

export interface WeaponSlotState {
  readonly config: WeaponConfig;
  magazineAmmo: number;
  maxMagazineSize: number;
  reserveAmmo: number;
  maxReserveAmmo: number;
  fireCooldownMs: number;
  recoilKickPx: number;
  dynamicSpreadDeg: number;
  castAnimRemainingMs: number;
  /** Overheat mechanic state (e.g. Earth Golemancer's formation disc). */
  readonly isOverheatWeapon: boolean;
  heat: number;
  overheated: boolean;
  /** Charge weapon state (e.g. Fire Talisman). */
  chargeMs: number;
  wasFireHeld: boolean;
}

export interface WeaponHeatSnapshot {
  readonly isOverheatWeapon: boolean;
  readonly heat: number;
  readonly maxHeat: number;
  readonly overheated: boolean;
}

export interface WeaponStatModifiers {
  reloadTimeMultiplier?: number;
  spreadMultiplier?: number;
  fireRateMultiplier?: number;
  extraProjectiles?: number;
  noAmmoConsume?: boolean;
}

export interface FiredShotResult {
  fired: boolean;
  emptyClick: boolean;
  startedAutoReload: boolean;
  overheatedNow?: boolean;
  chargedShot?: boolean;
  chargeDamageMultiplier?: number;
  weapon: WeaponConfig;
  projectileConfig: ProjectileConfig | null;
  anglesRad: number[];
}

export interface ReloadStepResult {
  completed: boolean;
  loadedAmmo: number;
}

export type RngFn = () => number;

/**
 * Finite ammo, reloading, weapon switching, and firing state machine.
 */
export class WeaponSystem {
  private readonly slots: WeaponSlotState[];
  private readonly projectileConfigs: ReadonlyMap<string, ProjectileConfig>;
  private readonly extraProjectileConfigs = new Map<string, ProjectileConfig>();
  private readonly rng: RngFn;

  private activeIndex = 0;
  private reloading = false;
  private reloadRemainingMs = 0;
  private reloadTotalMs = 0;
  /** When true (Training Range mode), every weapon enjoys infinite reserve ammo. */
  public forceInfiniteReserve = false;

  constructor(
    weapons: readonly WeaponConfig[],
    projectileConfigs: ReadonlyMap<string, ProjectileConfig>,
    rng: RngFn = Math.random,
  ) {
    if (weapons.length === 0) {
      throw new Error("WeaponSystem requires at least one weapon");
    }
    this.projectileConfigs = projectileConfigs;
    this.rng = rng;
    this.slots = weapons.map((config) => ({
      config,
      magazineAmmo: config.magazineSize,
      maxMagazineSize: config.magazineSize,
      reserveAmmo: config.infiniteAmmo ? 0 : config.maxReserveAmmo,
      maxReserveAmmo: config.infiniteAmmo ? 0 : config.maxReserveAmmo,
      fireCooldownMs: 0,
      recoilKickPx: 0,
      dynamicSpreadDeg: 0,
      castAnimRemainingMs: 0,
      isOverheatWeapon: Boolean(config.synergyTags?.includes("overheat")),
      heat: 0,
      overheated: false,
      chargeMs: 0,
      wasFireHeld: false,
    }));
  }

  public get activeSlotIndex(): number {
    return this.activeIndex;
  }

  public get activeSlot(): WeaponSlotState {
    return this.slots[this.activeIndex]!;
  }

  public get allSlots(): readonly WeaponSlotState[] {
    return this.slots;
  }

  public get isReloading(): boolean {
    return this.reloading;
  }

  public get reloadProgress(): number {
    if (!this.reloading || this.reloadTotalMs <= 0) {
      return 0;
    }
    return Math.min(1, Math.max(0, 1 - this.reloadRemainingMs / this.reloadTotalMs));
  }

  public hasWeapon(weaponId: string): boolean {
    return this.slots.some((s) => s.config.id === weaponId);
  }

  public registerProjectileConfig(config: ProjectileConfig): void {
    this.extraProjectileConfigs.set(config.id, config);
  }

  public addWeapon(config: WeaponConfig, autoSelect = false): boolean {
    if (this.hasWeapon(config.id)) {
      // Refill reserve if already owned
      const existing = this.slots.find((s) => s.config.id === config.id);
      if (existing && !existing.config.infiniteAmmo) {
        existing.reserveAmmo = existing.maxReserveAmmo;
      }
      return false;
    }
    this.slots.push({
      config,
      magazineAmmo: config.magazineSize,
      maxMagazineSize: config.magazineSize,
      reserveAmmo: config.infiniteAmmo ? 0 : config.maxReserveAmmo,
      maxReserveAmmo: config.infiniteAmmo ? 0 : config.maxReserveAmmo,
      fireCooldownMs: 0,
      recoilKickPx: 0,
      dynamicSpreadDeg: 0,
      castAnimRemainingMs: 0,
      isOverheatWeapon: Boolean(config.synergyTags?.includes("overheat")),
      heat: 0,
      overheated: false,
      chargeMs: 0,
      wasFireHeld: false,
    });
    if (autoSelect) {
      this.switchToSlot(this.slots.length - 1);
    }
    return true;
  }

  /**
   * Restores a percentage (e.g. 50 -> 50%) of maxReserveAmmo to the current finite-ammo weapon
   * (or the first finite-ammo weapon with missing reserve if holding an infinite weapon).
   * Returns total ammo restored.
   */
  public refillAmmoPercent(percent: number, allWeapons = false): number {
    const ratio = Math.max(0, percent) / 100;
    let totalAdded = 0;

    if (allWeapons) {
      for (const slot of this.slots) {
        if (slot.config.infiniteAmmo || slot.maxReserveAmmo <= 0) continue;
        const add = Math.max(1, Math.ceil(slot.maxReserveAmmo * ratio));
        const before = slot.reserveAmmo;
        slot.reserveAmmo = Math.min(slot.maxReserveAmmo, slot.reserveAmmo + add);
        totalAdded += slot.reserveAmmo - before;
      }
      return totalAdded;
    }

    const active = this.activeSlot;
    const target =
      !active.config.infiniteAmmo && active.reserveAmmo < active.maxReserveAmmo
        ? active
        : this.slots.find(
            (s) => !s.config.infiniteAmmo && s.reserveAmmo < s.maxReserveAmmo,
          );

    if (!target || target.maxReserveAmmo <= 0) {
      return 0;
    }

    const add = Math.max(1, Math.ceil(target.maxReserveAmmo * ratio));
    const before = target.reserveAmmo;
    target.reserveAmmo = Math.min(target.maxReserveAmmo, target.reserveAmmo + add);
    return target.reserveAmmo - before;
  }

  /**
   * Refunds ammo directly into the active weapon's current magazine (clamped to maxMagazineSize),
   * or dissipates heat on overheat weapons. Used by `crit_ammo_refund` cultivation arts & forge affixes.
   */
  public refundActiveMagazineAmmo(amount = 1): number {
    const count = Math.max(0, Math.floor(amount));
    if (count <= 0) {
      return 0;
    }
    const slot = this.activeSlot;
    if (slot.isOverheatWeapon) {
      const cooled = Math.min(slot.heat, count * 15);
      slot.heat = Math.max(0, slot.heat - cooled);
      if (slot.heat <= 0) {
        slot.overheated = false;
      }
      slot.magazineAmmo = Math.max(0, Math.round(100 - slot.heat));
      return cooled > 0 ? 1 : 0;
    }
    const before = slot.magazineAmmo;
    slot.magazineAmmo = Math.min(slot.maxMagazineSize, slot.magazineAmmo + count);
    return slot.magazineAmmo - before;
  }

  /**
   * Instantly refills a ratio (0..1) of the active weapon's magazine without consuming reserve ammo.
   * Used by WuXing generation link `gen_water_to_wood` (`instantMagRefillRatio`).
   */
  public refillActiveMagazineRatio(ratio: number): number {
    const clamped = Math.min(1, Math.max(0, ratio));
    if (clamped <= 0) {
      return 0;
    }
    const slot = this.activeSlot;
    if (slot.isOverheatWeapon) {
      const beforeHeat = slot.heat;
      slot.heat = Math.max(0, slot.heat * (1 - clamped));
      if (slot.heat <= 0) {
        slot.overheated = false;
      }
      slot.magazineAmmo = Math.max(0, Math.round(100 - slot.heat));
      return Math.round(beforeHeat - slot.heat);
    }
    this.cancelReload();
    const before = slot.magazineAmmo;
    const add = Math.ceil(slot.maxMagazineSize * clamped);
    slot.magazineAmmo = Math.min(slot.maxMagazineSize, slot.magazineAmmo + add);
    return slot.magazineAmmo - before;
  }

  /**
   * Applies Spirit Forge ammo/magazine capacity upgrades (from `expand_ammo` and `reforge_affix`)
   * to a weapon slot by weaponId. When `refillFull` is true, immediately fills both reserve and magazine.
   */
  public applyForgeCapacityUpgrade(
    weaponId: string,
    params: {
      expandMultiplier: number;
      magazineFlatBonus: number;
      magazineMultiplierBonus: number;
      reserveMultiplierBonus: number;
      refillFull: boolean;
    },
  ): boolean {
    const slot = this.slots.find((s) => s.config.id === weaponId);
    if (!slot) {
      return false;
    }
    const expandMult = Math.max(1, params.expandMultiplier);
    const prevMaxMag = slot.maxMagazineSize;
    const prevMaxReserve = slot.maxReserveAmmo;

    if (slot.config.infiniteAmmo) {
      const expandedBaseMag =
        expandMult > 1
          ? Math.max(slot.config.magazineSize + 1, Math.ceil(slot.config.magazineSize * expandMult))
          : slot.config.magazineSize;
      const nextMaxMag = Math.max(
        1,
        Math.ceil(expandedBaseMag * (1 + Math.max(0, params.magazineMultiplierBonus))) +
          Math.max(0, Math.floor(params.magazineFlatBonus)),
      );
      slot.maxMagazineSize = nextMaxMag;
      slot.maxReserveAmmo = 0;
      if (params.refillFull) {
        slot.magazineAmmo = nextMaxMag;
        slot.heat = 0;
        slot.overheated = false;
        if (this.activeSlot === slot) {
          this.cancelReload();
        }
      } else if (nextMaxMag > prevMaxMag) {
        slot.magazineAmmo = Math.min(nextMaxMag, slot.magazineAmmo + (nextMaxMag - prevMaxMag));
      }
      return true;
    }

    const nextMaxMag = Math.max(
      1,
      Math.ceil(slot.config.magazineSize * (1 + Math.max(0, params.magazineMultiplierBonus))) +
        Math.max(0, Math.floor(params.magazineFlatBonus)),
    );
    const nextMaxReserve = Math.max(
      nextMaxMag,
      Math.ceil(
        slot.config.maxReserveAmmo *
          expandMult *
          (1 + Math.max(0, params.reserveMultiplierBonus)),
      ),
    );

    slot.maxMagazineSize = nextMaxMag;
    slot.maxReserveAmmo = nextMaxReserve;

    if (params.refillFull) {
      slot.magazineAmmo = nextMaxMag;
      slot.reserveAmmo = nextMaxReserve;
      if (this.activeSlot === slot) {
        this.cancelReload();
      }
    } else {
      if (nextMaxMag > prevMaxMag) {
        slot.magazineAmmo = Math.min(nextMaxMag, slot.magazineAmmo + (nextMaxMag - prevMaxMag));
      }
      if (nextMaxReserve > prevMaxReserve) {
        slot.reserveAmmo = Math.min(
          nextMaxReserve,
          slot.reserveAmmo + (nextMaxReserve - prevMaxReserve),
        );
      }
    }
    return true;
  }

  public switchToSlot(index: number): boolean {
    if (index < 0 || index >= this.slots.length || index === this.activeIndex) {
      return false;
    }
    // Switching interrupts active reload without consuming reserve ammo
    this.cancelReload();
    this.activeIndex = index;
    return true;
  }

  public switchByDelta(delta: number): boolean {
    if (delta === 0 || this.slots.length <= 1) {
      return false;
    }
    const len = this.slots.length;
    const next = (((this.activeIndex + delta) % len) + len) % len;
    return this.switchToSlot(next);
  }

  public cancelReload(): boolean {
    if (!this.reloading) {
      return false;
    }
    this.reloading = false;
    this.reloadRemainingMs = 0;
    this.reloadTotalMs = 0;
    return true;
  }

  public getHeatState(slotIndex: number = this.activeIndex): WeaponHeatSnapshot {
    const slot = this.slots[slotIndex] ?? this.activeSlot;
    return {
      isOverheatWeapon: slot.isOverheatWeapon,
      heat: slot.heat,
      maxHeat: 100,
      overheated: slot.overheated,
    };
  }

  public getChargeProgress01(slotIndex: number = this.activeIndex): number {
    const slot = this.slots[slotIndex] ?? this.activeSlot;
    if (slot.config.fireMode !== "charge") return 0;
    const target = Math.max(1, slot.config.chargeMs ?? 420);
    return Math.min(1, Math.max(0, slot.chargeMs / target));
  }

  /**
   * Consumes two distinct ingredient weapons from the player's inventory and inserts the newly
   * forged Gold God Weapon in place, automatically equipping it with full magazine & reserve ammo.
   */
  public replaceWeaponsForFusion(
    ingredientIds: readonly [string, string],
    resultWeapon: WeaponConfig,
    resultProjectile?: ProjectileConfig,
  ): { ok: boolean; insertedSlotIndex: number } {
    const [ing0, ing1] = ingredientIds;
    if (!ing0 || !ing1 || ing0 === ing1) {
      return { ok: false, insertedSlotIndex: -1 };
    }
    const idx0 = this.slots.findIndex((s) => s.config.id === ing0);
    const idx1 = this.slots.findIndex((s) => s.config.id === ing1);
    if (idx0 === -1 || idx1 === -1) {
      return { ok: false, insertedSlotIndex: -1 };
    }

    if (resultProjectile) {
      this.registerProjectileConfig(resultProjectile);
    }

    this.cancelReload();
    const firstRemove = Math.max(idx0, idx1);
    const secondRemove = Math.min(idx0, idx1);
    this.slots.splice(firstRemove, 1);
    this.slots.splice(secondRemove, 1);

    const existingResultIdx = this.slots.findIndex((s) => s.config.id === resultWeapon.id);
    if (existingResultIdx !== -1) {
      const existing = this.slots[existingResultIdx]!;
      existing.magazineAmmo = existing.maxMagazineSize;
      existing.reserveAmmo = existing.config.infiniteAmmo ? 0 : existing.maxReserveAmmo;
      existing.heat = 0;
      existing.overheated = false;
      this.activeIndex = existingResultIdx;
      return { ok: true, insertedSlotIndex: existingResultIdx };
    }

    const newSlot: WeaponSlotState = {
      config: resultWeapon,
      magazineAmmo: resultWeapon.magazineSize,
      maxMagazineSize: resultWeapon.magazineSize,
      reserveAmmo: resultWeapon.infiniteAmmo ? 0 : resultWeapon.maxReserveAmmo,
      maxReserveAmmo: resultWeapon.infiniteAmmo ? 0 : resultWeapon.maxReserveAmmo,
      fireCooldownMs: 0,
      recoilKickPx: 0,
      dynamicSpreadDeg: 0,
      castAnimRemainingMs: 0,
      isOverheatWeapon: Boolean(resultWeapon.synergyTags?.includes("overheat")),
      heat: 0,
      overheated: false,
      chargeMs: 0,
      wasFireHeld: false,
    };
    const insertIdx = Math.min(secondRemove, this.slots.length);
    this.slots.splice(insertIdx, 0, newSlot);
    this.activeIndex = insertIdx;
    return { ok: true, insertedSlotIndex: insertIdx };
  }

  public equipOrSwitchWeapon(config: WeaponConfig): boolean {
    const existingIdx = this.slots.findIndex((s) => s.config.id === config.id);
    if (existingIdx !== -1) {
      const slot = this.slots[existingIdx]!;
      slot.magazineAmmo = slot.maxMagazineSize;
      slot.heat = 0;
      slot.overheated = false;
      if (this.forceInfiniteReserve || slot.config.infiniteAmmo) {
        slot.reserveAmmo = slot.maxReserveAmmo;
      }
      return this.switchToSlot(existingIdx);
    }
    return this.addWeapon(config, true);
  }

  public canStartReload(): boolean {
    const slot = this.activeSlot;
    if (slot.isOverheatWeapon) {
      return false;
    }
    if (this.reloading) {
      return false;
    }
    if (slot.magazineAmmo >= slot.maxMagazineSize) {
      return false;
    }
    if (!this.forceInfiniteReserve && !slot.config.infiniteAmmo && slot.reserveAmmo <= 0) {
      return false;
    }
    return true;
  }

  public tryStartReload(modifiers?: WeaponStatModifiers): boolean {
    if (!this.canStartReload()) {
      return false;
    }
    const slot = this.activeSlot;
    const reloadMult = Math.max(0.15, modifiers?.reloadTimeMultiplier ?? 1);
    const effectiveReloadMs = Math.round(slot.config.reloadMs * reloadMult);
    if (effectiveReloadMs <= 0) {
      this.finishReload();
      return true;
    }
    this.reloading = true;
    this.reloadTotalMs = effectiveReloadMs;
    this.reloadRemainingMs = effectiveReloadMs;
    return true;
  }

  public step(dtMs: number): ReloadStepResult {
    // Decay fire cooldowns, visual recoil kick, cast anim, spread, and overheat cooling on all weapons
    for (const slot of this.slots) {
      if (slot.fireCooldownMs > 0) {
        slot.fireCooldownMs = Math.max(0, slot.fireCooldownMs - dtMs);
      }
      if (slot.recoilKickPx > 0) {
        slot.recoilKickPx = Math.max(0, slot.recoilKickPx - dtMs * 0.045);
      }
      if (slot.dynamicSpreadDeg > 0) {
        slot.dynamicSpreadDeg = Math.max(0, slot.dynamicSpreadDeg - dtMs * 0.015);
      }
      if (slot.castAnimRemainingMs > 0) {
        slot.castAnimRemainingMs = Math.max(0, slot.castAnimRemainingMs - dtMs);
      }
      if (slot.isOverheatWeapon && slot.heat > 0) {
        const coolRatePerSec = slot.overheated ? 52 : slot.fireCooldownMs <= 0 ? 28 : 0;
        if (coolRatePerSec > 0) {
          slot.heat = Math.max(0, slot.heat - (coolRatePerSec * dtMs) / 1000);
          if (slot.overheated && slot.heat <= 0) {
            slot.overheated = false;
          }
        }
        slot.magazineAmmo = Math.max(0, Math.round(100 - slot.heat));
      }
    }

    if (!this.reloading) {
      return { completed: false, loadedAmmo: 0 };
    }

    this.reloadRemainingMs -= dtMs;
    if (this.reloadRemainingMs <= 0) {
      const loadedAmmo = this.finishReload();
      return { completed: true, loadedAmmo };
    }

    return { completed: false, loadedAmmo: 0 };
  }

  public tryFire(
    aimAngleRad: number,
    options: {
      fireHeld: boolean;
      firePressed: boolean;
      allowedToShoot: boolean;
      allowAutoRepeatSemi?: boolean;
      dtMs?: number;
      modifiers?: WeaponStatModifiers;
    },
  ): FiredShotResult {
    const slot = this.activeSlot;
    const cfg = slot.config;
    const noShot: FiredShotResult = {
      fired: false,
      emptyClick: false,
      startedAutoReload: false,
      weapon: cfg,
      projectileConfig: null,
      anglesRad: [],
    };

    if (!options.allowedToShoot || this.reloading) {
      slot.chargeMs = 0;
      slot.wasFireHeld = false;
      return noShot;
    }

    // Overheat weapon cooling lockout
    if (slot.isOverheatWeapon && slot.overheated) {
      return { ...noShot, emptyClick: options.firePressed };
    }

    // Charge-mode weapon handling (e.g. Fire Talisman): hold to charge, release (or hold past threshold) to fire
    let isChargedShot = false;
    if (cfg.fireMode === "charge") {
      const chargeTargetMs = Math.max(100, cfg.chargeMs ?? 420);
      const stepMs = options.dtMs ?? 16.6667;
      if (options.fireHeld) {
        slot.chargeMs += stepMs;
        slot.wasFireHeld = true;
        // Auto-release charged volley when fully charged + brief hold buffer (supports mobile hold-to-fire)
        if (slot.chargeMs >= chargeTargetMs * 1.15 && slot.fireCooldownMs <= 0) {
          isChargedShot = true;
          slot.chargeMs = 0;
        } else {
          return noShot;
        }
      } else if (slot.wasFireHeld) {
        isChargedShot = slot.chargeMs >= chargeTargetMs;
        slot.chargeMs = 0;
        slot.wasFireHeld = false;
      } else if (options.firePressed) {
        isChargedShot = false;
      } else {
        return noShot;
      }
    } else {
      const triggerSatisfied =
        cfg.fireMode === "auto" || cfg.fireMode === "beam" || options.allowAutoRepeatSemi
          ? options.fireHeld || options.firePressed
          : options.firePressed;

      if (!triggerSatisfied) {
        return noShot;
      }
    }

    if (slot.fireCooldownMs > 0) {
      return noShot;
    }

    const noAmmoConsume = Boolean(options.modifiers?.noAmmoConsume);
    const ammoCost = noAmmoConsume ? 0 : (cfg.ammoPerShot ?? 1);
    if (!slot.isOverheatWeapon && ammoCost > 0 && slot.magazineAmmo < ammoCost) {
      if (this.tryStartReload(options.modifiers)) {
        return { ...noShot, startedAutoReload: true };
      }
      return { ...noShot, emptyClick: true };
    }

    const projectileConfig =
      this.projectileConfigs.get(cfg.projectileId) ??
      this.extraProjectileConfigs.get(cfg.projectileId) ??
      null;
    if (!projectileConfig) {
      return noShot;
    }

    const fireRateMult = Math.max(0.25, options.modifiers?.fireRateMultiplier ?? 1);
    const spreadMult = Math.max(0.1, options.modifiers?.spreadMultiplier ?? 1);

    let overheatedNow = false;
    if (slot.isOverheatWeapon) {
      if (!noAmmoConsume) {
        slot.heat = Math.min(100, slot.heat + 18);
        if (slot.heat >= 100) {
          slot.overheated = true;
          overheatedNow = true;
        }
      }
      slot.magazineAmmo = Math.max(0, Math.round(100 - slot.heat));
    } else if (ammoCost > 0) {
      // Deduct magazine ammo
      slot.magazineAmmo -= ammoCost;
    }

    slot.fireCooldownMs = cfg.fireIntervalMs / fireRateMult;
    slot.recoilKickPx = cfg.recoil.kickPx * (isChargedShot ? 1.5 : 1);
    slot.castAnimRemainingMs = 140;

    const totalSpreadDeg = (cfg.spreadDeg + slot.dynamicSpreadDeg) * spreadMult;
    const spreadRad = (totalSpreadDeg * Math.PI) / 180;
    const extraProjectiles = Math.max(0, Math.floor(options.modifiers?.extraProjectiles ?? 0));
    const baseCount = isChargedShot ? Math.max(3, cfg.projectilesPerShot) : cfg.projectilesPerShot;
    const count = baseCount + extraProjectiles;
    let effectiveSpreadRad = isChargedShot ? Math.max(spreadRad, (26 * Math.PI) / 180) : spreadRad;
    if (extraProjectiles > 0 && count > 1) {
      const minFanRad = (Math.min(54, (count - 1) * 9) * Math.PI) / 180;
      effectiveSpreadRad = Math.max(effectiveSpreadRad, minFanRad);
    }
    const anglesRad: number[] = [];

    if (count === 1) {
      const jitter = (this.rng() - 0.5) * effectiveSpreadRad;
      anglesRad.push(aimAngleRad + jitter);
    } else {
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0 : i / (count - 1) - 0.5;
        const baseOffset = t * effectiveSpreadRad;
        const microJitter = (this.rng() - 0.5) * (effectiveSpreadRad / (count * 2.5));
        anglesRad.push(aimAngleRad + baseOffset + microJitter);
      }
    }

    const spreadInc = cfg.recoil.spreadIncreaseDeg ?? 0;
    if (spreadInc > 0) {
      slot.dynamicSpreadDeg = Math.min(20, slot.dynamicSpreadDeg + spreadInc);
    }

    return {
      fired: true,
      emptyClick: false,
      startedAutoReload: false,
      overheatedNow,
      chargedShot: isChargedShot,
      chargeDamageMultiplier: isChargedShot ? 1.75 : 1,
      weapon: cfg,
      projectileConfig,
      anglesRad,
    };
  }

  public refillAllAmmo(): void {
    this.cancelReload();
    for (const slot of this.slots) {
      slot.magazineAmmo = slot.maxMagazineSize;
      slot.reserveAmmo = slot.config.infiniteAmmo ? 0 : slot.maxReserveAmmo;
      slot.fireCooldownMs = 0;
      slot.recoilKickPx = 0;
      slot.dynamicSpreadDeg = 0;
      slot.castAnimRemainingMs = 0;
      slot.heat = 0;
      slot.overheated = false;
      slot.chargeMs = 0;
      slot.wasFireHeld = false;
    }
  }

  private finishReload(): number {
    const slot = this.activeSlot;
    const needed = Math.max(0, slot.maxMagazineSize - slot.magazineAmmo);
    let loaded = 0;

    if (this.forceInfiniteReserve || slot.config.infiniteAmmo) {
      loaded = needed;
      slot.magazineAmmo = slot.maxMagazineSize;
    } else {
      loaded = Math.min(needed, slot.reserveAmmo);
      slot.magazineAmmo += loaded;
      slot.reserveAmmo -= loaded;
    }

    this.reloading = false;
    this.reloadRemainingMs = 0;
    this.reloadTotalMs = 0;
    return loaded;
  }
}

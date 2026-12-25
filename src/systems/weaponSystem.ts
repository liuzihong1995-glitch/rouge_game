import type { ProjectileConfig, WeaponConfig } from "../engine/types/schemas.js";

export interface WeaponSlotState {
  readonly config: WeaponConfig;
  magazineAmmo: number;
  reserveAmmo: number;
  fireCooldownMs: number;
  recoilKickPx: number;
  dynamicSpreadDeg: number;
}

export interface FiredShotResult {
  fired: boolean;
  emptyClick: boolean;
  startedAutoReload: boolean;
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
  private readonly rng: RngFn;

  private activeIndex = 0;
  private reloading = false;
  private reloadRemainingMs = 0;
  private reloadTotalMs = 0;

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
      reserveAmmo: config.infiniteAmmo ? 0 : config.maxReserveAmmo,
      fireCooldownMs: 0,
      recoilKickPx: 0,
      dynamicSpreadDeg: 0,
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

  public canStartReload(): boolean {
    const slot = this.activeSlot;
    if (this.reloading) {
      return false;
    }
    if (slot.magazineAmmo >= slot.config.magazineSize) {
      return false;
    }
    if (!slot.config.infiniteAmmo && slot.reserveAmmo <= 0) {
      return false;
    }
    return true;
  }

  public tryStartReload(): boolean {
    if (!this.canStartReload()) {
      return false;
    }
    const slot = this.activeSlot;
    if (slot.config.reloadMs <= 0) {
      this.finishReload();
      return true;
    }
    this.reloading = true;
    this.reloadTotalMs = slot.config.reloadMs;
    this.reloadRemainingMs = slot.config.reloadMs;
    return true;
  }

  public step(dtMs: number): ReloadStepResult {
    // Decay fire cooldowns, visual recoil kick, and spread on all weapons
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
    options: { fireHeld: boolean; firePressed: boolean; allowedToShoot: boolean },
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
      return noShot;
    }

    const triggerSatisfied =
      cfg.fireMode === "auto" || cfg.fireMode === "beam"
        ? options.fireHeld || options.firePressed
        : options.firePressed;

    if (!triggerSatisfied) {
      return noShot;
    }

    if (slot.fireCooldownMs > 0) {
      return noShot;
    }

    const ammoCost = cfg.ammoPerShot ?? 1;
    if (slot.magazineAmmo < ammoCost) {
      // Auto-reload if reserve ammo is available (or infiniteAmmo)
      if (this.tryStartReload()) {
        return { ...noShot, startedAutoReload: true };
      }
      return { ...noShot, emptyClick: true };
    }

    const projectileConfig = this.projectileConfigs.get(cfg.projectileId) ?? null;
    if (!projectileConfig) {
      return noShot;
    }

    // Deduct magazine ammo and trigger cooldown/recoil
    slot.magazineAmmo -= ammoCost;
    slot.fireCooldownMs = cfg.fireIntervalMs;
    slot.recoilKickPx = cfg.recoil.kickPx;

    const totalSpreadDeg = cfg.spreadDeg + slot.dynamicSpreadDeg;
    const spreadRad = (totalSpreadDeg * Math.PI) / 180;
    const count = cfg.projectilesPerShot;
    const anglesRad: number[] = [];

    if (count === 1) {
      const jitter = (this.rng() - 0.5) * spreadRad;
      anglesRad.push(aimAngleRad + jitter);
    } else {
      // Evenly distributed fan + subtle per-pellet jitter
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0 : i / (count - 1) - 0.5;
        const baseOffset = t * spreadRad;
        const microJitter = (this.rng() - 0.5) * (spreadRad / (count * 2.5));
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
      weapon: cfg,
      projectileConfig,
      anglesRad,
    };
  }

  public refillAllAmmo(): void {
    this.cancelReload();
    for (const slot of this.slots) {
      slot.magazineAmmo = slot.config.magazineSize;
      slot.reserveAmmo = slot.config.infiniteAmmo ? 0 : slot.config.maxReserveAmmo;
      slot.fireCooldownMs = 0;
      slot.recoilKickPx = 0;
      slot.dynamicSpreadDeg = 0;
    }
  }

  private finishReload(): number {
    const slot = this.activeSlot;
    const needed = Math.max(0, slot.config.magazineSize - slot.magazineAmmo);
    let loaded = 0;

    if (slot.config.infiniteAmmo) {
      loaded = needed;
      slot.magazineAmmo = slot.config.magazineSize;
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

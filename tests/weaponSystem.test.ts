import { describe, expect, it } from "vitest";
import type { ProjectileConfig } from "../src/engine/types/schemas.js";
import { WeaponSystem } from "../src/systems/weaponSystem.js";
import { SANDBOX_PROJECTILES, SANDBOX_WEAPONS } from "../src/world/sandboxData.js";

function makeProjectileMap(): Map<string, ProjectileConfig> {
  const map = new Map<string, ProjectileConfig>();
  for (const p of SANDBOX_PROJECTILES) {
    map.set(p.id, p);
  }
  return map;
}

describe("WeaponSystem (有限弹药、换弹与切枪)", () => {
  it("handles infinite-ammo starter flying sword without consuming reserve ammo", () => {
    const ws = new WeaponSystem(SANDBOX_WEAPONS, makeProjectileMap(), () => 0.5);
    expect(ws.activeSlot.config.id).toBe("wpn_qingfeng_sword");
    expect(ws.activeSlot.magazineAmmo).toBe(10);

    // Fire 3 shots
    for (let i = 0; i < 3; i++) {
      const shot = ws.tryFire(0, { fireHeld: true, firePressed: true, allowedToShoot: true });
      expect(shot.fired).toBe(true);
      ws.step(ws.activeSlot.config.fireIntervalMs + 1);
    }
    expect(ws.activeSlot.magazineAmmo).toBe(7);

    // Manual reload restores full magazine while reserve stays 0
    expect(ws.tryStartReload()).toBe(true);
    expect(ws.isReloading).toBe(true);
    const done = ws.step(ws.activeSlot.config.reloadMs + 10);
    expect(done.completed).toBe(true);
    expect(done.loadedAmmo).toBe(3);
    expect(ws.activeSlot.magazineAmmo).toBe(10);
    expect(ws.activeSlot.reserveAmmo).toBe(0);
  });

  it("consumes magazine & reserve ammo, supports partial reload, and blocks firing when completely empty", () => {
    const ws = new WeaponSystem(SANDBOX_WEAPONS, makeProjectileMap(), () => 0.5);
    // Switch to slot 1: Double Shotgun (mag 2, reserve 48)
    expect(ws.switchToSlot(1)).toBe(true);
    const shotgun = ws.activeSlot;
    expect(shotgun.magazineAmmo).toBe(2);
    expect(shotgun.reserveAmmo).toBe(48);

    // Fire both shells (6 pellets each)
    const s1 = ws.tryFire(0, { fireHeld: true, firePressed: true, allowedToShoot: true });
    expect(s1.fired).toBe(true);
    expect(s1.anglesRad).toHaveLength(6);
    ws.step(shotgun.config.fireIntervalMs + 1);

    const s2 = ws.tryFire(0, { fireHeld: true, firePressed: true, allowedToShoot: true });
    expect(s2.fired).toBe(true);
    expect(shotgun.magazineAmmo).toBe(0);
    ws.step(shotgun.config.fireIntervalMs + 1);

    // Firing on empty auto-triggers reload
    const autoReloadShot = ws.tryFire(0, { fireHeld: false, firePressed: true, allowedToShoot: true });
    expect(autoReloadShot.fired).toBe(false);
    expect(autoReloadShot.startedAutoReload).toBe(true);
    expect(ws.isReloading).toBe(true);

    // Cannot fire mid-reload
    const blockedMidReload = ws.tryFire(0, { fireHeld: true, firePressed: true, allowedToShoot: true });
    expect(blockedMidReload.fired).toBe(false);

    // Complete reload -> mag=2, reserve=46
    const reloaded = ws.step(shotgun.config.reloadMs + 10);
    expect(reloaded.completed).toBe(true);
    expect(shotgun.magazineAmmo).toBe(2);
    expect(shotgun.reserveAmmo).toBe(46);

    // Test partial reload when reserve < magazineSize
    shotgun.magazineAmmo = 0;
    shotgun.reserveAmmo = 1;
    expect(ws.tryStartReload()).toBe(true);
    const partial = ws.step(shotgun.config.reloadMs + 10);
    expect(partial.completed).toBe(true);
    expect(partial.loadedAmmo).toBe(1);
    expect(shotgun.magazineAmmo).toBe(1);
    expect(shotgun.reserveAmmo).toBe(0);

    // Drain last shell -> reserve is 0 -> cannot reload or shoot
    ws.tryFire(0, { fireHeld: false, firePressed: true, allowedToShoot: true });
    ws.step(shotgun.config.fireIntervalMs + 1);
    expect(shotgun.magazineAmmo).toBe(0);
    expect(shotgun.reserveAmmo).toBe(0);
    expect(ws.tryStartReload()).toBe(false);

    const dryFire = ws.tryFire(0, { fireHeld: false, firePressed: true, allowedToShoot: true });
    expect(dryFire.fired).toBe(false);
    expect(dryFire.emptyClick).toBe(true);
    expect(dryFire.startedAutoReload).toBe(false);
  });

  it("cancels in-progress reload when switching weapons without consuming reserve and preserves per-weapon ammo", () => {
    const ws = new WeaponSystem(SANDBOX_WEAPONS, makeProjectileMap(), () => 0.5);

    // Switch to Rail Sniper (slot 2, mag 4, reserve 24), fire 1 shot, start reload
    ws.switchToSlot(2);
    const rail = ws.activeSlot;
    ws.tryFire(0, { fireHeld: false, firePressed: true, allowedToShoot: true });
    expect(rail.magazineAmmo).toBe(3);

    expect(ws.tryStartReload()).toBe(true);
    ws.step(rail.config.reloadMs / 2);
    expect(ws.isReloading).toBe(true);

    // Switch via wheel -> cancels reload without deducting reserve
    expect(ws.switchByDelta(1)).toBe(true); // wraps to slot 0
    expect(ws.activeSlotIndex).toBe(0);
    expect(ws.isReloading).toBe(false);
    expect(rail.magazineAmmo).toBe(3);
    expect(rail.reserveAmmo).toBe(24);

    // Switch back to Rail Sniper -> state preserved
    expect(ws.switchByDelta(-1)).toBe(true);
    expect(ws.activeSlotIndex).toBe(2);
    expect(ws.activeSlot.magazineAmmo).toBe(3);
    expect(ws.activeSlot.reserveAmmo).toBe(24);
  });
});

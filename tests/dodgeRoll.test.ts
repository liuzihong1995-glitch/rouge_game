import { describe, expect, it } from "vitest";
import { FIXED_DT, TILE_SIZE } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { DodgeRollMachine } from "../src/systems/dodgeRoll.js";
import { SANDBOX_PROJECTILES } from "../src/world/sandboxData.js";
import { CombatSandboxSimulation } from "../src/world/sandboxSimulation.js";

describe("DodgeRollMachine state transitions", () => {
  const cfg = {
    invulnerableMs: 300,
    recoveryMs: 180,
    cooldownMs: 120,
    speedMultiplier: 1.8,
    recoverySpeedMultiplier: 0.45,
  };

  it("transitions IDLE -> ROLL_INVULNERABLE -> ROLL_RECOVERY -> IDLE with locked direction", () => {
    const roll = new DodgeRollMachine(cfg);
    expect(roll.state).toBe("IDLE");
    expect(roll.canShoot).toBe(true);
    expect(roll.canRoll).toBe(true);

    // Rejects zero vector
    expect(roll.tryStart(0, 0)).toBe(false);

    // Starts and normalizes diagonal vector
    expect(roll.tryStart(1, 1)).toBe(true);
    expect(roll.state).toBe("ROLL_INVULNERABLE");
    expect(roll.isInvulnerable).toBe(true);
    expect(roll.isAirborne).toBe(true);
    expect(roll.canShoot).toBe(false);
    expect(roll.canRoll).toBe(false);
    expect(roll.direction.x).toBeCloseTo(Math.SQRT1_2, 5);
    expect(roll.direction.y).toBeCloseTo(Math.SQRT1_2, 5);

    // Mid-invulnerable
    const s1 = roll.step(200);
    expect(s1.state).toBe("ROLL_INVULNERABLE");
    expect(s1.justLanded).toBe(false);

    // Crosses into recovery
    const s2 = roll.step(120);
    expect(s2.state).toBe("ROLL_RECOVERY");
    expect(s2.justLanded).toBe(true);
    expect(roll.isInvulnerable).toBe(false);
    expect(roll.isAirborne).toBe(false);
    expect(roll.canShoot).toBe(false);
    expect(roll.canRoll).toBe(false);
    expect(roll.getSpeedMultiplier()).toBe(cfg.recoverySpeedMultiplier);

    // Cannot chain roll during recovery
    expect(roll.tryStart(1, 0)).toBe(false);

    // Finishes recovery -> IDLE with cooldown active
    const s3 = roll.step(180);
    expect(s3.state).toBe("IDLE");
    expect(s3.justFinished).toBe(true);
    expect(roll.canShoot).toBe(true);
    expect(roll.canRoll).toBe(false);
    expect(roll.cooldownMs).toBeGreaterThan(0);

    // Cooldown completes -> ready to roll again
    roll.step(130);
    expect(roll.canRoll).toBe(true);
    expect(roll.tryStart(0, -1)).toBe(true);
  });
});

describe("Dodge Roll integration in CombatSandboxSimulation", () => {
  it("passes through enemy bullets during i-frames and blocks shooting during roll & recovery", () => {
    const sim = new CombatSandboxSimulation({ rng: () => 0.5 });
    sim.enemySystem.clear();
    sim.player.armor = 0;
    const startHp = sim.player.halfHearts;

    // Start rolling right
    sim.step(
      FIXED_DT,
      createEmptyInput({ moveX: 1, rollPressed: true, aimWorldX: 400, aimWorldY: sim.player.y }),
    );
    expect(sim.dodgeRoll.state).toBe("ROLL_INVULNERABLE");

    // Spawn enemy bullet directly on top of player while invulnerable
    const enemyOrb = SANDBOX_PROJECTILES.find((p) => p.id === "proj_enemy_wood_orb")!;
    sim.projectilePool.acquire({
      config: enemyOrb,
      ownerId: "enemy_test",
      x: sim.player.x + 2,
      y: sim.player.y,
      angleRad: Math.PI,
    });

    // Try shooting during ROLL_INVULNERABLE -> must NOT fire
    const magBefore = sim.weaponSystem.activeSlot.magazineAmmo;
    sim.step(
      FIXED_DT,
      createEmptyInput({
        fireHeld: true,
        firePressed: true,
        aimWorldX: 400,
        aimWorldY: sim.player.y,
      }),
    );
    expect(sim.player.halfHearts).toBe(startHp); // i-frames dodged the bullet!
    expect(sim.weaponSystem.activeSlot.magazineAmmo).toBe(magBefore);

    // Advance into ROLL_RECOVERY and verify shooting is still forbidden
    for (let i = 0; i < 20; i++) {
      sim.step(FIXED_DT, createEmptyInput({ fireHeld: true, firePressed: true }));
    }
    expect(sim.dodgeRoll.state).toBe("ROLL_RECOVERY");
    expect(sim.weaponSystem.activeSlot.magazineAmmo).toBe(magBefore);
  });

  it("crosses pit safely during ROLL_INVULNERABLE, and falls + recovers to safe pos if landing on pit", () => {
    const sim = new CombatSandboxSimulation({ rng: () => 0.5 });
    sim.enemySystem.clear();
    sim.player.armor = 0;

    // Pit in SANDBOX_ROOM is at tileX 6..7, tileY 10..12
    // Place player just left of the pit on safe floor (tileX=5, tileY=11)
    const safeX = 5 * TILE_SIZE + 12;
    const safeY = 11 * TILE_SIZE + 12;
    sim.player.x = safeX;
    sim.player.y = safeY;
    sim.player.lastSafePos = { x: safeX, y: safeY };

    // Roll right across the 2-tile (48px) pit chasm!
    // Speed = 128 * 1.85 = 236.8 px/s -> in 0.32s covers ~75px > 48px pit!
    sim.step(FIXED_DT, createEmptyInput({ moveX: 1, rollPressed: true }));
    let crossedPitAirborne = false;
    for (let i = 0; i < 32; i++) {
      sim.step(FIXED_DT, createEmptyInput());
      if (sim.dodgeRoll.isAirborne && sim.room.isOverPit(sim.player.x, sim.player.y)) {
        crossedPitAirborne = true;
      }
    }
    expect(crossedPitAirborne).toBe(true);
    expect(sim.player.halfHearts).toBe(sim.player.maxHalfHearts); // crossed cleanly!
    expect(sim.player.x).toBeGreaterThan(8 * TILE_SIZE); // landed on the far side!

    // Now test ending roll ON TOP of a pit -> takes 1 half-heart damage and returns to safe point
    const startSafe = { x: 4 * TILE_SIZE + 12, y: 11 * TILE_SIZE + 12 };
    sim.player.x = startSafe.x;
    sim.player.y = startSafe.y;
    sim.player.lastSafePos = { ...startSafe };
    sim.player.hurtInvulnMs = 0;

    // Step 1: place player near left edge of pit after i-frames expire (enter recovery on pit)
    sim.dodgeRoll.reset();
    sim.step(FIXED_DT, createEmptyInput({ moveX: 1, rollPressed: true }));
    // Advance until entering recovery while directly over pit tile (6..7)
    // From tile 4.5 (108px), 0.32s at 236.8px/s lands at ~183px = tile 7.6 (inside pit tile 7!)
    let fellIntoPit = false;
    const hpBeforeFall = sim.player.halfHearts;
    for (let i = 0; i < 35; i++) {
      sim.step(FIXED_DT, createEmptyInput());
      if (sim.player.halfHearts < hpBeforeFall) {
        fellIntoPit = true;
        break;
      }
    }
    expect(fellIntoPit).toBe(true);
    expect(sim.player.halfHearts).toBe(hpBeforeFall - 1);
    expect(sim.room.isOverPit(sim.player.x, sim.player.y)).toBe(false);
    expect(sim.player.x).toBeCloseTo(startSafe.x, 0);
  });
});

import { describe, expect, it } from "vitest";
import { BlankSystem } from "../src/systems/blankSystem.js";
import { EnemyEntity } from "../src/systems/enemySystem.js";
import { ProjectilePool } from "../src/systems/projectilePool.js";
import { RoomWorld } from "../src/world/room.js";
import {
  SANDBOX_ENEMIES,
  SANDBOX_PROJECTILES,
  SANDBOX_ROOM,
} from "../src/world/sandboxData.js";

describe("BlankSystem (清弹技)", () => {
  const playerProj = SANDBOX_PROJECTILES.find((p) => p.id === "proj_player_qingfeng")!;
  const enemyProj = SANDBOX_PROJECTILES.find((p) => p.id === "proj_enemy_wood_orb")!;
  const sniperCfg = SANDBOX_ENEMIES.find((e) => e.id === "enemy_earth_sniper_golem")!;

  it("consumes 1 blank, clears enemy bullets while keeping player bullets, knocks back & interrupts sniper telegraph", () => {
    const blanks = new BlankSystem(2, 2);
    const pool = new ProjectilePool(32);

    // Spawn 3 enemy bullets and 2 player bullets
    pool.acquire({ config: enemyProj, ownerId: "e1", x: 120, y: 100, angleRad: 0 });
    pool.acquire({ config: enemyProj, ownerId: "e1", x: 200, y: 150, angleRad: 1 });
    pool.acquire({ config: enemyProj, ownerId: "e2", x: 320, y: 180, angleRad: 2 });
    pool.acquire({ config: playerProj, ownerId: "player", x: 140, y: 100, angleRad: 0 });
    pool.acquire({ config: playerProj, ownerId: "player", x: 160, y: 100, angleRad: 0 });

    const sniper = new EnemyEntity("sniper_1", sniperCfg, 200, 100);
    sniper.aiState = "TELEGRAPH";
    sniper.activePattern = sniperCfg.attackPatterns[0]!;
    sniper.telegraphTotalMs = 1000;
    sniper.stateTimerMs = 500;
    expect(sniper.getTelegraphLaserLine()).not.toBeNull();

    const res = blanks.trigger({
      originX: 100,
      originY: 100,
      projectilePool: pool,
      enemies: [sniper],
    });

    expect(res.triggered).toBe(true);
    expect(res.clearedEnemyProjectiles).toBe(3);
    expect(res.remainingBlanks).toBe(1);
    expect(res.affectedEnemyIds).toEqual(["sniper_1"]);

    // Only the 2 player projectiles remain!
    expect(pool.activeCount).toBe(2);
    expect(pool.getActiveList().every((p) => p.faction === "player")).toBe(true);

    // Sniper pushed right (+X) and telegraph cancelled into STUNNED
    expect(sniper.knockbackVx).toBeGreaterThan(0);
    expect(sniper.aiState).toBe("STUNNED");
    expect(sniper.getTelegraphLaserLine()).toBeNull();
  });

  it("cannot trigger when blank count is 0", () => {
    const blanks = new BlankSystem(0, 2);
    const pool = new ProjectilePool(16);
    pool.acquire({ config: enemyProj, ownerId: "e1", x: 100, y: 100, angleRad: 0 });

    const res = blanks.trigger({
      originX: 100,
      originY: 100,
      projectilePool: pool,
      enemies: [],
    });

    expect(res.triggered).toBe(false);
    expect(res.clearedEnemyProjectiles).toBe(0);
    expect(pool.activeCount).toBe(1);
  });

  it("enforces floor refill rule (top up to minPerFloor, never reduce surplus)", () => {
    const blanks = new BlankSystem(0, 2);
    expect(blanks.refillForNewFloor()).toBe(2);
    blanks.addBlanks(2); // now 4
    expect(blanks.refillForNewFloor()).toBe(4);
  });

  it("opens cracked secret walls when canOpenSecret is true, skips when false (armor break)", () => {
    const secretGrid = [...SANDBOX_ROOM.grid];
    secretGrid[0] = "###########CC###########";
    const room = new RoomWorld({ ...SANDBOX_ROOM, grid: secretGrid });

    const blanks = new BlankSystem(2, 2);
    const pool = new ProjectilePool(16);

    // Passive armor-break blank does NOT open secret walls or consume blanks
    const passiveRes = blanks.trigger({
      originX: 100,
      originY: 100,
      projectilePool: pool,
      enemies: [],
      secretWallHost: room,
      consumeBlank: false,
      canOpenSecret: false,
    });
    expect(passiveRes.triggered).toBe(true);
    expect(passiveRes.openedSecretWalls).toBe(0);
    expect(blanks.blanks).toBe(2);
    expect(room.getTile(11, 0)).toBe("C");

    // Active blank opens secret walls
    const activeRes = blanks.trigger({
      originX: 100,
      originY: 100,
      projectilePool: pool,
      enemies: [],
      secretWallHost: room,
      consumeBlank: true,
      canOpenSecret: true,
    });
    expect(activeRes.openedSecretWalls).toBe(2);
    expect(room.getTile(11, 0)).toBe(".");
    expect(room.getTile(12, 0)).toBe(".");
  });
});

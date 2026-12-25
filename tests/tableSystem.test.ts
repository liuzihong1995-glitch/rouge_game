import { describe, expect, it } from "vitest";
import { ProjectilePool } from "../src/systems/projectilePool.js";
import { TableSystem, resolveFlipDirection } from "../src/systems/tableSystem.js";
import { SANDBOX_PROJECTILES } from "../src/world/sandboxData.js";

describe("TableSystem (可掀翻木桌掩体)", () => {
  const enemyOrb = SANDBOX_PROJECTILES.find((p) => p.id === "proj_enemy_wood_orb")!;
  const playerPistol = SANDBOX_PROJECTILES.find((p) => p.id === "proj_player_qingfeng")!;
  const playerRail = SANDBOX_PROJECTILES.find((p) => p.id === "proj_player_guishui")!;

  it("resolves cardinal flip direction away from player", () => {
    expect(resolveFlipDirection({ x: 100, y: 130 }, { x: 100, y: 100 })).toBe("north");
    expect(resolveFlipDirection({ x: 100, y: 70 }, { x: 100, y: 100 })).toBe("south");
    expect(resolveFlipDirection({ x: 70, y: 100 }, { x: 100, y: 100 })).toBe("east");
    expect(resolveFlipDirection({ x: 130, y: 100 }, { x: 100, y: 100 })).toBe("west");
  });

  it("clears nearby enemy normal bullets on flip while sparing distant & player bullets", () => {
    const tables = new TableSystem(36);
    tables.addTable({
      id: "t0",
      x: 150,
      y: 150,
      widthPx: 48,
      heightPx: 24,
      state: "INTACT_FLAT",
      flipDirection: null,
      durability: 4,
      maxDurability: 4,
      flipClearRadiusPx: 48,
      hitFlashMs: 0,
    });

    const pool = new ProjectilePool(32);
    // Inside 48px radius
    pool.acquire({ config: enemyOrb, ownerId: "e", x: 165, y: 150, angleRad: Math.PI });
    pool.acquire({ config: enemyOrb, ownerId: "e", x: 145, y: 130, angleRad: 0 });
    // Outside 48px radius
    pool.acquire({ config: enemyOrb, ownerId: "e", x: 260, y: 150, angleRad: Math.PI });
    // Player bullet inside radius (must be spared)
    pool.acquire({ config: playerPistol, ownerId: "p", x: 152, y: 150, angleRad: 0 });

    const flip = tables.tryFlipNearest({ x: 150, y: 175 }, pool);
    expect(flip.flipped).toBe(true);
    expect(flip.direction).toBe("north");
    expect(flip.clearedEnemyProjectiles).toBe(2);
    expect(flip.table?.state).toBe("FLIPPED_COVER");
    expect(pool.activeCount).toBe(2); // 1 distant enemy + 1 player bullet remain
  });

  it("lets bullets fly over INTACT_FLAT, blocks normal enemy & player bullets when FLIPPED_COVER, and destroys at 0 durability", () => {
    const tables = new TableSystem(36);
    tables.addTable({
      id: "t1",
      x: 200,
      y: 200,
      widthPx: 48,
      heightPx: 24,
      state: "INTACT_FLAT",
      flipDirection: null,
      durability: 3,
      maxDurability: 3,
      flipClearRadiusPx: 48,
      hitFlashMs: 0,
    });
    const pool = new ProjectilePool(32);

    // Flat table does not block bullets and allows airborne rolling over
    expect(tables.getMovementBlockers(false)).toHaveLength(1);
    expect(tables.getMovementBlockers(true)).toHaveLength(0);

    const flatBullet = pool.acquire({ config: enemyOrb, ownerId: "e", x: 200, y: 200, angleRad: 0 })!;
    expect(tables.resolveProjectileHit(flatBullet, pool).hitTable).toBeNull();
    expect(flatBullet.active).toBe(true);
    pool.release(flatBullet);

    // Flip table into cover
    const flip = tables.tryFlipNearest({ x: 200, y: 225 }, pool);
    expect(flip.flipped).toBe(true);
    const table = flip.table!;

    // Hit 1: enemy normal bullet blocked, durability 3 -> 2
    const b1 = pool.acquire({ config: enemyOrb, ownerId: "e", x: table.x, y: table.y, angleRad: 0 })!;
    const r1 = tables.resolveProjectileHit(b1, pool);
    expect(r1.blockedProjectile).toBe(true);
    expect(r1.destroyedTable).toBe(false);
    expect(b1.active).toBe(false);
    expect(table.durability).toBe(2);

    // Hit 2: player normal bullet ALSO blocked, durability 2 -> 1
    const b2 = pool.acquire({ config: playerPistol, ownerId: "p", x: table.x, y: table.y, angleRad: 0 })!;
    const r2 = tables.resolveProjectileHit(b2, pool);
    expect(r2.blockedProjectile).toBe(true);
    expect(b2.active).toBe(false);
    expect(table.durability).toBe(1);

    // Hit 3: enemy bullet breaks the table -> DESTROYED
    const b3 = pool.acquire({ config: enemyOrb, ownerId: "e", x: table.x, y: table.y, angleRad: 0 })!;
    const r3 = tables.resolveProjectileHit(b3, pool);
    expect(r3.blockedProjectile).toBe(true);
    expect(r3.destroyedTable).toBe(true);
    expect(table.state).toBe("DESTROYED");
    expect(table.durability).toBe(0);
    expect(tables.getMovementBlockers(false)).toHaveLength(0);

    // Destroyed table no longer blocks subsequent bullets
    const b4 = pool.acquire({ config: enemyOrb, ownerId: "e", x: table.x, y: table.y, angleRad: 0 })!;
    expect(tables.resolveProjectileHit(b4, pool).hitTable).toBeNull();
    expect(b4.active).toBe(true);
  });

  it("allows ignoresCover projectiles (rail sniper) to pierce flipped tables while still dealing durability damage", () => {
    const tables = new TableSystem(36);
    tables.addTable({
      id: "t2",
      x: 200,
      y: 200,
      widthPx: 48,
      heightPx: 24,
      state: "FLIPPED_COVER",
      flipDirection: "north",
      durability: 5,
      maxDurability: 5,
      flipClearRadiusPx: 48,
      hitFlashMs: 0,
    });
    const pool = new ProjectilePool(16);

    const rail = pool.acquire({ config: playerRail, ownerId: "p", x: 200, y: 200, angleRad: 0 })!;
    const hit = tables.resolveProjectileHit(rail, pool);
    expect(hit.hitTable).not.toBeNull();
    expect(hit.blockedProjectile).toBe(false);
    expect(rail.active).toBe(true);
    expect(tables.allTables[0]!.durability).toBe(2); // 5 - 3
  });
});

import { describe, expect, it } from "vitest";
import { ProjectilePool } from "../src/systems/projectilePool.js";
import { TableSystem, resolveFlipDirection } from "../src/systems/tableSystem.js";
import { SANDBOX_PROJECTILES } from "../src/world/sandboxData.js";

describe("TableSystem (可掀翻石案掩体)", () => {
  const enemyOrb = SANDBOX_PROJECTILES.find((p) => p.id === "proj_enemy_wood_orb")!;
  const enemyPiercingCover = {
    ...SANDBOX_PROJECTILES.find((p) => p.id === "proj_enemy_earth_sniper")!,
    ignoresCover: true,
    tableDurabilityDamage: 3,
  };
  const playerSword = SANDBOX_PROJECTILES.find((p) => p.id === "proj_player_qingfeng")!;
  const playerStaff = SANDBOX_PROJECTILES.find((p) => p.id === "proj_player_guishui")!;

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
    pool.acquire({ config: playerSword, ownerId: "p", x: 152, y: 150, angleRad: 0 });

    const flip = tables.tryFlipNearest({ x: 150, y: 175 }, pool);
    expect(flip.flipped).toBe(true);
    expect(flip.direction).toBe("north");
    expect(flip.clearedEnemyProjectiles).toBe(2);
    expect(flip.table?.state).toBe("FLIPPED_COVER");
    expect(pool.activeCount).toBe(2); // 1 distant enemy + 1 player bullet remain
  });

  it("lets player projectiles pass freely over FLIPPED_COVER while blocking enemy normal bullets until destroyed", () => {
    const tables = new TableSystem(36);
    tables.addTable({
      id: "t1",
      x: 200,
      y: 200,
      widthPx: 48,
      heightPx: 24,
      state: "INTACT_FLAT",
      flipDirection: null,
      durability: 2,
      maxDurability: 2,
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

    // Player normal & piercing projectiles ALWAYS pass freely without damaging table durability
    const p1 = pool.acquire({ config: playerSword, ownerId: "p", x: table.x, y: table.y, angleRad: 0 })!;
    const pr1 = tables.resolveProjectileHit(p1, pool);
    expect(pr1.hitTable).toBeNull();
    expect(pr1.blockedProjectile).toBe(false);
    expect(p1.active).toBe(true);
    expect(table.durability).toBe(2);

    const p2 = pool.acquire({ config: playerStaff, ownerId: "p", x: table.x, y: table.y, angleRad: 0 })!;
    const pr2 = tables.resolveProjectileHit(p2, pool);
    expect(pr2.hitTable).toBeNull();
    expect(pr2.blockedProjectile).toBe(false);
    expect(p2.active).toBe(true);
    expect(table.durability).toBe(2);

    // Enemy hit 1: blocked, durability 2 -> 1
    const b1 = pool.acquire({ config: enemyOrb, ownerId: "e", x: table.x, y: table.y, angleRad: 0 })!;
    const r1 = tables.resolveProjectileHit(b1, pool);
    expect(r1.blockedProjectile).toBe(true);
    expect(r1.destroyedTable).toBe(false);
    expect(b1.active).toBe(false);
    expect(table.durability).toBe(1);

    // Enemy hit 2: breaks the table -> DESTROYED
    const b2 = pool.acquire({ config: enemyOrb, ownerId: "e", x: table.x, y: table.y, angleRad: 0 })!;
    const r2 = tables.resolveProjectileHit(b2, pool);
    expect(r2.blockedProjectile).toBe(true);
    expect(r2.destroyedTable).toBe(true);
    expect(table.state).toBe("DESTROYED");
    expect(table.durability).toBe(0);
    expect(tables.getMovementBlockers(false)).toHaveLength(0);

    // Destroyed table no longer blocks subsequent enemy bullets
    const b3 = pool.acquire({ config: enemyOrb, ownerId: "e", x: table.x, y: table.y, angleRad: 0 })!;
    expect(tables.resolveProjectileHit(b3, pool).hitTable).toBeNull();
    expect(b3.active).toBe(true);
  });

  it("allows enemy ignoresCover projectiles to pierce flipped tables while dealing durability damage", () => {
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

    const heavy = pool.acquire({
      config: enemyPiercingCover,
      ownerId: "e",
      x: 200,
      y: 200,
      angleRad: 0,
    })!;
    const hit = tables.resolveProjectileHit(heavy, pool);
    expect(hit.hitTable).not.toBeNull();
    expect(hit.blockedProjectile).toBe(false);
    expect(heavy.active).toBe(true);
    expect(tables.allTables[0]!.durability).toBe(2); // 5 - 3
  });
});

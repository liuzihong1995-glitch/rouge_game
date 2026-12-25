import { describe, expect, it } from "vitest";
import { ProjectilePool } from "../src/systems/projectilePool.js";
import { SANDBOX_PROJECTILES } from "../src/world/sandboxData.js";

describe("ProjectilePool (弹幕对象池)", () => {
  const playerCfg = SANDBOX_PROJECTILES.find((p) => p.id === "proj_player_qingfeng")!;
  const enemyCfg = SANDBOX_PROJECTILES.find((p) => p.id === "proj_enemy_wood_orb")!;

  it("pre-allocates slots, reuses released instances, handles capacity limits safely, and has zero leaks", () => {
    const pool = new ProjectilePool(4);
    expect(pool.capacity).toBe(4);
    expect(pool.activeCount).toBe(0);
    expect(pool.freeCount).toBe(4);

    const p1 = pool.acquire({ config: playerCfg, ownerId: "p", x: 1, y: 1, angleRad: 0 })!;
    const p2 = pool.acquire({ config: playerCfg, ownerId: "p", x: 2, y: 2, angleRad: 0 })!;
    const p3 = pool.acquire({ config: enemyCfg, ownerId: "e", x: 3, y: 3, angleRad: 0 })!;
    const p4 = pool.acquire({ config: enemyCfg, ownerId: "e", x: 4, y: 4, angleRad: 0 })!;

    expect(p3.active).toBe(true);
    expect(p4.active).toBe(true);
    expect(pool.activeCount).toBe(4);
    expect(pool.freeCount).toBe(0);

    // Exhausted pool returns null safely instead of throwing or allocating
    const overflow = pool.acquire({ config: playerCfg, ownerId: "p", x: 5, y: 5, angleRad: 0 });
    expect(overflow).toBeNull();

    // Release p2 and verify double-release is a safe no-op
    p2.hitEntityIds.add("enemy_1");
    expect(pool.release(p2)).toBe(true);
    expect(pool.release(p2)).toBe(false);
    expect(pool.activeCount).toBe(3);
    expect(pool.freeCount).toBe(1);

    // Re-acquire reuses the exact same pooled object with clean state
    const reused = pool.acquire({ config: enemyCfg, ownerId: "e2", x: 9, y: 9, angleRad: Math.PI })!;
    expect(reused).toBe(p2);
    expect(reused.poolIndex).toBe(p2.poolIndex);
    expect(reused.hitEntityIds.size).toBe(0);
    expect(reused.faction).toBe("enemy");

    // Clear enemy faction only -> 1 player projectile (p1) remains
    const cleared = pool.clearByFaction("enemy");
    expect(cleared).toBe(3);
    expect(pool.activeCount).toBe(1);
    expect(p1.active).toBe(true);

    // Drain remaining -> zero leaks
    expect(pool.clearAll()).toBe(1);
    expect(pool.activeCount).toBe(0);
    expect(pool.freeCount).toBe(pool.capacity);
    expect(pool.totalAcquired).toBe(pool.totalReleased);
  });
});

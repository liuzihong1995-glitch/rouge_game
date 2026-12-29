import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { createSeededRng } from "../src/engine/rng.js";
import { BlankSystem } from "../src/systems/blankSystem.js";
import { EnemySystem } from "../src/systems/enemySystem.js";
import { ProjectilePool } from "../src/systems/projectilePool.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

const OPEN_ARENA_MOVER = {
  moveActor: (x: number, y: number, dx: number, dy: number) => ({
    x: Math.max(36, Math.min(468, x + dx)),
    y: Math.max(36, Math.min(324, y + dy)),
  }),
};

describe("3 Regular Enemies AI & Floor 1 Boss「赤煞妖尊」State Machine (ENG-04)", () => {
  it("runs Wood Puppet tracking & shooting, Flame Cultivator 5-pellet fan, and Earth Sniper 1.0s laser telegraph + Blank interrupt", () => {
    const rng = createSeededRng(42);
    const pool = new ProjectilePool(128);
    const enemies = new EnemySystem(REAL_BUNDLE.projectiles, () => rng.next());

    const wood = enemies.spawn("wood_1", REAL_BUNDLE.enemies.get("enemy_wood_puppet")!, 300, 180);
    const flame = enemies.spawn("flame_1", REAL_BUNDLE.enemies.get("enemy_flame_cultivator")!, 320, 220);
    const sniper = enemies.spawn("sniper_1", REAL_BUNDLE.enemies.get("enemy_earth_sniper_golem")!, 380, 140);

    const playerPos = { x: 120, y: 180 };
    const woodStartX = wood.x;

    let sawSniperLaser = false;
    let flameFiredFive = false;

    for (let i = 0; i < 150; i++) {
      enemies.step(FIXED_DT, playerPos, pool, OPEN_ARENA_MOVER);

      if (sniper.getTelegraphLaserLine() !== null) {
        sawSniperLaser = true;
      }

      const flameBullets = pool
        .getActiveList()
        .filter((p) => p.ownerId === "flame_1" && p.config.id === "proj_enemy_fire_pellet");
      if (flameBullets.length >= 5) {
        flameFiredFive = true;
      }
    }

    // Wood puppet moved closer to player & shot wood orbs
    expect(wood.x).toBeLessThan(woodStartX);
    expect(pool.getActiveList().some((p) => p.config.id === "proj_enemy_wood_orb")).toBe(true);
    // Flame cultivator fired 5-bullet fan spread and carries 30 HP fire shield
    expect(flame.shieldHp).toBe(30);
    expect(flame.shieldElement).toBe("fire");
    expect(flameFiredFive).toBe(true);
    // Earth sniper entered 1.0s laser telegraph
    expect(sawSniperLaser).toBe(true);

    // Force sniper into laser telegraph and verify Blank interrupts it cleanly
    sniper.aiState = "TELEGRAPH";
    sniper.activePattern = sniper.config.attackPatterns[0]!;
    sniper.telegraphTotalMs = 1000;
    sniper.stateTimerMs = 600;
    expect(sniper.getTelegraphLaserLine()).not.toBeNull();

    const blanks = new BlankSystem(2, 2);
    blanks.trigger({
      originX: playerPos.x,
      originY: playerPos.y,
      projectilePool: pool,
      enemies: enemies.allEnemies,
    });
    expect(sniper.aiState).toBe("STUNNED");
    expect(sniper.getTelegraphLaserLine()).toBeNull();
  });

  it("rotates Boss「赤煞妖尊」across all 4 patterns with 0.8~1.5s recovery windows, dash impact ring, and phase-2 summons", () => {
    const rng = createSeededRng(1337);
    const pool = new ProjectilePool(512);
    const enemies = new EnemySystem(REAL_BUNDLE.projectiles, () => rng.next());
    const bossCfg = REAL_BUNDLE.enemies.get("boss_chisha_demon")!;
    const boss = enemies.spawn("boss_1", bossCfg, 300, 180);

    // Verify all 4 patterns specify recovery windows within 800..1500ms
    for (const pat of bossCfg.attackPatterns) {
      expect(pat.recoveryWindowMs).toBeGreaterThanOrEqual(800);
      expect(pat.recoveryWindowMs).toBeLessThanOrEqual(1500);
    }

    expect(boss.phaseIndex).toBe(0);
    expect(boss.totalPhases).toBe(2);
    expect(boss.shieldHp).toBe(120);
    expect(boss.shieldElement).toBe("fire");

    const playerPos = { x: 140, y: 180 };
    let sawRecoveryWindow = false;
    let sawDashImpact = false;
    let summonEventsCount = 0;

    // Phase 1 simulation (~16 seconds)
    for (let i = 0; i < 960; i++) {
      const ev = enemies.step(FIXED_DT, playerPos, pool, OPEN_ARENA_MOVER);
      if (boss.aiState === "RECOVERY" && boss.stateTimerMs >= 800) {
        sawRecoveryWindow = true;
      }
      if (ev.dashImpacts.length > 0) {
        sawDashImpact = true;
      }
      // Keep pool from filling up during long simulation
      if (pool.activeCount > 300) {
        pool.clearAll();
      }
    }

    // Drop Boss below 50% HP -> Phase 2 unlocks `summon_wood_guards`
    boss.takeDamage(bossCfg.stats.maxHp * 0.6);
    expect(boss.phaseIndex).toBe(1);

    for (let i = 0; i < 1200; i++) {
      const ev = enemies.step(FIXED_DT, playerPos, pool, OPEN_ARENA_MOVER);
      summonEventsCount += ev.summons.length;
      if (ev.dashImpacts.length > 0) {
        sawDashImpact = true;
      }
      if (pool.activeCount > 300) {
        pool.clearAll();
      }
    }

    const distinctPatterns = new Set(boss.executedPatternIds);
    expect(distinctPatterns.has("crimson_ring_barrage")).toBe(true);
    expect(distinctPatterns.has("blazing_dash_charge")).toBe(true);
    expect(distinctPatterns.has("flame_wood_cross_volley")).toBe(true);
    expect(distinctPatterns.has("summon_wood_guards")).toBe(true);
    expect(sawRecoveryWindow).toBe(true);
    expect(sawDashImpact).toBe(true);
    expect(summonEventsCount).toBeGreaterThanOrEqual(1);
  });

  it("drops item_dao_fruit_floor1 on flawless Boss kill (+1 max heart on pickup) and omits it when player took damage", () => {
    // --- Case 1: Flawless Boss Kill ---
    const flawlessSim = new FloorRunSimulation(REAL_BUNDLE, { seed: 9001 });
    const bossEntranceDir = flawlessSim.rooms.get(flawlessSim.layout.bossRoomId)!.node.doors[0]!
      .direction;
    flawlessSim.enterRoom(flawlessSim.layout.bossRoomId, bossEntranceDir);

    // Advance past Boss 400ms spawn delay
    for (let i = 0; i < 35; i++) {
      flawlessSim.step(FIXED_DT, createEmptyInput());
    }
    const boss = flawlessSim.enemySystem.getAliveBoss()!;
    expect(boss).not.toBeNull();

    // Boss HUD snapshot must report live Boss HP/shield/phase
    const bossHud = flawlessSim.buildHudSnapshot().boss!;
    expect(bossHud.id).toBe("boss_chisha_demon");
    expect(bossHud.shieldElement).toBe("fire");
    expect(bossHud.shieldMaxHp).toBe(120);
    expect(bossHud.phaseIndex).toBe(0);

    // Defeat Boss without taking any damage
    boss.takeDamage(9999);
    flawlessSim.step(FIXED_DT, createEmptyInput());

    expect(flawlessSim.bossDefeated).toBe(true);
    expect(flawlessSim.flawlessBoss).toBe(true);
    expect(flawlessSim.currentRoom.exitFormation?.active).toBe(true);

    const daoFruit = flawlessSim.currentRoom.pickups.find(
      (p) => p.itemId === "item_dao_fruit_floor1",
    );
    expect(daoFruit).toBeDefined();

    // Walk onto Dao Fruit -> permanently adds +2 halfHearts (+1 full max HP heart) and banner!
    const maxHpBefore = flawlessSim.player.maxHalfHearts;
    flawlessSim.player.x = daoFruit!.x;
    flawlessSim.player.y = daoFruit!.y;
    flawlessSim.step(FIXED_DT, createEmptyInput());

    expect(flawlessSim.player.maxHalfHearts).toBe(maxHpBefore + 2);
    expect(flawlessSim.currentBannerText).toContain("赤霞本命道果");

    // Step onto activated exit formation -> seamlessly transitions to Floor 2 (玄渊青林) while preserving Dao Fruit max HP!
    expect(flawlessSim.buildHudSnapshot().runStats.flawlessBoss).toBe(true);
    flawlessSim.player.x = flawlessSim.currentRoom.exitFormation!.x;
    flawlessSim.player.y = flawlessSim.currentRoom.exitFormation!.y;
    flawlessSim.step(FIXED_DT, createEmptyInput());
    expect(flawlessSim.gamePhase).toBe("playing");
    expect(flawlessSim.floorNumber).toBe(2);
    expect(flawlessSim.player.maxHalfHearts).toBe(maxHpBefore + 2);
    expect(flawlessSim.buildHudSnapshot().floorName).toBe("玄渊青林");

    // --- Case 2: Damaged Boss Kill (NO Dao Fruit) ---
    const damagedSim = new FloorRunSimulation(REAL_BUNDLE, { seed: 9001 });
    const damagedBossEntranceDir = damagedSim.rooms.get(damagedSim.layout.bossRoomId)!.node
      .doors[0]!.direction;
    damagedSim.enterRoom(damagedSim.layout.bossRoomId, damagedBossEntranceDir);
    for (let i = 0; i < 35; i++) {
      damagedSim.step(FIXED_DT, createEmptyInput());
    }
    // Player takes 1 hit during Boss fight (even absorbed by armor!)
    damagedSim.applyPlayerDamage(1);
    const boss2 = damagedSim.enemySystem.getAliveBoss()!;
    boss2.takeDamage(9999);
    damagedSim.step(FIXED_DT, createEmptyInput());

    expect(damagedSim.bossDefeated).toBe(true);
    expect(damagedSim.flawlessBoss).toBe(false);
    expect(
      damagedSim.currentRoom.pickups.some((p) => p.itemId === "item_dao_fruit_floor1"),
    ).toBe(false);
  });
});

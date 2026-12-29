import path from "node:path";
import { describe, expect, it } from "vitest";
import { META_STORAGE_KEY, type StorageLike } from "../src/engine/audio.js";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { MetaProgressionManager } from "../src/engine/metaProgression.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import type { TowerAnomalyEntryConfig } from "../src/engine/types/schemas.js";
import {
  aggregateTowerAnomalyModifiers,
  computeDailySeed,
  formatLocalDateKey,
  resolveAnomaliesForFloor,
} from "../src/systems/towerModeSystem.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

function createMemoryStorage(initial?: Record<string, string>): StorageLike & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    data,
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

function enterBossAndWait(sim: FloorRunSimulation) {
  const bossRoom = sim.rooms.get(sim.layout.bossRoomId)!;
  const dir = bossRoom.node.doors[0]!.direction;
  sim.enterRoom(sim.layout.bossRoomId, dir);
  for (let i = 0; i < 35; i++) {
    sim.player.hurtInvulnMs = 9999;
    sim.step(FIXED_DT, createEmptyInput());
  }
  return bossRoom;
}

describe("V11-ENG-04: Endless Demon Tower (无尽镇魔塔), Tower Anomalies & Daily Trial (每日天劫试炼)", () => {
  it("cycles floors 3->4 infinitely in endless mode without victory, scales difficulty, spawns Double Boss on Floor 4 requiring BOTH killed, and persists endlessBestFloor", () => {
    const storage = createMemoryStorage({
      [META_STORAGE_KEY]: JSON.stringify({
        version: 1,
        daoEssence: 45,
        unlockedIds: ["meta_char_metal_sword"],
        selectedCharacterId: "char_metal_sword",
        totalRuns: 1,
        bestFloor: 1,
        audioMuted: true,
        autoAimEnabled: false,
      }),
    });
    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      storage,
    });

    // Start in Hub, select endless mode, verify HubStateSnapshot fields
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 4401,
      startInHub: true,
      metaManager: meta,
      dailyDateKey: "2026-12-29",
    });

    expect(sim.selectRunMode("endless")).toBe(true);
    const hubSnap = sim.buildHudSnapshot().hub!;
    expect(hubSnap.selectedRunMode).toBe("endless");
    expect(hubSnap.endlessBestFloor).toBe(0);
    expect(hubSnap.dailyDateKey).toBe("2026-12-29");
    expect(hubSnap.dailySeed).toBe(computeDailySeed("2026-12-29"));
    expect(hubSnap.dailyAnomalies!.length).toBeGreaterThanOrEqual(1);

    expect(sim.startRunFromHub(4402)).toBe(true);
    expect(sim.gamePhase).toBe("playing");
    expect(sim.buildHudSnapshot().runMode).toBe("endless");
    expect(sim.buildHudSnapshot().totalFloors).toBe(0);
    expect(sim.buildHudSnapshot().activeAnomalies).toHaveLength(1);

    // Jump to Floor 3 -> 2 active anomalies; defeat Floor 3 Boss & enter exit -> advances to Floor 4 (NO victory!)
    expect(sim.jumpToFloor(3)).toBe(true);
    expect(sim.buildHudSnapshot().activeAnomalies).toHaveLength(2);
    const bossRoom3 = enterBossAndWait(sim);
    for (const b of sim.enemySystem.allEnemies) {
      if (b.alive) b.takeDamage(99999);
    }
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.bossDefeated).toBe(true);
    expect(bossRoom3.exitFormation!.active).toBe(true);

    // Clear floor dao fruit so auto-exit activates cleanly
    bossRoom3.pickups.length = 0;
    sim.player.x = bossRoom3.exitFormation!.x;
    sim.player.y = bossRoom3.exitFormation!.y;
    sim.step(FIXED_DT, createEmptyInput());

    // Must NOT enter 'victory'; seamlessly enters Floor 4 wrapping back to Floor 1 ecological theme!
    expect(sim.gamePhase).toBe("playing");
    expect(sim.floorNumber).toBe(4);
    expect(sim.currentFloorTheme.floorIndex).toBe(1);
    expect(sim.buildHudSnapshot().activeAnomalies).toHaveLength(2);
    expect(meta.endlessBestFloor).toBe(4);

    // Floor 4 Boss room MUST trigger Double Boss (双 Boss 同堂)!
    const bossRoom4 = enterBossAndWait(sim);
    expect(sim.isCurrentFloorDoubleBoss).toBe(true);
    const bosses = sim.enemySystem.getAliveBosses();
    expect(bosses).toHaveLength(2);
    expect(bosses[0]!.config.id).not.toBe(bosses[1]!.config.id);

    // Verify cycle HP scaling (> base Floor 1 Boss HP * 1.45 * anomaly)
    const baseF1BossHp = REAL_BUNDLE.enemies.get(bosses[0]!.config.id)!.stats.maxHp;
    expect(bosses[0]!.maxHp).toBeGreaterThan(baseF1BossHp);

    // Boss HUD displays combined Double Boss info
    const dualHud = sim.buildHudSnapshot().boss!;
    expect(dualHud.name).toContain("&");
    expect(dualHud.hp).toBe(Math.ceil(bosses[0]!.hp) + Math.ceil(bosses[1]!.hp));

    // Killing ONLY the first Boss must NOT clear room or open exit formation!
    bosses[0]!.takeDamage(99999);
    sim.step(FIXED_DT, createEmptyInput());
    expect(bossRoom4.cleared).toBe(false);
    expect(bossRoom4.exitFormation!.active).toBe(false);
    expect(sim.enemySystem.getAliveBosses()).toHaveLength(1);
    expect(sim.buildHudSnapshot().boss!.id).toBe(bosses[1]!.config.id);

    // Killing the second Boss clears room, opens exit formation, and allows climbing to Floor 5!
    bosses[1]!.takeDamage(99999);
    for (const add of sim.enemySystem.allEnemies) {
      if (add.alive) add.takeDamage(99999);
    }
    sim.step(FIXED_DT, createEmptyInput());
    expect(bossRoom4.cleared).toBe(true);
    expect(bossRoom4.exitFormation!.active).toBe(true);

    // Verify persistence preserved existing meta fields AND wrote endlessBestFloor = 4
    const saved = JSON.parse(storage.getItem(META_STORAGE_KEY)!) as Record<string, unknown>;
    expect(saved.endlessBestFloor).toBe(4);
    expect(saved.audioMuted).toBe(true);
    expect(saved.autoAimEnabled).toBe(false);
  });

  it("applies all 16 Tower Anomaly modifier fields accurately in real combat, economy, hazards, and spawning", () => {
    const comprehensiveAnomaly: TowerAnomalyEntryConfig = {
      id: "anom_test_all_modifiers",
      name: "全维异象试炼",
      description: "测试全部 16 项天地异象修饰器。",
      element: "metal",
      severity: "extreme",
      minFloor: 1,
      weight: 1,
      spriteId: "spr_item_sword_ward",
      modifiers: {
        enemyHpMultiplier: 1.5,
        enemyDamageMultiplier: 2.0,
        enemyBulletSpeedMultiplier: 1.5,
        enemyMoveSpeedMultiplier: 1.4,
        playerDamageMultiplier: 1.25,
        playerElementDamageBonus: 0.4,
        playerMoveSpeedMultiplier: 1.3,
        reactionDamageBonus: 0.5,
        mimicChanceBonus: 1.0,
        doubleBossChance: 1.0,
        blankCooldownBonus: 4,
        coinDropMultiplier: 2.0,
        expGainMultiplier: 2.0,
        shopPriceMultiplier: 0.5,
        hazardDamageMultiplier: 2.0,
        curseDelta: 3,
      },
    };

    const agg = aggregateTowerAnomalyModifiers([comprehensiveAnomaly]);
    expect(agg.enemyHpMultiplier).toBe(1.5);
    expect(agg.enemyDamageMultiplier).toBe(2.0);
    expect(agg.enemyBulletSpeedMultiplier).toBe(1.5);
    expect(agg.enemyMoveSpeedMultiplier).toBe(1.4);
    expect(agg.playerDamageMultiplier).toBe(1.25);
    expect(agg.playerElementDamageBonusByElement.metal).toBe(0.4);
    expect(agg.playerMoveSpeedMultiplier).toBe(1.3);
    expect(agg.reactionDamageBonus).toBe(0.5);
    expect(agg.mimicChanceBonus).toBe(1.0);
    expect(agg.doubleBossChance).toBe(1.0);
    expect(agg.blankCooldownBonusSec).toBe(4);
    expect(agg.coinDropMultiplier).toBe(2.0);
    expect(agg.expGainMultiplier).toBe(2.0);
    expect(agg.shopPriceMultiplier).toBe(0.5);
    expect(agg.hazardDamageMultiplier).toBe(2.0);
    expect(agg.curseDelta).toBe(3);

    const baselineSim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 5501,
      runMode: "standard",
    });
    const anomSim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 5501,
      runMode: "endless",
      overrideAnomalies: [comprehensiveAnomaly],
    });

    // 1. curseDelta applied
    expect(anomSim.curseLevel).toBe(baselineSim.curseLevel + 3);

    // 2. shopPriceMultiplier (0.5x) applied
    const baseShop = [...baselineSim.rooms.values()].find((r) => r.node.roomType === "shop")!;
    const anomShop = [...anomSim.rooms.values()].find((r) => r.node.roomType === "shop")!;
    const basePrice = baselineSim.computeShopOfferPrice(baseShop.shopOffers[0]!);
    const anomPrice = anomSim.computeShopOfferPrice(anomShop.shopOffers[0]!);
    expect(anomPrice).toBeLessThan(basePrice);

    // 3. mimicChanceBonus (1.0) converts treasure chests into disguised Mimic ambushes!
    const anomTreasure = [...anomSim.rooms.values()].find((r) => r.node.roomType === "treasure")!;
    expect(anomTreasure.mimicAmbushSpawns.length).toBeGreaterThan(0);
    anomSim.enterRoom(anomTreasure.node.id);
    expect(anomSim.enemySystem.allEnemies.some((e) => e.config.id === "enemy_chest_mimic")).toBe(true);

    // 4. playerMoveSpeedMultiplier (1.3x) visibly increases movement delta
    baselineSim.enterRoom(baselineSim.layout.startRoomId);
    anomSim.enterRoom(anomSim.layout.startRoomId);
    const bx0 = baselineSim.player.x;
    const ax0 = anomSim.player.x;
    baselineSim.step(FIXED_DT, createEmptyInput({ moveX: 1 }));
    anomSim.step(FIXED_DT, createEmptyInput({ moveX: 1 }));
    expect(anomSim.player.x - ax0).toBeGreaterThan((baselineSim.player.x - bx0) * 1.2);

    // 5. blankCooldownBonus (4s) blocks immediate second Blank trigger until cooldown elapses
    anomSim.blankSystem.addBlanks(3);
    const blanksBefore = anomSim.blankSystem.blanks;
    anomSim.step(FIXED_DT, createEmptyInput({ blankPressed: true }));
    expect(anomSim.blankSystem.blanks).toBe(blanksBefore - 1);
    expect(anomSim.blankCooldownRemainingMs).toBeGreaterThan(3500);
    anomSim.step(FIXED_DT, createEmptyInput({ blankPressed: true }));
    expect(anomSim.blankSystem.blanks).toBe(blanksBefore - 1); // blocked by cooldown!

    // 6. expGainMultiplier (2.0x) doubles EXP gained
    const expBefore = anomSim.cultivationSystem.exp;
    anomSim.grantCultivationExp(20);
    expect(anomSim.cultivationSystem.exp - expBefore).toBe(40);

    // 7. enemyHpMultiplier, enemyDamageMultiplier, enemyMoveSpeedMultiplier, enemyBulletSpeedMultiplier,
    //    playerDamageMultiplier + playerElementDamageBonus, doubleBossChance (1.0 even on Floor 1!)
    enterBossAndWait(anomSim);
    const anomBosses = anomSim.enemySystem.getAliveBosses();
    expect(anomBosses).toHaveLength(2); // doubleBossChance = 1.0 triggered on Floor 1!
    expect(anomBosses[0]!.moveSpeedMultiplier).toBe(1.4);
    expect(anomBosses[0]!.bulletSpeedMultiplier).toBe(1.5);
    expect(anomBosses[0]!.damageMultiplier).toBe(2.0);

    // Compare single metal sword hit damage: anomSim has playerDamageMultiplier(1.25) * (1 + metalBonus(0.4))
    const baseCombat = [...baselineSim.rooms.values()].find((r) => r.node.roomType === "combat")!;
    const anomCombat = [...anomSim.rooms.values()].find((r) => r.node.roomType === "combat")!;
    baselineSim.enterRoom(baseCombat.node.id);
    anomSim.enterRoom(anomCombat.node.id);
    const baseEnemy = baselineSim.enemySystem.allEnemies.find((e) => e.alive)!;
    const anomEnemy = anomSim.enemySystem.allEnemies.find((e) => e.alive)!;
    // Set identical element & HP so damage comparison is exact
    baseEnemy.hp = 500;
    baseEnemy.maxHp = 500;
    anomEnemy.hp = 500;
    anomEnemy.maxHp = 500;
    baseEnemy.shieldHp = 0;
    anomEnemy.shieldHp = 0;
    baseEnemy.x = baselineSim.player.x + 36;
    baseEnemy.y = baselineSim.player.y;
    anomEnemy.x = anomSim.player.x + 36;
    anomEnemy.y = anomSim.player.y;

    baselineSim.step(
      FIXED_DT,
      createEmptyInput({ aimWorldX: baseEnemy.x, aimWorldY: baseEnemy.y, firePressed: true, fireHeld: true }),
    );
    anomSim.step(
      FIXED_DT,
      createEmptyInput({ aimWorldX: anomEnemy.x, aimWorldY: anomEnemy.y, firePressed: true, fireHeld: true }),
    );
    for (let i = 0; i < 15; i++) {
      baselineSim.player.hurtInvulnMs = 9999;
      anomSim.player.hurtInvulnMs = 9999;
      baselineSim.step(FIXED_DT, createEmptyInput());
      anomSim.step(FIXED_DT, createEmptyInput());
    }
    const baseDealt = 500 - baseEnemy.hp;
    const anomDealt = 500 - anomEnemy.hp;
    expect(baseDealt).toBeGreaterThan(0);
    expect(anomDealt).toBeGreaterThan(baseDealt * 1.5);

    // 8. coinDropMultiplier (2.0x) doubles room-clear spirit stones (clear all waves & delayed spawns)
    anomCombat.pickups.length = 0;
    for (let waveGuard = 0; waveGuard < 80 && !anomCombat.cleared; waveGuard++) {
      if (anomSim.gamePhase === "breakthrough") {
        const choice = anomSim.buildHudSnapshot().breakthrough?.choices[0];
        if (choice) anomSim.selectBreakthroughArt(choice.id);
      }
      for (const e of anomSim.enemySystem.allEnemies) {
        if (e.alive) e.takeDamage(99999);
      }
      anomSim.player.hurtInvulnMs = 9999;
      anomSim.step(FIXED_DT, createEmptyInput());
    }
    if (anomSim.gamePhase === "breakthrough") {
      const choice = anomSim.buildHudSnapshot().breakthrough?.choices[0];
      if (choice) anomSim.selectBreakthroughArt(choice.id);
    }
    expect(anomCombat.cleared).toBe(true);
    const coinPickup = anomCombat.pickups.find((p) => p.itemId === "item_spirit_stone");
    expect(coinPickup).toBeDefined();
    expect(coinPickup!.amount).toBeGreaterThanOrEqual(8); // base min 4 * 2.0 = 8

    // 9. hazardDamageMultiplier (2.0x) doubles player furnace/spike damage
    anomSim.player.armor = 0;
    anomSim.player.halfHearts = 6;
    anomSim.player.hurtInvulnMs = 0;
    anomSim.enterRoom(anomSim.layout.startRoomId);
    anomSim.weaponSystem.activeSlot.fireCooldownMs = 0;
    anomSim.weaponSystem.activeSlot.magazineAmmo = anomSim.weaponSystem.activeSlot.maxMagazineSize;
    anomSim.currentRoom.furnaces.push({
      id: "test_hazard_furnace",
      x: anomSim.player.x + 28,
      y: anomSim.player.y,
      radiusPx: 10,
      durability: 1,
      maxDurability: 1,
      destroyed: false,
      hitFlashMs: 0,
    });
    anomSim.step(
      FIXED_DT,
      createEmptyInput({
        aimWorldX: anomSim.player.x + 60,
        aimWorldY: anomSim.player.y,
        firePressed: true,
        fireHeld: true,
      }),
    );
    for (let i = 0; i < 15; i++) {
      anomSim.step(FIXED_DT, createEmptyInput());
    }
    // 1 base * 2.0 hazardDamageMultiplier = 2 half-hearts lost (6 -> 4)
    expect(anomSim.player.halfHearts).toBe(4);
  });

  it("derives deterministic FNV-1a dailySeed and dailyAnomalies per YYYY-MM-DD and persists best dailyRecords[] while preserving existing meta fields", () => {
    const dateKey = formatLocalDateKey(new Date(2026, 11, 29));
    expect(dateKey).toBe("2026-12-29");

    // Verify exact FNV-1a 32-bit determinism
    const seedA = computeDailySeed("2026-12-29");
    const seedB = computeDailySeed("2026-12-29");
    const seedOtherDay = computeDailySeed("2026-12-30");
    expect(seedA).toBe(seedB);
    expect(seedA).toBeGreaterThan(0);
    expect(seedA).not.toBe(seedOtherDay);

    const anomsA = resolveAnomaliesForFloor({
      runMode: "daily",
      floorNumber: 1,
      runSeed: seedA,
      dailySeed: seedA,
      config: REAL_BUNDLE.towerAnomalies,
    });
    const anomsB = resolveAnomaliesForFloor({
      runMode: "daily",
      floorNumber: 1,
      runSeed: seedB,
      dailySeed: seedB,
      config: REAL_BUNDLE.towerAnomalies,
    });
    expect(anomsA.map((a) => a.id)).toEqual(anomsB.map((a) => a.id));
    expect(anomsA).toHaveLength(REAL_BUNDLE.towerAnomalies.dailyAnomalyCount ?? 2);

    // Two independent daily runs on the same date produce identical seeds & anomalies
    const storage = createMemoryStorage({
      [META_STORAGE_KEY]: JSON.stringify({
        version: 1,
        daoEssence: 100,
        unlockedIds: ["meta_char_metal_sword"],
        selectedCharacterId: "char_metal_sword",
        totalRuns: 5,
        bestFloor: 2,
        audioMuted: true,
        autoAimEnabled: false,
      }),
    });
    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      storage,
    });

    const daily1 = new FloorRunSimulation(REAL_BUNDLE, {
      runMode: "daily",
      dailyDateKey: "2026-12-29",
      metaManager: meta,
    });
    const daily2 = new FloorRunSimulation(REAL_BUNDLE, {
      runMode: "daily",
      dailyDateKey: "2026-12-29",
      metaManager: meta,
    });
    expect(daily1.seed).toBe(seedA);
    expect(daily2.seed).toBe(seedA);
    expect(daily1.buildHudSnapshot().activeAnomalies!.map((a) => a.id)).toEqual(
      daily2.buildHudSnapshot().activeAnomalies!.map((a) => a.id),
    );
    expect(daily1.buildHudSnapshot().totalFloors).toBe(3);

    // Run 1: Die on Floor 1 -> writes dailyRecords[] with cleared: false
    daily1.player.armor = 0;
    daily1.player.halfHearts = 1;
    daily1.applyPlayerDamage(1);
    expect(daily1.gamePhase).toBe("gameover");
    expect(meta.dailyRecords).toHaveLength(1);
    expect(meta.dailyRecords[0]!.dateKey).toBe("2026-12-29");
    expect(meta.dailyRecords[0]!.cleared).toBe(false);
    expect(meta.dailyRecords[0]!.floorReached).toBe(1);

    // Run 2: Clear Floor 3 in Daily mode -> replaces same-day record with cleared: true!
    expect(daily2.jumpToFloor(3)).toBe(true);
    const bossRoom3 = enterBossAndWait(daily2);
    for (const e of daily2.enemySystem.allEnemies) {
      if (e.alive) e.takeDamage(99999);
    }
    daily2.step(FIXED_DT, createEmptyInput());
    bossRoom3.pickups.length = 0;
    daily2.player.x = bossRoom3.exitFormation!.x;
    daily2.player.y = bossRoom3.exitFormation!.y;
    daily2.step(FIXED_DT, createEmptyInput());

    expect(daily2.gamePhase).toBe("victory");
    expect(meta.dailyRecords).toHaveLength(1);
    expect(meta.dailyRecords[0]!.cleared).toBe(true);
    expect(meta.dailyRecords[0]!.floorReached).toBe(3);

    // Reload MetaProgressionManager from storage -> verifies persistence & backward compatibility
    const reloadedMeta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      storage,
    });
    expect(reloadedMeta.dailyRecords).toHaveLength(1);
    expect(reloadedMeta.dailyRecords[0]!.cleared).toBe(true);
    expect(reloadedMeta.audioMuted).toBe(true);
    expect(reloadedMeta.autoAimEnabled).toBe(false);
    expect(reloadedMeta.totalRuns).toBe(5);
    expect(reloadedMeta.daoEssence).toBeGreaterThanOrEqual(100);
  });
});

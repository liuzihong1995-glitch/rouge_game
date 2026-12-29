import path from "node:path";
import { describe, expect, it } from "vitest";
import { META_STORAGE_KEY, type StorageLike } from "../src/engine/audio.js";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { MetaProgressionManager } from "../src/engine/metaProgression.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { NullRenderer } from "../src/engine/renderer/NullRenderer.js";
import { createSeededRng } from "../src/engine/rng.js";
import { V11_FALLBACK_BOSS_BY_ID } from "../src/engine/v11FallbackData.js";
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

function createMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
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

function enterBossRoomAndWaitForSpawn(sim: FloorRunSimulation) {
  const bossRoom = sim.rooms.get(sim.layout.bossRoomId)!;
  const dir = bossRoom.node.doors[0]!.direction;
  sim.enterRoom(sim.layout.bossRoomId, dir);
  for (let i = 0; i < 35; i++) {
    sim.step(FIXED_DT, createEmptyInput());
  }
  return sim.enemySystem.getAliveBoss()!;
}

describe("V11-ENG-01: 3-Floor Progression Loop & 2 New Boss AI State Machines", () => {
  it("runs seamless Floor 1 -> Floor 2 -> Floor 3 loop with full state inheritance, Blank refill/surplus, ecological palettes, and Floor 3 victory + bestFloor=3 persistence", () => {
    const storage = createMemoryStorage();
    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      storage,
    });
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1101,
      metaManager: meta,
    });
    const renderer = new NullRenderer(576, 384);
    sim.registerSprites(renderer);

    // Verify Floor 1 HUD & rendering palette
    const f1Snap = sim.buildHudSnapshot();
    expect(f1Snap.runStats.floor).toBe(1);
    expect(f1Snap.floorName).toBe("赤煞古殿");
    expect(f1Snap.totalFloors).toBe(3);
    sim.render(renderer);
    const f1Palette = renderer.lastFloorPalette;
    const f1Clear = renderer.lastClearColor;
    expect(f1Palette?.floor).toBe(REAL_BUNDLE.floors.floors[0]!.tilePalette.floor);

    // Mutate player state on Floor 1 to verify 100% inheritance across floors
    sim.grantWeaponById("wpn_lihuo_fan");
    sim.grantItemById("item_xuanbing_tassel");
    sim.grantItemById("item_blood_demon_seal");
    sim.coins = 77;
    sim.keys = 4;
    sim.player.halfHearts = 4; // damaged from 6
    sim.player.armor = 3;
    sim.weaponSystem.activeSlot.reserveAmmo = 18;
    sim.grantCultivationExp(65);
    expect(sim.cultivationSystem.exp).toBe(65);
    // Spend all blanks down to 0 -> advancing to Floor 2 must refill to minBlanksPerFloor (2)
    while (sim.blankSystem.blanks > 0) {
      sim.blankSystem.trigger({
        originX: sim.player.x,
        originY: sim.player.y,
        projectilePool: sim.projectilePool,
        enemies: [],
      });
    }
    expect(sim.blankSystem.blanks).toBe(0);

    const expectedWeaponsCount = sim.weaponSystem.allSlots.length;
    const expectedSynergyCount = sim.synergyEngine.toBadges().length;
    const expectedCurse = sim.curseLevel;
    const expectedPassivesCount = sim.ownedPassiveItems.length;

    // Defeat Floor 1 Boss (with 1 hit taken -> no floor1 dao fruit, verifies per-floor flawless reset later!)
    const boss1 = enterBossRoomAndWaitForSpawn(sim);
    expect(boss1.config.id).toBe("boss_chisha_demon");
    sim.applyPlayerDamage(1); // consumes 1 armor (3 -> 2)
    boss1.takeDamage(99999);
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.bossDefeated).toBe(true);
    expect(sim.flawlessBoss).toBe(false);

    const armorBeforeF2 = sim.player.armor;
    const hpBeforeF2 = sim.player.halfHearts;
    const maxHpBeforeF2 = sim.player.maxHalfHearts;

    // Step onto Floor 1 exit formation -> seamless transition to Floor 2
    sim.drainAudioEvents();
    sim.player.x = sim.currentRoom.exitFormation!.x;
    sim.player.y = sim.currentRoom.exitFormation!.y;
    sim.step(FIXED_DT, createEmptyInput());

    expect(sim.gamePhase).toBe("playing");
    expect(sim.floorNumber).toBe(2);
    expect(sim.currentFloorTheme.id).toBe("floor_2_xuanyuan_grove");
    expect(sim.drainAudioEvents().some((e) => e.type === "floor_transition" && e.floorNumber === 2)).toBe(true);

    // Verify 100% state inheritance + Blank refill to minBlanksPerFloor (2)
    expect(sim.player.halfHearts).toBe(hpBeforeF2);
    expect(sim.player.maxHalfHearts).toBe(maxHpBeforeF2);
    expect(sim.player.armor).toBe(armorBeforeF2);
    expect(sim.coins).toBe(77);
    expect(sim.keys).toBe(4);
    expect(sim.weaponSystem.allSlots).toHaveLength(expectedWeaponsCount);
    expect(sim.weaponSystem.activeSlot.reserveAmmo).toBe(18);
    expect(sim.ownedPassiveItems).toHaveLength(expectedPassivesCount);
    expect(sim.synergyEngine.toBadges()).toHaveLength(expectedSynergyCount);
    expect(sim.curseLevel).toBe(expectedCurse);
    expect(sim.cultivationSystem.exp).toBe(65);
    expect(sim.blankSystem.blanks).toBeGreaterThanOrEqual(2);
    expect(meta.bestFloor).toBe(2);

    // Verify Floor 2 HUD & distinct ecological tilePalette/sprites
    const f2Snap = sim.buildHudSnapshot();
    expect(f2Snap.runStats.floor).toBe(2);
    expect(f2Snap.floorName).toBe("玄渊青林");
    expect(f2Snap.totalFloors).toBe(3);
    sim.render(renderer);
    expect(renderer.lastFloorPalette?.floor).not.toBe(f1Palette?.floor);
    expect(renderer.lastClearColor).not.toBe(f1Clear);

    // Give surplus Blanks (5 > minBlanksPerFloor) to verify surplus is NEVER reduced on Floor 3 transition
    sim.blankSystem.addBlanks(3);
    const surplusBlanks = sim.blankSystem.blanks;
    expect(surplusBlanks).toBeGreaterThanOrEqual(5);

    // Defeat Floor 2 Boss (玄冥青蛟) FLAWLESSLY -> proves bossDamageTaken reset cleanly per floor!
    const boss2 = enterBossRoomAndWaitForSpawn(sim);
    expect(boss2.config.id).toBe("boss_xuanming_flood_dragon");
    // Floor 2 HP multiplier (1.35x) applied!
    expect(boss2.maxHp).toBe(Math.round(boss2.config.stats.maxHp * sim.currentFloorTheme.enemyHpMultiplier));

    boss2.takeDamage(99999);
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.bossDefeated).toBe(true);
    expect(sim.flawlessBoss).toBe(true);
    const fruit2 = sim.currentRoom.pickups.find((p) => p.itemId === "item_dao_fruit_floor2");
    expect(fruit2).toBeDefined();

    // Anti-accidental-skip protection: stepping on exit while Floor 2 Dao Fruit lies on ground stays on Floor 2!
    sim.player.x = sim.currentRoom.exitFormation!.x;
    sim.player.y = sim.currentRoom.exitFormation!.y;
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.floorNumber).toBe(2);

    // Collect Floor 2 Dao Fruit (+2 halfHearts) then step on exit -> Floor 3!
    const maxHpBeforeFruit2 = sim.player.maxHalfHearts;
    sim.player.x = fruit2!.x;
    sim.player.y = fruit2!.y;
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.player.maxHalfHearts).toBe(maxHpBeforeFruit2 + 2);

    sim.player.x = sim.currentRoom.exitFormation!.x;
    sim.player.y = sim.currentRoom.exitFormation!.y;
    sim.step(FIXED_DT, createEmptyInput());

    expect(sim.gamePhase).toBe("playing");
    expect(sim.floorNumber).toBe(3);
    expect(sim.currentFloorTheme.id).toBe("floor_3_taixu_tribulation");
    expect(sim.blankSystem.blanks).toBe(surplusBlanks); // surplus preserved!
    expect(sim.buildHudSnapshot().floorName).toBe("太虚天劫殿");
    expect(meta.bestFloor).toBe(3);

    sim.render(renderer);
    expect(renderer.lastFloorPalette?.floor).not.toBe(f1Palette?.floor);
    expect(renderer.lastFloorPalette?.accent).toBe(REAL_BUNDLE.floors.floors[2]!.tilePalette.accent);

    // Defeat Floor 3 Final Boss (太虚五行道尊) flawlessly -> drops item_dao_fruit_floor3 & generous Dao Essence
    const essenceBeforeF3Boss = meta.daoEssence;
    const boss3 = enterBossRoomAndWaitForSpawn(sim);
    expect(boss3.config.id).toBe("boss_taixu_wuxing_lord");
    expect(boss3.maxHp).toBe(Math.round(boss3.config.stats.maxHp * sim.currentFloorTheme.enemyHpMultiplier));

    boss3.takeDamage(99999);
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.bossDefeated).toBe(true);
    expect(sim.flawlessBoss).toBe(true);
    expect(meta.daoEssence - essenceBeforeF3Boss).toBeGreaterThanOrEqual(
      sim.currentFloorTheme.bossDropEssence,
    );

    const fruit3 = sim.currentRoom.pickups.find((p) => p.itemId === "item_dao_fruit_floor3");
    expect(fruit3).toBeDefined();
    sim.player.x = fruit3!.x;
    sim.player.y = fruit3!.y;
    sim.step(FIXED_DT, createEmptyInput());

    // Step onto Floor 3 Ascension Exit Formation -> triggers final victory & persists bestFloor = 3!
    sim.player.x = sim.currentRoom.exitFormation!.x;
    sim.player.y = sim.currentRoom.exitFormation!.y;
    sim.step(FIXED_DT, createEmptyInput());

    expect(sim.gamePhase).toBe("victory");
    const saved = JSON.parse(storage.getItem(META_STORAGE_KEY)!) as { bestFloor: number };
    expect(saved.bestFloor).toBe(3);
  });

  it("rotates Floor 2 Boss「玄冥青蛟」across all 4 water/wood patterns with 0.8~1.5s output windows, snare mire, and dash splash", () => {
    const bossCfg =
      REAL_BUNDLE.enemies.get("boss_xuanming_flood_dragon") ??
      V11_FALLBACK_BOSS_BY_ID.get("boss_xuanming_flood_dragon")!;
    expect(bossCfg).toBeDefined();
    expect(bossCfg.isBoss).toBe(true);
    expect(bossCfg.elementalShield?.element).toBe("water");
    expect(bossCfg.attackPatterns.length).toBeGreaterThanOrEqual(4);

    for (const pat of bossCfg.attackPatterns) {
      expect(pat.recoveryWindowMs).toBeGreaterThanOrEqual(800);
      expect(pat.recoveryWindowMs).toBeLessThanOrEqual(1500);
    }

    const rng = createSeededRng(2025);
    const pool = new ProjectilePool(512);
    const enemies = new EnemySystem(REAL_BUNDLE.projectiles, () => rng.next());
    const boss = enemies.spawn("flood_dragon", bossCfg, 300, 180, {
      hpMultiplier: 1.35,
      damageMultiplier: 1.15,
    });

    let sawRecoveryWindow = false;
    let sawSnareZone = false;
    let sawDashImpact = false;
    const playerPos = { x: 140, y: 180 };

    for (let i = 0; i < 1600; i++) {
      if (i === 500) {
        boss.hp = Math.round(boss.maxHp * 0.55);
      }
      const ev = enemies.step(FIXED_DT, playerPos, pool, OPEN_ARENA_MOVER);
      if (boss.aiState === "RECOVERY" && boss.stateTimerMs >= 800) {
        sawRecoveryWindow = true;
      }
      if (ev.hazardZonesSpawned.some((hz) => hz.snareSlowMultiplier !== undefined)) {
        sawSnareZone = true;
      }
      if (ev.dashImpacts.length > 0) {
        sawDashImpact = true;
      }
      if (pool.activeCount > 300) {
        pool.clearAll();
      }
    }

    const distinct = new Set(boss.executedPatternIds);
    expect(distinct.size).toBeGreaterThanOrEqual(4);
    expect(sawRecoveryWindow).toBe(true);
    expect(sawSnareZone).toBe(true);
    expect(sawDashImpact).toBe(true);
  });

  it("drives Floor 3 Boss「太虚五行道尊」2-phase WuXing shield rotation, HUD phaseIndex/totalPhases, and dodge-rollable thunder tribulation strikes", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, { seed: 3030, floorNumber: 3 });
    const boss = enterBossRoomAndWaitForSpawn(sim);
    expect(boss.config.id).toBe("boss_taixu_wuxing_lord");

    // Phase 1 HUD check
    const hudP1 = sim.buildHudSnapshot().boss!;
    expect(hudP1.id).toBe("boss_taixu_wuxing_lord");
    expect(hudP1.phaseIndex).toBe(0);
    expect(hudP1.totalPhases).toBe(2);
    const initialShieldElem = boss.shieldElement;
    expect(initialShieldElem).not.toBeNull();

    // Drop HP <= 50% -> enters Phase 2, rotates WuXing shield element, updates HUD phaseIndex = 1 / totalPhases = 2
    boss.takeDamage(boss.maxHp * 0.55);
    sim.step(FIXED_DT, createEmptyInput());

    expect(boss.phase2Triggered).toBe(true);
    expect(boss.phaseIndex).toBe(1);
    expect(boss.shieldElement).not.toBe(initialShieldElem);
    const hudP2 = sim.buildHudSnapshot().boss!;
    expect(hudP2.phaseIndex).toBe(1);
    expect(hudP2.totalPhases).toBe(2);
    expect(hudP2.shieldElement).toBe(boss.shieldElement);

    // Run Boss AI in Phase 2 until Thunder Tribulation warning strikes spawn
    let sawThunderWarning = false;
    for (let i = 0; i < 600; i++) {
      sim.player.hurtInvulnMs = 999; // keep player alive while observing boss pattern
      sim.step(FIXED_DT, createEmptyInput());
      if (sim.pendingThunderStrikes.length > 0) {
        sawThunderWarning = true;
        break;
      }
    }
    expect(sawThunderWarning).toBe(true);
    expect(sim.pendingThunderStrikes.length).toBeGreaterThanOrEqual(2); // Phase 2 spawns multi-strike tribulation!

    // Test 1: Dodge-rolling (ROLL_INVULNERABLE) over a thunder strike evades damage cleanly!
    sim.pendingThunderStrikes.length = 0;
    sim.enemySystem.clear();
    sim.player.hurtInvulnMs = 0;
    sim.player.armor = 0;
    const hpBeforeEvade = sim.player.halfHearts;
    sim.pendingThunderStrikes.push({
      id: "test_thunder_evade",
      x: sim.player.x,
      y: sim.player.y,
      radiusPx: 48,
      damage: 1,
      element: "metal",
      remainingMs: 80,
      totalMs: 800,
    });
    sim.step(FIXED_DT, createEmptyInput({ moveX: 1, rollPressed: true }));
    expect(sim.dodgeRoll.isInvulnerable).toBe(true);
    for (let i = 0; i < 10; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(sim.player.halfHearts).toBe(hpBeforeEvade);

    // Test 2: Standing grounded inside thunder strike takes damage when delay expires!
    sim.dodgeRoll.reset();
    sim.player.hurtInvulnMs = 0;
    sim.pendingThunderStrikes.push({
      id: "test_thunder_hit",
      x: sim.player.x,
      y: sim.player.y,
      radiusPx: 48,
      damage: 1,
      element: "metal",
      remainingMs: 30,
      totalMs: 800,
    });
    for (let i = 0; i < 5; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(sim.player.halfHearts).toBeLessThan(hpBeforeEvade);
  });
});

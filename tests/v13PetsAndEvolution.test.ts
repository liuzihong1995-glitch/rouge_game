import path from "node:path";
import { describe, expect, it } from "vitest";
import { META_STORAGE_KEY, type StorageLike } from "../src/engine/audio.js";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { MetaProgressionManager } from "../src/engine/metaProgression.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { NullRenderer } from "../src/engine/renderer/NullRenderer.js";
import { parseGameUrlParams } from "../src/engine/urlParams.js";
import { evaluatePetSynergy, isWuXingSameOrGenerating } from "../src/systems/petSystem.js";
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

function enterFirstCombatRoom(sim: FloorRunSimulation) {
  const combatRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "combat")!;
  sim.enterRoom(combatRoom.node.id);
  for (let i = 0; i < 8; i++) {
    sim.player.hurtInvulnMs = 9999;
    sim.step(FIXED_DT, createEmptyInput());
  }
  return combatRoom;
}

describe("V13-ENG-01: WuXing Spirit Pets, 3-Stage Evolution, Synergy & Hub Persistence", () => {
  it("persists unlockedPetIds & selectedPetId in rouge_game_meta_v1 while preserving all legacy fields, and supports Hub unlock/select callbacks", () => {
    const legacySave = {
      version: 1,
      daoEssence: 150,
      unlockedIds: ["meta_char_metal_sword", "meta_char_fire_talisman"],
      selectedCharacterId: "char_fire_talisman",
      totalRuns: 7,
      bestFloor: 3,
      endlessBestFloor: 6,
      dailyRecords: [
        {
          dateKey: "2026-12-30",
          characterId: "char_metal_sword",
          floorReached: 3,
          enemiesDefeated: 42,
          elapsedSec: 321.5,
          cleared: true,
        },
      ],
      audioMuted: true,
      autoAimEnabled: false,
      rescuedNpcIds: ["npc_alchemist_su"],
      selectedNpcBlessingId: "bless_su_elixir_ward",
      codex: { weapon: { wpn_qingfeng_sword: 4 } },
      achievementProgress: { enemies_defeated_total: 25 },
      claimedAchievementIds: ["ach_first_blood"],
      trueEndingClearedCount: 2,
    };

    const storage = createMemoryStorage({
      [META_STORAGE_KEY]: JSON.stringify(legacySave),
    });

    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      petsConfig: REAL_BUNDLE.pets,
      storage,
    });

    // Backward-compatible defaults: pet_metal_sword_spirit unlocked & selected
    expect(meta.unlockedPetIds).toContain("pet_metal_sword_spirit");
    expect(meta.selectedPetId).toBe("pet_metal_sword_spirit");

    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1301,
      startInHub: true,
      metaManager: meta,
    });

    const hubSnap = sim.buildHudSnapshot().hub!;
    expect(hubSnap.pets).toBeDefined();
    expect(hubSnap.pets!.length).toBeGreaterThanOrEqual(5);
    expect(hubSnap.selectedPetId).toBe("pet_metal_sword_spirit");

    // Cannot select locked pet before unlocking
    expect(sim.selectHubPet("pet_water_frost_turtle")).toBe(false);

    // Unlock pet_water_frost_turtle via daoEssence
    const turtleCfg = REAL_BUNDLE.pets.pets.find((p) => p.id === "pet_water_frost_turtle")!;
    const essenceBefore = meta.daoEssence;
    expect(sim.unlockHubPet("pet_water_frost_turtle")).toBe(true);
    expect(meta.daoEssence).toBe(essenceBefore - turtleCfg.costDaoEssence);
    expect(meta.isPetUnlocked("pet_water_frost_turtle")).toBe(true);
    expect(meta.codex.pet?.["pet_water_frost_turtle"]).toBeGreaterThanOrEqual(1);

    // Select newly unlocked pet & verify persistence preserves ALL legacy fields
    expect(sim.selectHubPet("pet_water_frost_turtle")).toBe(true);
    expect(sim.buildHudSnapshot().hub!.selectedPetId).toBe("pet_water_frost_turtle");

    const saved = JSON.parse(storage.getItem(META_STORAGE_KEY)!) as Record<string, unknown>;
    expect(saved.audioMuted).toBe(true);
    expect(saved.autoAimEnabled).toBe(false);
    expect(saved.bestFloor).toBe(3);
    expect(saved.endlessBestFloor).toBe(6);
    expect(saved.dailyRecords).toHaveLength(1);
    expect(saved.rescuedNpcIds).toEqual(["npc_alchemist_su"]);
    expect(saved.selectedNpcBlessingId).toBe("bless_su_elixir_ward");
    expect(saved.claimedAchievementIds).toEqual(["ach_first_blood"]);
    expect(saved.trueEndingClearedCount).toBe(2);
    expect((saved.unlockedPetIds as string[]).includes("pet_water_frost_turtle")).toBe(true);
    expect(saved.selectedPetId).toBe("pet_water_frost_turtle");

    // Unselecting pet (null) persists cleanly
    expect(sim.selectHubPet(null)).toBe(true);
    expect(meta.selectedPetId).toBeNull();
    const reloaded = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      petsConfig: REAL_BUNDLE.pets,
      storage,
    });
    expect(reloaded.selectedPetId).toBeNull();
    expect(reloaded.unlockedPetIds).toContain("pet_water_frost_turtle");
  });

  it("evaluates WuXing pet synergy (same-origin & mutual-generation), evolves stage 1 -> 2 -> 3 with shared EXP, updates Codex & pet_evolutions achievement", () => {
    expect(isWuXingSameOrGenerating("metal", "metal")).toBe(true);
    expect(isWuXingSameOrGenerating("metal", "water")).toBe(true); // metal generates water
    expect(isWuXingSameOrGenerating("earth", "metal")).toBe(true); // earth generates metal
    expect(isWuXingSameOrGenerating("metal", "wood")).toBe(false); // countering, not generating
    expect(isWuXingSameOrGenerating("metal", "fire")).toBe(false);

    expect(
      evaluatePetSynergy("wood", {
        spiritRoot: "metal",
        activeWeaponElement: "fire",
      }),
    ).toBe(true); // wood generates fire (active weapon)
    expect(
      evaluatePetSynergy("wood", {
        spiritRoot: "metal",
        activeWeaponElement: "metal",
      }),
    ).toBe(false);

    const storage = createMemoryStorage();
    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      petsConfig: REAL_BUNDLE.pets,
      storage,
    });

    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1302,
      characterId: "char_metal_sword",
      petId: "pet_wood_vine_sprite",
      startingWeaponIds: ["wpn_qingfeng_sword", "wpn_lihuo_fan"],
      metaManager: meta,
    });

    // Metal root + metal sword vs wood pet -> synergy inactive initially
    expect(sim.buildHudSnapshot().activePet).not.toBeNull();
    expect(sim.buildHudSnapshot().activePet!.stage).toBe(1);
    expect(sim.buildHudSnapshot().activePet!.synergyActive).toBe(false);
    // Automatically registered in Codex 'pet' category
    expect(meta.codex.pet?.["pet_wood_vine_sprite"]).toBeGreaterThanOrEqual(1);
    const hubCodex = meta.buildHubSnapshot(REAL_BUNDLE).codexEntries!;
    expect(
      hubCodex.some(
        (e) => e.category === "pet" && e.id === "pet_wood_vine_sprite" && e.discovered,
      ),
    ).toBe(true);

    // Switch main weapon to fire fan -> wood generates fire => synergyActive becomes true!
    expect(sim.selectWeaponSlot(1)).toBe(true);
    expect(sim.buildHudSnapshot().activePet!.synergyActive).toBe(true);

    // Stage 1 -> Stage 2 evolution via shared EXP
    const [t2, t3] = REAL_BUNDLE.pets.stageExpThresholds;
    sim.drainAudioEvents();
    sim.grantCultivationExp(t2);
    const snapS2 = sim.buildHudSnapshot().activePet!;
    expect(snapS2.stage).toBe(2);
    expect(snapS2.isMaxStage).toBe(false);
    expect(snapS2.nextStageExp).toBe(t3);
    expect(
      sim.drainAudioEvents().some((ev) => ev.type === "pet_evolve" && ev.stage === 2),
    ).toBe(true);
    expect(meta.achievementProgress["pet_evolutions"] ?? 0).toBe(0);

    // Close breakthrough if cultivation also crossed realm threshold
    if (sim.gamePhase === "breakthrough") {
      const choice = sim.buildHudSnapshot().breakthrough!.choices[0]!;
      sim.selectBreakthroughArt(choice.id);
    }

    // Stage 2 -> Stage 3 (Saint Beast) evolution -> increments pet_evolutions & unlocks ach_pet_saint_stage!
    sim.drainAudioEvents();
    sim.grantPetExp(t3 - t2);
    const snapS3 = sim.buildHudSnapshot().activePet!;
    expect(snapS3.stage).toBe(3);
    expect(snapS3.isMaxStage).toBe(true);
    expect(sim.currentBannerText).toContain("灵宠登圣");
    expect(
      sim.drainAudioEvents().some((ev) => ev.type === "pet_evolve" && ev.stage === 3),
    ).toBe(true);
    expect(meta.achievementProgress["pet_evolutions"]).toBe(1);

    const claim = meta.claimAchievement("ach_pet_saint_stage", REAL_BUNDLE.achievements);
    expect(claim.ok).toBe(true);
    expect(claim.rewardDaoEssence).toBeGreaterThan(0);

    // Headless rendering at Stage 3 with synergy aura does not throw
    const renderer = new NullRenderer(576, 384);
    expect(() => sim.render(renderer)).not.toThrow();
    expect(renderer.spritesDrawn.some((s) => s.spriteId === "spr_pet_wood_vine_sprite")).toBe(true);
  });

  it("executes all 5 frozen WuXing pet abilities deterministically (Sword Spirit, Vine Sprite, Frost Turtle, Fire Crow + char_fire_talisman coexistence, Stone Golem)", () => {
    // 1. pet_metal_sword_spirit: fast sword-qi assist + crit/shield break
    {
      const sim = new FloorRunSimulation(REAL_BUNDLE, {
        seed: 1310,
        petId: "pet_metal_sword_spirit",
        startPetExp: 400, // Stage 3 multi-blade
      });
      enterFirstCombatRoom(sim);
      const target = sim.enemySystem.allEnemies.find((e) => e.alive)!;
      for (const other of sim.enemySystem.allEnemies) {
        if (other !== target && other.alive) {
          other.hp = 9999;
          other.maxHp = 9999;
        }
      }
      target.x = sim.player.x + 56;
      target.y = sim.player.y;
      target.maxShieldHp = 30;
      target.shieldHp = 30;
      target.shieldElement = "wood"; // metal counters wood!
      target.hp = 120;
      const startHp = target.hp;
      const startShield = target.shieldHp;

      for (let i = 0; i < 100; i++) {
        sim.player.hurtInvulnMs = 9999;
        sim.step(FIXED_DT, createEmptyInput());
        if (target.shieldHp < startShield || target.hp < startHp) break;
      }
      expect(target.shieldHp < startShield || target.hp < startHp).toBe(true);
    }

    // 2. pet_wood_vine_sprite: periodic vine snare slow + room-clear heal/herb
    {
      const sim = new FloorRunSimulation(REAL_BUNDLE, {
        seed: 1311,
        petId: "pet_wood_vine_sprite",
        startPetExp: 400, // Stage 3 high heal chance
        startingWeaponIds: ["wpn_qingfeng_sword", "wpn_lihuo_fan"],
      });
      sim.selectWeaponSlot(1); // Activate wood->fire synergy (healChance * 1.2 >= 1.0!)
      const combatRoom = enterFirstCombatRoom(sim);
      const target = sim.enemySystem.allEnemies.find((e) => e.alive)!;
      target.x = sim.player.x + 42;
      target.y = sim.player.y;
      target.hp = 300;

      let sawSlow = false;
      for (let i = 0; i < 30; i++) {
        sim.player.hurtInvulnMs = 9999;
        sim.step(FIXED_DT, createEmptyInput());
        if (target.externalSlowMultiplier < 1) {
          sawSlow = true;
          break;
        }
      }
      expect(sawSlow).toBe(true);

      // Clear room with missing HP -> triggers wood room-clear heal!
      sim.player.halfHearts = Math.max(1, sim.player.maxHalfHearts - 2);
      const hpBeforeClear = sim.player.halfHearts;
      combatRoom.pendingSpawns.length = 0;
      combatRoom.nextWaveCursor = combatRoom.node.template.waves.length;
      for (const e of sim.enemySystem.allEnemies) {
        if (e.alive) e.takeDamage(99999);
      }
      sim.step(FIXED_DT, createEmptyInput());
      expect(combatRoom.cleared).toBe(true);
      expect(sim.player.halfHearts).toBeGreaterThan(hpBeforeClear);
    }

    // 3. pet_water_frost_turtle: blocks enemy projectiles on cooldown + frost slow pulse
    {
      const sim = new FloorRunSimulation(REAL_BUNDLE, {
        seed: 1312,
        petId: "pet_water_frost_turtle",
        startPetExp: 400,
      });
      enterFirstCombatRoom(sim);
      const target = sim.enemySystem.allEnemies.find((e) => e.alive)!;
      target.x = sim.player.x + 48;
      target.y = sim.player.y;
      target.hp = 300;

      // Spawn enemy bullet right on the orbiting turtle
      const enemyProjCfg = REAL_BUNDLE.projectiles.get("proj_enemy_wood_orb")!;
      const bullet = sim.projectilePool.acquire({
        config: enemyProjCfg,
        ownerId: target.id,
        x: sim.petSystem.x,
        y: sim.petSystem.y,
        angleRad: 0,
      })!;
      expect(bullet.active).toBe(true);

      sim.player.hurtInvulnMs = 9999;
      sim.step(FIXED_DT, createEmptyInput());
      expect(bullet.active).toBe(false); // Blocked & released by Frost Turtle!
      expect(sim.petSystem.blockCooldownRemainingMs).toBeGreaterThan(0);

      // Frost slow pulse slows nearby enemy
      expect(target.externalSlowMultiplier).toBeLessThan(1);
    }

    // 4. pet_fire_spirit_crow: homing ember + mimic alert + room-clear dig + coexists with char_fire_talisman's fireCrow!
    {
      const sim = new FloorRunSimulation(REAL_BUNDLE, {
        seed: 1313,
        characterId: "char_fire_talisman",
        petId: "pet_fire_spirit_crow",
        startPetExp: 400,
      });
      // Both character familiar fireCrow AND companion pet_fire_spirit_crow coexist cleanly!
      expect(sim.fireCrow).not.toBeNull();
      expect(sim.petSystem.activePet?.id).toBe("pet_fire_spirit_crow");

      const combatRoom = enterFirstCombatRoom(sim);
      // Spawn disguised mimic in the room -> alerted without conflict
      const mimicCfg = REAL_BUNDLE.enemies.get("enemy_chest_mimic")!;
      const mimic = sim.enemySystem.spawn(
        "test_mimic_crow",
        mimicCfg,
        sim.player.x + 80,
        sim.player.y,
      );
      expect(mimic.isMimicDisguised).toBe(true);

      const activeEnemy = sim.enemySystem.allEnemies.find((e) => e.alive && !e.isMimicDisguised)!;
      activeEnemy.x = sim.player.x + 90;
      activeEnemy.y = sim.player.y;
      activeEnemy.hp = 300;
      let firedHomingFeather = false;
      for (let i = 0; i < 30; i++) {
        sim.player.hurtInvulnMs = 9999;
        sim.step(FIXED_DT, createEmptyInput());
        const petProjs = sim.projectilePool
          .getActiveList()
          .filter((p) => p.ownerId === "pet" && p.homingStrengthDegPerSec > 0);
        if (petProjs.length > 0) {
          firedHomingFeather = true;
        }
      }
      expect(mimic.warnedByFamiliar).toBe(true);
      expect(firedHomingFeather).toBe(true);

      // Room clear spawns extra loot/spirit stones from Fire Crow pet
      const pickupsBefore = combatRoom.pickups.length;
      combatRoom.pendingSpawns.length = 0;
      combatRoom.nextWaveCursor = combatRoom.node.template.waves.length;
      for (const e of sim.enemySystem.allEnemies) {
        if (e.alive) e.takeDamage(99999);
      }
      sim.step(FIXED_DT, createEmptyInput());
      expect(combatRoom.cleared).toBe(true);
      expect(combatRoom.pickups.length).toBeGreaterThan(pickupsBefore);

      // Render both fireCrow and pet_fire_spirit_crow simultaneously without throwing
      const renderer = new NullRenderer(576, 384);
      expect(() => sim.render(renderer)).not.toThrow();
    }

    // 5. pet_earth_stone_golem: magnetizes scattered spirit stones + protective quake knockback
    {
      const sim = new FloorRunSimulation(REAL_BUNDLE, {
        seed: 1314,
        petId: "pet_earth_stone_golem",
        startPetExp: 400,
      });
      const combatRoom = enterFirstCombatRoom(sim);
      const target = sim.enemySystem.allEnemies.find((e) => e.alive)!;
      target.x = sim.player.x + 36;
      target.y = sim.player.y;
      target.hp = 300;

      // Drop a spirit stone 90px away (outside normal 16px pickup radius, inside Golem magnet radius)
      const coinsBefore = sim.coins;
      combatRoom.pickups.push({
        id: "test_magnet_stone",
        x: sim.player.x + 90,
        y: sim.player.y,
        itemId: "item_spirit_stone",
        weaponId: null,
        spriteId: "spr_item_spirit_stone",
        name: "下品灵石",
        amount: 7,
        pickupDelayMs: 0,
      });

      let knockedBack = false;
      for (let i = 0; i < 200; i++) {
        sim.player.hurtInvulnMs = 9999;
        sim.step(FIXED_DT, createEmptyInput());
        if (Math.hypot(target.knockbackVx, target.knockbackVy) > 5) {
          knockedBack = true;
        }
      }
      expect(knockedBack).toBe(true);
      expect(sim.coins).toBeGreaterThanOrEqual(coinsBefore + 7);
    }
  });

  it("parses v1.3.0 debug URL params (?pet=, ?petExp=, ?forge=1&allWeapons=1&skipHub=1) while keeping all existing params intact", () => {
    const p1 = parseGameUrlParams(
      "?pet=pet_water_frost_turtle&petExp=500&forge=1&allWeapons=1&skipHub=1&floor=2&mode=endless&seed=42&debug=1&encounter=1&exp=100",
    );
    expect(p1.petId).toBe("pet_water_frost_turtle");
    expect(p1.startPetExp).toBe(500);
    expect(p1.debugForge).toBe(true);
    expect(p1.allWeapons).toBe(true);
    expect(p1.skipHub).toBe(true);
    expect(p1.floorNumber).toBe(2);
    expect(p1.runMode).toBe("endless");
    expect(p1.seed).toBe(42);
    expect(p1.debug).toBe(true);
    expect(p1.debugEncounter).toBe(true);
    expect(p1.startExp).toBe(100);

    const pNone = parseGameUrlParams("?pet=none&mode=daily");
    expect(pNone.petId).toBeNull();
    expect(pNone.startPetExp).toBe(0);
    expect(pNone.runMode).toBe("daily");

    const pDefault = parseGameUrlParams("?mode=training");
    expect(pDefault.petId).toBeUndefined();
    expect(pDefault.startPetExp).toBe(0);
    expect(pDefault.runMode).toBe("training");
  });
});

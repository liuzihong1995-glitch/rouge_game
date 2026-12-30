import path from "node:path";
import { describe, expect, it } from "vitest";
import { META_STORAGE_KEY, type StorageLike } from "../src/engine/audio.js";
import { FIXED_DT } from "../src/engine/constants.js";
import type { GameDataBundle } from "../src/engine/dataLoader.js";
import { createEmptyInput } from "../src/engine/input.js";
import { MetaProgressionManager } from "../src/engine/metaProgression.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { NullRenderer } from "../src/engine/renderer/NullRenderer.js";
import { createSeededRng } from "../src/engine/rng.js";
import { parseGameUrlParams } from "../src/engine/urlParams.js";
import {
  V12_S2_FALLBACK_BOSS,
  V12_S2_FALLBACK_SECRET_FLOOR,
} from "../src/engine/v12FallbackData.js";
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

function enterBossRoomAndWait(sim: FloorRunSimulation) {
  const bossRoom = sim.rooms.get(sim.layout.bossRoomId)!;
  const dir = bossRoom.node.doors[0]!.direction;
  sim.enterRoom(sim.layout.bossRoomId, dir);
  for (let i = 0; i < 35; i++) {
    sim.player.hurtInvulnMs = 9999;
    sim.step(FIXED_DT, createEmptyInput());
  }
  return bossRoom;
}

function killAllEnemiesAndStep(sim: FloorRunSimulation): void {
  for (const e of sim.enemySystem.allEnemies) {
    if (e.alive) {
      e.takeDamage(999999);
    }
  }
  sim.step(FIXED_DT, createEmptyInput());
  if (sim.gamePhase === "breakthrough") {
    const choice = sim.buildHudSnapshot().breakthrough?.choices[0];
    if (choice) {
      sim.selectBreakthroughArt(choice.id);
    }
  }
}

function activateAnyRealSynergy(sim: FloorRunSimulation): void {
  const firstSyn = REAL_BUNDLE.synergies.synergies[0]!;
  for (const wid of firstSyn.requiredWeaponIds ?? []) {
    sim.grantWeaponById(wid);
  }
  for (const iid of firstSyn.requiredItemIds ?? []) {
    sim.grantItemById(iid, 1, true);
  }
  if (sim.synergyEngine.toBadges().length === 0 && (firstSyn.requiredTags?.length ?? 0) > 0) {
    const tagSet = new Set(firstSyn.requiredTags);
    for (const wpn of REAL_BUNDLE.weapons.values()) {
      if ((wpn.synergyTags ?? []).some((t) => tagSet.has(t))) {
        sim.grantWeaponById(wpn.id);
      }
    }
    for (const item of REAL_BUNDLE.items.values()) {
      if (item.itemType === "passive" && item.synergyTags.some((t) => tagSet.has(t))) {
        sim.grantItemById(item.id, 1, true);
      }
    }
  }
  expect(sim.synergyEngine.toBadges().length).toBeGreaterThanOrEqual(1);
}

describe("V12-ENG-03: Secret Floor 4 Resonance, Chaos Rift Dual-Exit, Build Inheritance & Mode Isolation", () => {
  it("gates Floor 3 chaos_rift strictly on resonance: does NOT open when none of Dao Fruit / Synergy / NPC Blessing is met, and opens when ANY ONE is met", () => {
    // 1. None of the 3 conditions met (damaged on Floor 3 Boss, no Dao Fruit, no Synergy, no NPC Blessing)
    const simNone = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1201,
      floorNumber: 3,
      runMode: "standard",
    });
    expect(simNone.synergyEngine.toBadges()).toHaveLength(0);
    expect(simNone.carriedNpcBlessingId).toBeNull();

    const bossRoomNone = enterBossRoomAndWait(simNone);
    simNone.player.hurtInvulnMs = 0;
    simNone.applyPlayerDamage(1); // void flawless Floor 3
    simNone.drainAudioEvents();
    killAllEnemiesAndStep(simNone);

    expect(bossRoomNone.cleared).toBe(true);
    expect(bossRoomNone.exitFormation!.active).toBe(true);
    expect(bossRoomNone.chaosRift?.active ?? false).toBe(false);
    expect(simNone.buildHudSnapshot().chaosRiftAvailable).toBe(false);
    expect(simNone.drainAudioEvents().some((e) => e.type === "chaos_rift_open")).toBe(false);

    // 2. Condition A: Owning any flawless Dao Fruit (item_dao_fruit_floor1), even when damaged on Floor 3 Boss
    const simFruit = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1202,
      floorNumber: 3,
      runMode: "standard",
    });
    simFruit.grantItemById("item_dao_fruit_floor1", 1, true);
    const bossRoomFruit = enterBossRoomAndWait(simFruit);
    simFruit.player.hurtInvulnMs = 0;
    simFruit.applyPlayerDamage(1);
    simFruit.drainAudioEvents();
    killAllEnemiesAndStep(simFruit);

    expect(bossRoomFruit.chaosRift?.active).toBe(true);
    expect(simFruit.buildHudSnapshot().chaosRiftAvailable).toBe(true);
    expect(simFruit.drainAudioEvents().some((e) => e.type === "chaos_rift_open")).toBe(true);
    expect(simFruit.currentBannerText).toContain("太初混沌裂隙");

    // 3. Condition B: Activated >= 1 weapon/item synergy (in daily mode too!)
    const simSynergy = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1203,
      floorNumber: 3,
      runMode: "daily",
      dailyDateKey: "2026-12-30",
    });
    activateAnyRealSynergy(simSynergy);
    const bossRoomSyn = enterBossRoomAndWait(simSynergy);
    simSynergy.player.hurtInvulnMs = 0;
    simSynergy.applyPlayerDamage(1);
    simSynergy.drainAudioEvents();
    killAllEnemiesAndStep(simSynergy);

    expect(bossRoomSyn.chaosRift?.active).toBe(true);
    expect(simSynergy.buildHudSnapshot().chaosRiftAvailable).toBe(true);
    expect(simSynergy.drainAudioEvents().some((e) => e.type === "chaos_rift_open")).toBe(true);

    // 4. Condition C: Carried rescued Sect NPC pre-run blessing (bless_su_elixir_ward)
    const storage = createMemoryStorage();
    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      storage,
    });
    meta.rescueNpc("npc_alchemist_su", REAL_BUNDLE.achievements);
    expect(meta.selectNpcBlessing("bless_su_elixir_ward", REAL_BUNDLE.encounters.hubNpcs)).toBe(true);

    const simBlessing = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1204,
      floorNumber: 3,
      runMode: "standard",
      metaManager: meta,
    });
    expect(simBlessing.carriedNpcBlessingId).toBe("bless_su_elixir_ward");
    const bossRoomBlessing = enterBossRoomAndWait(simBlessing);
    simBlessing.player.hurtInvulnMs = 0;
    simBlessing.applyPlayerDamage(1);
    simBlessing.drainAudioEvents();
    killAllEnemiesAndStep(simBlessing);

    expect(bossRoomBlessing.chaosRift?.active).toBe(true);
    expect(simBlessing.buildHudSnapshot().chaosRiftAvailable).toBe(true);
    expect(simBlessing.drainAudioEvents().some((e) => e.type === "chaos_rift_open")).toBe(true);
  });

  it("supports dual-exit choice: normal exit_formation settles standard 3-floor victory (trueEnding=false), while interacting with chaos_rift enters Secret Floor 4 with 100% build inheritance and Blank refill", () => {
    // Path 1: Normal Floor 3 exit_formation -> standard victory (trueEnding = false, secretFloorEntered = false)
    const simNormal = new FloorRunSimulation(REAL_BUNDLE, { seed: 1210, floorNumber: 3 });
    simNormal.grantItemById("item_dao_fruit_floor1", 1, true);
    const bossRoomNormal = enterBossRoomAndWait(simNormal);
    killAllEnemiesAndStep(simNormal);
    expect(simNormal.buildHudSnapshot().chaosRiftAvailable).toBe(true);

    // Collect dropped Floor 3 Dao Fruit then take normal exit_formation
    bossRoomNormal.pickups.length = 0;
    simNormal.player.x = bossRoomNormal.exitFormation!.x;
    simNormal.player.y = bossRoomNormal.exitFormation!.y;
    simNormal.step(FIXED_DT, createEmptyInput());

    const normalSnap = simNormal.buildHudSnapshot();
    expect(normalSnap.gamePhase).toBe("victory");
    expect(normalSnap.runStats.floor).toBe(3);
    expect(normalSnap.runStats.trueEnding).toBe(false);
    expect(normalSnap.runStats.secretFloorEntered).toBe(false);

    // Path 2: Interact with Chaos Rift -> Secret Floor 4「太初混沌渊」with full build inheritance
    const storage = createMemoryStorage();
    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      storage,
    });
    const simRift = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1211,
      floorNumber: 3,
      metaManager: meta,
    });

    // Mutate full run build: weapons, ammo, passives, Dao Fruit, coins, keys, HP/armor, exp, cultivation art, forge affix
    simRift.grantWeaponById("wpn_lihuo_fan");
    simRift.grantItemById("item_dao_fruit_floor1", 1, true);
    simRift.grantCultivationExp(70);
    const firstArtId = REAL_BUNDLE.cultivationArts.arts[0]!.id;
    simRift.grantCultivationArtDirectly(firstArtId);
    const activeWpnId = simRift.weaponSystem.activeSlot.config.id;
    const forgeBuild = simRift.spiritForgeSystem.getOrCreateBuild(activeWpnId);
    forgeBuild.infusedElement = "fire";
    const firstAffix = REAL_BUNDLE.forgeAffixes.affixes[0]!;
    forgeBuild.affixStacks.set(firstAffix.id, 1);
    simRift.coins = 135;
    simRift.keys = 5;
    simRift.player.halfHearts = 5;
    simRift.player.armor = 2;
    simRift.weaponSystem.activeSlot.reserveAmmo = 24;
    // Drain blanks to 0 -> must refill to minBlanksPerFloor (2) on entering Floor 4
    while (simRift.blankSystem.blanks > 0) {
      simRift.blankSystem.trigger({
        originX: simRift.player.x,
        originY: simRift.player.y,
        projectilePool: simRift.projectilePool,
        enemies: [],
      });
    }
    expect(simRift.blankSystem.blanks).toBe(0);

    const weaponsBefore = simRift.weaponSystem.allSlots.length;
    const passivesBefore = simRift.ownedPassiveItems.length;
    const maxHpBefore = simRift.player.maxHalfHearts;
    const expBefore = simRift.cultivationSystem.exp;

    const bossRoom3 = enterBossRoomAndWait(simRift);
    simRift.player.hurtInvulnMs = 0;
    simRift.applyPlayerDamage(1); // consumes 1 armor (2 -> 1), leaves floor3 bossDamageTaken > 0
    killAllEnemiesAndStep(simRift);

    const armorBeforeF4 = simRift.player.armor;
    const rift = bossRoom3.chaosRift!;
    expect(rift.active).toBe(true);
    // Clear separation between exit_formation and chaos_rift
    expect(Math.hypot(rift.x - bossRoom3.exitFormation!.x, rift.y - bossRoom3.exitFormation!.y)).toBeGreaterThanOrEqual(48);

    // Move near chaos_rift -> HUD pushes nearbyInteractable with kind: 'chaos_rift'
    simRift.player.x = rift.x;
    simRift.player.y = rift.y + 8;
    const hint = simRift.buildHudSnapshot().nearbyInteractable;
    expect(hint).not.toBeNull();
    expect(hint!.kind).toBe("chaos_rift");
    expect(hint!.label).toBe("踏入太初混沌裂隙");

    // Render Floor 3 Boss room with active Chaos Rift cleanly
    const renderer = new NullRenderer(576, 384);
    simRift.registerSprites(renderer);
    expect(() => simRift.render(renderer)).not.toThrow();
    expect(renderer.spritesDrawn.some((s) => s.spriteId === "spr_prop_chaos_rift")).toBe(true);

    // Press E -> seamlessly enters Secret Floor 4「太初混沌渊」
    simRift.drainAudioEvents();
    simRift.step(FIXED_DT, createEmptyInput({ interactPressed: true }));

    const f4Snap = simRift.buildHudSnapshot();
    expect(f4Snap.gamePhase).toBe("playing");
    expect(f4Snap.runStats.floor).toBe(4);
    expect(f4Snap.isSecretFloor).toBe(true);
    expect(f4Snap.runStats.secretFloorEntered).toBe(true);
    expect(f4Snap.runStats.trueEnding).toBe(false);
    expect(f4Snap.floorName).toBe("太初混沌渊");
    expect(simRift.currentFloorTheme.id).toBe("floor_4_taichu_chaos");
    expect(meta.bestFloor).toBeGreaterThanOrEqual(4);
    expect(simRift.drainAudioEvents().some((e) => e.type === "floor_transition" && e.floorNumber === 4)).toBe(true);

    // Verify 100% build inheritance + Blank refill
    expect(simRift.player.halfHearts).toBe(5);
    expect(simRift.player.maxHalfHearts).toBe(maxHpBefore);
    expect(simRift.player.armor).toBe(armorBeforeF4);
    expect(simRift.coins).toBe(135);
    expect(simRift.keys).toBe(5);
    expect(simRift.weaponSystem.allSlots).toHaveLength(weaponsBefore);
    expect(simRift.weaponSystem.activeSlot.reserveAmmo).toBe(24);
    expect(simRift.ownedPassiveItems).toHaveLength(passivesBefore);
    expect(simRift.cultivationSystem.exp).toBe(expBefore);
    expect(simRift.cultivationSystem.getArtStacks(firstArtId)).toBeGreaterThanOrEqual(1);
    expect(simRift.spiritForgeSystem.getWeaponInfusedElement(activeWpnId)).toBe("fire");
    expect(simRift.spiritForgeSystem.getWeaponAffixCount(activeWpnId)).toBeGreaterThanOrEqual(1);
    expect(simRift.blankSystem.blanks).toBeGreaterThanOrEqual(simRift.currentFloorTheme.minBlanksPerFloor);

    // Verify Floor 4 Boss room template and purple-gold chaos palette fallback render
    const bossRoom4 = simRift.rooms.get(simRift.layout.bossRoomId)!;
    expect(bossRoom4.node.template.id).toBe("room_boss_taichu_chaos_01");
    expect(bossRoom4.bossDamageTaken).toBe(0); // Reset independently from Floor 3!
    simRift.render(renderer);
    expect(renderer.lastFloorPalette?.floor).toBe(simRift.currentFloorTheme.tilePalette.floor);
    expect(renderer.lastFloorPalette?.accent).toBe(simRift.currentFloorTheme.tilePalette.accent);
  });

  it("supports ?floor=4&skipHub=1 direct jump to Secret Floor 4 while strictly isolating ?mode=endless&floor=4&skipHub=1 (1->2->3 endless loop + Double Boss)", () => {
    // 1. ?floor=4&skipHub=1 -> Secret Floor 4「太初混沌渊」
    const secretUrl = parseGameUrlParams("?floor=4&skipHub=1&seed=1220");
    expect(secretUrl.floorNumber).toBe(4);
    expect(secretUrl.skipHub).toBe(true);
    expect(secretUrl.runMode).toBe("standard");

    const secretSim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: secretUrl.seed,
      floorNumber: secretUrl.floorNumber,
      runMode: secretUrl.runMode,
      startInHub: !secretUrl.skipHub,
    });
    const secretSnap = secretSim.buildHudSnapshot();
    expect(secretSnap.gamePhase).toBe("playing");
    expect(secretSnap.isSecretFloor).toBe(true);
    expect(secretSnap.runStats.secretFloorEntered).toBe(true);
    expect(secretSnap.runStats.floor).toBe(4);
    expect(secretSim.currentFloorTheme.id).toBe("floor_4_taichu_chaos");
    expect(secretSim.rooms.get(secretSim.layout.bossRoomId)!.node.template.id).toBe(
      "room_boss_taichu_chaos_01",
    );

    // 2. ?mode=endless&floor=4&skipHub=1 -> Endless Floor 4 (Floor 1 theme + Double Boss, NOT Secret Floor 4!)
    // Also verify with a 4-floor bundle (simulating post-merge real data/floors.json with floor 4!)
    const fourFloorBundle: GameDataBundle = {
      ...REAL_BUNDLE,
      floors: {
        ...REAL_BUNDLE.floors,
        floors: [...REAL_BUNDLE.floors.floors, V12_S2_FALLBACK_SECRET_FLOOR],
      },
    };
    const endlessUrl = parseGameUrlParams("?mode=endless&floor=4&skipHub=1&seed=1221");
    expect(endlessUrl.floorNumber).toBe(4);
    expect(endlessUrl.runMode).toBe("endless");
    expect(endlessUrl.skipHub).toBe(true);

    const endlessSim = new FloorRunSimulation(fourFloorBundle, {
      seed: endlessUrl.seed,
      floorNumber: endlessUrl.floorNumber,
      runMode: endlessUrl.runMode,
      startInHub: !endlessUrl.skipHub,
    });
    const endlessSnap = endlessSim.buildHudSnapshot();
    expect(endlessSnap.runMode).toBe("endless");
    expect(endlessSnap.isSecretFloor).toBe(false);
    expect(endlessSnap.runStats.secretFloorEntered).toBe(false);
    expect(endlessSnap.runStats.floor).toBe(4);
    expect(endlessSim.currentFloorTheme.floorIndex).toBe(1); // Strictly wraps 1->2->3->1!

    enterBossRoomAndWait(endlessSim);
    expect(endlessSim.isCurrentFloorDoubleBoss).toBe(true);
    const endlessBosses = endlessSim.enemySystem.getAliveBosses();
    expect(endlessBosses).toHaveLength(2);
    expect(endlessBosses.every((b) => b.config.id !== "boss_taichu_chaos_sovereign")).toBe(true);

    // Endless Floor 3 clear must NOT open chaos_rift
    const endlessF3 = new FloorRunSimulation(fourFloorBundle, {
      seed: 1222,
      floorNumber: 3,
      runMode: "endless",
    });
    endlessF3.grantItemById("item_dao_fruit_floor1", 1, true);
    const endlessF3BossRoom = enterBossRoomAndWait(endlessF3);
    killAllEnemiesAndStep(endlessF3);
    expect(endlessF3BossRoom.chaosRift).toBeNull();
    expect(endlessF3.buildHudSnapshot().chaosRiftAvailable).toBe(false);
  });
});

describe("V12-ENG-04: 3-Phase Boss「太初混沌古尊」, Flawless Dao Fruit 4, True Ending & Meta Persistence", () => {
  it("drives boss_taichu_chaos_sovereign through all 3 phases (P1 100% -> P2 55% -> P3 25%) with phaseIndex 0/1/2, totalPhases=3, WuXing shield rotation, and 900~1400ms output windows", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1230,
      floorNumber: 4,
      runMode: "standard",
    });
    const renderer = new NullRenderer(576, 384);
    sim.registerSprites(renderer);

    enterBossRoomAndWait(sim);
    const boss = sim.enemySystem.getAliveBoss()!;
    expect(boss).toBeDefined();
    expect(boss.config.id).toBe("boss_taichu_chaos_sovereign");
    expect(boss.totalPhases).toBe(3);

    // Verify P1 (100% HP -> phaseIndex 0, totalPhases 3)
    const hudP1 = sim.buildHudSnapshot().boss!;
    expect(hudP1.id).toBe("boss_taichu_chaos_sovereign");
    expect(hudP1.phaseIndex).toBe(0);
    expect(hudP1.totalPhases).toBe(3);
    const p1ShieldElem = boss.shieldElement;
    expect(p1ShieldElem).not.toBeNull();
    expect(() => sim.render(renderer)).not.toThrow();

    // Explicitly lower HP to 55% (<= 66% & > 33%) -> P2「五行逆乱」
    boss.takeDamage(boss.maxHp * 0.45);
    sim.step(FIXED_DT, createEmptyInput());
    expect(boss.phase2Triggered).toBe(true);
    expect(boss.phase3Triggered).toBe(false);
    expect(boss.phaseIndex).toBe(1);
    const hudP2 = sim.buildHudSnapshot().boss!;
    expect(hudP2.phaseIndex).toBe(1);
    expect(hudP2.totalPhases).toBe(3);
    expect(boss.shieldElement).not.toBe(p1ShieldElem);
    expect(hudP2.shieldElement).toBe(boss.shieldElement);
    expect(sim.currentBannerText).toContain("五行逆乱");

    // Step AI in P2 to verify periodic WuXing shield rotation & fair output windows
    const observedShieldElements = new Set<string>();
    if (boss.shieldElement) observedShieldElements.add(boss.shieldElement);
    let sawP2Recovery = false;
    for (let i = 0; i < 900; i++) {
      sim.player.hurtInvulnMs = 9999;
      sim.step(FIXED_DT, createEmptyInput());
      if (boss.shieldElement) observedShieldElements.add(boss.shieldElement);
      if (boss.aiState === "RECOVERY" && boss.stateTimerMs >= 850 && boss.stateTimerMs <= 1400) {
        sawP2Recovery = true;
      }
      if (observedShieldElements.size >= 3 && sawP2Recovery) {
        break;
      }
    }
    expect(observedShieldElements.size).toBeGreaterThanOrEqual(2);
    expect(sawP2Recovery).toBe(true);

    // Explicitly lower HP to 25% (<= 33%) -> P3「寂灭天劫」
    const targetP3Hp = Math.round(boss.maxHp * 0.25);
    if (boss.hp > targetP3Hp) {
      boss.takeDamage(boss.hp - targetP3Hp);
    }
    sim.step(FIXED_DT, createEmptyInput());
    expect(boss.phase3Triggered).toBe(true);
    expect(boss.phaseIndex).toBe(2);
    const hudP3 = sim.buildHudSnapshot().boss!;
    expect(hudP3.phaseIndex).toBe(2);
    expect(hudP3.totalPhases).toBe(3);
    expect(sim.currentBannerText).toContain("寂灭天劫");
    expect(() => sim.render(renderer)).not.toThrow();

    // Verify P3 executes patterns with fair 900~1400ms output window using standalone EnemySystem
    const bossCfg = REAL_BUNDLE.enemies.get("boss_taichu_chaos_sovereign") ?? V12_S2_FALLBACK_BOSS;
    const rng = createSeededRng(4040);
    const pool = new ProjectilePool(1024);
    const enemies = new EnemySystem(REAL_BUNDLE.projectiles, () => rng.next());
    const isolatedBoss = enemies.spawn("chaos_boss", bossCfg, 300, 180);
    isolatedBoss.takeDamage(isolatedBoss.maxHp * 0.75); // 25% HP -> P3
    expect(isolatedBoss.phaseIndex).toBe(2);

    let sawP3RecoveryWindow = false;
    let sawP3Bullets = false;
    for (let i = 0; i < 600; i++) {
      enemies.step(FIXED_DT, { x: 140, y: 180 }, pool, OPEN_ARENA_MOVER);
      if (pool.activeCount > 0) {
        sawP3Bullets = true;
      }
      if (
        isolatedBoss.aiState === "RECOVERY" &&
        isolatedBoss.stateTimerMs >= 850 &&
        isolatedBoss.stateTimerMs <= 1400
      ) {
        sawP3RecoveryWindow = true;
      }
      if (pool.activeCount > 500) {
        pool.clearAll();
      }
    }
    expect(sawP3Bullets).toBe(true);
    expect(sawP3RecoveryWindow).toBe(true);
  });

  it("drops item_dao_fruit_floor4 only on flawless Chaos Boss kill with anti-accidental-exit protection, and skips it when damaged", () => {
    // Case 1: Flawless kill -> drops item_dao_fruit_floor4 + protects exit formation until picked up
    const flawlessSim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1240,
      floorNumber: 4,
      runMode: "standard",
    });
    const bossRoom = enterBossRoomAndWait(flawlessSim);
    expect(bossRoom.bossDamageTaken).toBe(0);
    killAllEnemiesAndStep(flawlessSim);

    expect(flawlessSim.bossDefeated).toBe(true);
    expect(flawlessSim.flawlessBoss).toBe(true);
    const fruit4 = bossRoom.pickups.find((p) => p.itemId === "item_dao_fruit_floor4");
    expect(fruit4).toBeDefined();

    // Anti-accidental exit protection: stepping onto exit while item_dao_fruit_floor4 is on floor stays in playing!
    flawlessSim.player.x = bossRoom.exitFormation!.x;
    flawlessSim.player.y = bossRoom.exitFormation!.y;
    flawlessSim.step(FIXED_DT, createEmptyInput());
    expect(flawlessSim.gamePhase).toBe("playing");

    // Pick up item_dao_fruit_floor4 -> applies permanent maxHalfHearts bonus
    const maxHpBefore = flawlessSim.player.maxHalfHearts;
    flawlessSim.player.x = fruit4!.x;
    flawlessSim.player.y = fruit4!.y;
    flawlessSim.step(FIXED_DT, createEmptyInput());
    expect(flawlessSim.player.maxHalfHearts).toBe(maxHpBefore + 2);
    expect(flawlessSim.ownedPassiveItems.some((it) => it.id === "item_dao_fruit_floor4")).toBe(true);

    // Case 2: Damaged kill -> does NOT drop item_dao_fruit_floor4 and does NOT advance chaos_boss_flawless
    const damagedMeta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      storage: createMemoryStorage(),
    });
    const damagedSim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1241,
      floorNumber: 4,
      runMode: "standard",
      metaManager: damagedMeta,
    });
    const damagedBossRoom = enterBossRoomAndWait(damagedSim);
    damagedSim.player.hurtInvulnMs = 0;
    damagedSim.applyPlayerDamage(1);
    expect(damagedBossRoom.bossDamageTaken).toBeGreaterThan(0);
    killAllEnemiesAndStep(damagedSim);

    expect(damagedSim.flawlessBoss).toBe(false);
    expect(damagedBossRoom.pickups.some((p) => p.itemId === "item_dao_fruit_floor4")).toBe(false);
    expect(damagedMeta.achievementProgress["chaos_boss_flawless"] ?? 0).toBe(0);
  });

  it("settles True Ending victory, increments persisted trueEndingClearedCount while preserving all legacy meta fields, records Chaos Boss in Codex, and unlocks/claims both ultimate hidden achievements", () => {
    const legacyDailyRecord = {
      dateKey: "2026-12-29",
      characterId: "char_metal_sword",
      floorReached: 3,
      enemiesDefeated: 42,
      elapsedSec: 210.5,
      cleared: true,
    };
    const storage = createMemoryStorage({
      [META_STORAGE_KEY]: JSON.stringify({
        version: 1,
        daoEssence: 80,
        unlockedIds: ["meta_char_metal_sword"],
        selectedCharacterId: "char_metal_sword",
        totalRuns: 6,
        bestFloor: 3,
        audioMuted: true,
        autoAimEnabled: false,
        endlessBestFloor: 5,
        dailyRecords: [legacyDailyRecord],
        rescuedNpcIds: ["npc_alchemist_su"],
        selectedNpcBlessingId: "bless_su_elixir_ward",
        codex: {
          weapon: { wpn_qingfeng_sword: 3 },
          enemy: { enemy_wood_puppet: 10 },
          boss: { boss_chisha_demon: 2 },
          synergy: {},
          art: {},
          anomaly: {},
        },
        achievementProgress: { bosses_defeated_total: 2 },
        claimedAchievementIds: ["ach_first_boss_kill"],
      }),
    });

    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      storage,
    });
    expect(meta.trueEndingClearedCount).toBe(0);

    // Run 1: Flawless Secret Floor 4 Clear -> True Ending Victory!
    const sim1 = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1250,
      floorNumber: 4,
      runMode: "standard",
      metaManager: meta,
    });
    const bossRoom1 = enterBossRoomAndWait(sim1);
    sim1.drainAudioEvents();
    killAllEnemiesAndStep(sim1);

    const bossKillAudio = sim1.drainAudioEvents();
    expect(bossKillAudio.some((e) => e.type === "achievement_unlock")).toBe(true);
    expect(meta.codex.boss?.["boss_taichu_chaos_sovereign"]).toBeGreaterThanOrEqual(1);
    expect(meta.achievementProgress["chaos_boss_flawless"]).toBe(1);

    // Collect Floor 4 Dao Fruit & step onto Taichu Ascension Formation
    const fruit4 = bossRoom1.pickups.find((p) => p.itemId === "item_dao_fruit_floor4")!;
    expect(fruit4).toBeDefined();
    sim1.player.x = fruit4.x;
    sim1.player.y = fruit4.y;
    sim1.step(FIXED_DT, createEmptyInput());

    sim1.drainAudioEvents();
    sim1.player.x = bossRoom1.exitFormation!.x;
    sim1.player.y = bossRoom1.exitFormation!.y;
    sim1.step(FIXED_DT, createEmptyInput());

    const winSnap = sim1.buildHudSnapshot();
    expect(winSnap.gamePhase).toBe("victory");
    expect(winSnap.runStats.trueEnding).toBe(true);
    expect(winSnap.runStats.secretFloorEntered).toBe(true);
    expect(winSnap.runStats.floor).toBe(4);
    expect(winSnap.runStats.flawlessBoss).toBe(true);

    const victoryAudio = sim1.drainAudioEvents();
    expect(victoryAudio.some((e) => e.type === "true_ending_victory")).toBe(true);
    expect(victoryAudio.some((e) => e.type === "achievement_unlock")).toBe(true);

    expect(meta.trueEndingClearedCount).toBe(1);
    expect(meta.bestFloor).toBe(4);
    expect(meta.achievementProgress["true_endings_cleared"]).toBe(1);

    // Return to Hub -> verify HubStateSnapshot.trueEndingClearedCount, Codex entry, and claiming both ultimate achievements
    sim1.returnToHub();
    const hubSnap = sim1.buildHudSnapshot().hub!;
    expect(hubSnap.trueEndingClearedCount).toBe(1);
    expect(
      hubSnap.codexEntries!.some(
        (e) => e.category === "boss" && e.id === "boss_taichu_chaos_sovereign" && e.discovered,
      ),
    ).toBe(true);

    const trueEndingAch = hubSnap.achievements!.find((a) => a.id === "ach_true_ending_clear")!;
    const chaosFlawlessAch = hubSnap.achievements!.find((a) => a.id === "ach_chaos_boss_flawless")!;
    expect(trueEndingAch).toBeDefined();
    expect(trueEndingAch.unlocked).toBe(true);
    expect(trueEndingAch.claimed).toBe(false);
    expect(chaosFlawlessAch).toBeDefined();
    expect(chaosFlawlessAch.unlocked).toBe(true);
    expect(chaosFlawlessAch.claimed).toBe(false);

    const essenceBeforeClaims = meta.daoEssence;
    expect(sim1.claimAchievement("ach_true_ending_clear")).toBe(true);
    expect(sim1.claimAchievement("ach_chaos_boss_flawless")).toBe(true);
    expect(meta.daoEssence).toBe(
      essenceBeforeClaims + trueEndingAch.rewardDaoEssence + chaosFlawlessAch.rewardDaoEssence,
    );
    // Cannot double-claim
    expect(sim1.claimAchievement("ach_true_ending_clear")).toBe(false);

    // Run 2: Game Over on Secret Floor 4 -> secretFloorEntered=true, trueEnding=false, count unchanged!
    const simDie = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1251,
      floorNumber: 4,
      runMode: "standard",
      metaManager: meta,
    });
    simDie.player.armor = 0;
    simDie.player.halfHearts = 1;
    simDie.applyPlayerDamage(1);
    const dieSnap = simDie.buildHudSnapshot();
    expect(dieSnap.gamePhase).toBe("gameover");
    expect(dieSnap.runStats.secretFloorEntered).toBe(true);
    expect(dieSnap.runStats.trueEnding).toBe(false);
    expect(meta.trueEndingClearedCount).toBe(1);

    // Run 3: Second True Ending Clear -> trueEndingClearedCount increments to 2!
    const sim2 = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1252,
      floorNumber: 4,
      runMode: "standard",
      metaManager: meta,
    });
    const bossRoom2 = enterBossRoomAndWait(sim2);
    killAllEnemiesAndStep(sim2);
    bossRoom2.pickups.length = 0;
    sim2.player.x = bossRoom2.exitFormation!.x;
    sim2.player.y = bossRoom2.exitFormation!.y;
    sim2.step(FIXED_DT, createEmptyInput());
    expect(sim2.gamePhase).toBe("victory");
    expect(meta.trueEndingClearedCount).toBe(2);

    // Reload MetaProgressionManager from storage -> verifies persistence & 100% preservation of all legacy fields!
    const reloaded = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      storage,
    });
    expect(reloaded.trueEndingClearedCount).toBe(2);
    expect(reloaded.audioMuted).toBe(true);
    expect(reloaded.autoAimEnabled).toBe(false);
    expect(reloaded.bestFloor).toBe(4);
    expect(reloaded.endlessBestFloor).toBe(5);
    expect(reloaded.dailyRecords).toEqual([legacyDailyRecord]);
    expect(reloaded.rescuedNpcIds).toEqual(["npc_alchemist_su"]);
    expect(reloaded.selectedNpcBlessingId).toBe("bless_su_elixir_ward");
    expect(reloaded.codex.boss?.["boss_taichu_chaos_sovereign"]).toBeGreaterThanOrEqual(2);
    expect(reloaded.claimedAchievementIds).toEqual(
      expect.arrayContaining([
        "ach_first_boss_kill",
        "ach_true_ending_clear",
        "ach_chaos_boss_flawless",
      ]),
    );
  });
});

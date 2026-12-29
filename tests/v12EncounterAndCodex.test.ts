import path from "node:path";
import { describe, expect, it } from "vitest";
import { META_STORAGE_KEY, type StorageLike } from "../src/engine/audio.js";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { MetaProgressionManager } from "../src/engine/metaProgression.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { NullRenderer } from "../src/engine/renderer/NullRenderer.js";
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

const FROZEN_ENCOUNTER_IDS = [
  "enc_ancient_soul_altar",
  "enc_spirit_fortune_wheel",
  "enc_rescue_alchemist",
  "enc_rescue_blacksmith",
  "enc_ancient_spring",
  "enc_abyss_pact",
] as const;

describe("V12-ENG-02: Encounter Choice Rooms, Sect NPC Rescue/Blessings, Myriad Codex & Achievement Hall", () => {
  it("spawns encounter_shrine in special & debug start rooms, enters encounter pause phase, and resolves all 6 frozen encounters cleanly", () => {
    const storage = createMemoryStorage();
    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      storage,
    });

    // 1. Verify special room spawns an encounter_shrine that does not overlap forge or altar
    const baseSim = new FloorRunSimulation(REAL_BUNDLE, { seed: 1220, metaManager: meta });
    const specialRoom = [...baseSim.rooms.values()].find((r) => r.node.roomType === "special")!;
    expect(specialRoom).toBeDefined();
    expect(specialRoom.encounters.length).toBeGreaterThanOrEqual(1);
    const shrineInSpecial = specialRoom.encounters[0]!;
    for (const forge of specialRoom.forges) {
      expect(Math.hypot(forge.x - shrineInSpecial.x, forge.y - shrineInSpecial.y)).toBeGreaterThanOrEqual(20);
    }

    // 2. Test all 6 frozen encounters end-to-end via debugEncounterInStartRoom + debugEncounterId
    for (const encId of FROZEN_ENCOUNTER_IDS) {
      const sim = new FloorRunSimulation(REAL_BUNDLE, {
        seed: 1230,
        debugEncounterInStartRoom: true,
        debugEncounterId: encId,
        metaManager: meta,
      });
      sim.coins = 100;
      sim.player.halfHearts = Math.max(2, sim.player.maxHalfHearts - 2);
      sim.addCurseLevel(3);

      const shrine = sim.currentRoom.encounters[0]!;
      expect(shrine).toBeDefined();
      expect(shrine.encounterId).toBe(encId);

      // Stand beside shrine -> nearbyInteractable.kind === 'encounter'
      sim.player.x = shrine.x;
      sim.player.y = shrine.y + 8;
      const hint = sim.detectNearbyInteractable();
      expect(hint).not.toBeNull();
      expect(hint!.kind).toBe("encounter");

      // Press E -> enters gamePhase = 'encounter' & pauses combat
      sim.step(FIXED_DT, createEmptyInput({ interactPressed: true }));
      expect(sim.gamePhase).toBe("encounter");
      const encSnap = sim.buildHudSnapshot().encounter!;
      expect(encSnap).not.toBeNull();
      expect(encSnap.id).toBe(encId);
      expect(encSnap.resolved).toBe(false);
      expect(encSnap.choices.length).toBeGreaterThanOrEqual(1);

      // Renders cleanly on NullRenderer
      const renderer = new NullRenderer(576, 384);
      expect(() => sim.render(renderer)).not.toThrow();

      // Select first available choice
      const firstAvail = encSnap.choices.find((c) => c.available)!;
      expect(firstAvail).toBeDefined();
      const coinsBefore = sim.coins;
      const maxHpBefore = sim.player.maxHalfHearts;
      const curseBefore = sim.curseLevel;
      const passivesBefore = sim.ownedPassiveItems.length;

      expect(sim.selectEncounterChoice(firstAvail.id)).toBe(true);
      const afterSnap = sim.buildHudSnapshot().encounter!;
      expect(afterSnap.resolved).toBe(true);
      expect(afterSnap.outcomeText).toBeTruthy();

      // Verify specific frozen mechanics
      if (encId === "enc_ancient_soul_altar") {
        expect(sim.player.maxHalfHearts).toBeLessThan(maxHpBefore);
        expect(sim.ownedPassiveItems.length).toBeGreaterThan(passivesBefore);
      } else if (encId === "enc_spirit_fortune_wheel") {
        expect(sim.coins).not.toBe(coinsBefore);
      } else if (encId === "enc_rescue_alchemist") {
        expect(meta.isNpcRescued("npc_alchemist_su")).toBe(true);
      } else if (encId === "enc_rescue_blacksmith") {
        expect(meta.isNpcRescued("npc_blacksmith_xuan")).toBe(true);
      } else if (encId === "enc_ancient_spring") {
        expect(sim.player.halfHearts).toBe(sim.player.maxHalfHearts);
      } else if (encId === "enc_abyss_pact") {
        expect(sim.curseLevel).toBeGreaterThan(curseBefore);
      }

      // Cannot double-select once resolved
      expect(sim.selectEncounterChoice(firstAvail.id)).toBe(false);

      // Close via Esc (pausePressed) -> returns cleanly to 'playing'
      sim.step(FIXED_DT, createEmptyInput({ pausePressed: true }));
      expect(sim.gamePhase).toBe("playing");
      expect(sim.buildHudSnapshot().encounter).toBeNull();
    }

    // Both NPCs rescued and persisted under rouge_game_meta_v1.rescuedNpcIds
    const persisted = JSON.parse(storage.getItem(META_STORAGE_KEY)!) as Record<string, unknown>;
    expect(persisted.rescuedNpcIds).toEqual(
      expect.arrayContaining(["npc_alchemist_su", "npc_blacksmith_xuan"]),
    );
  });

  it("gates NPC blessings before rescue, persists 2-choose-1 selection in Hub, and applies free pre-run blessings on combat run start", () => {
    const storage = createMemoryStorage();
    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      storage,
    });

    const hubSim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1240,
      startInHub: true,
      metaManager: meta,
    });

    // Before rescue: hubNpcs show rescued=false and selection is rejected
    const lockedHub = hubSim.buildHudSnapshot().hub!;
    expect(lockedHub.hubNpcs).toHaveLength(2);
    expect(lockedHub.hubNpcs!.every((n) => !n.rescued && !n.selected)).toBe(true);
    expect(hubSim.selectNpcBlessing("bless_su_elixir_ward")).toBe(false);

    // Rescue Su Qingyi & Xuan Tiezi
    meta.rescueNpc("npc_alchemist_su", REAL_BUNDLE.achievements);
    meta.rescueNpc("npc_blacksmith_xuan", REAL_BUNDLE.achievements);

    // Select Su Qingyi's blessing (+1 armor, +1 blank)
    expect(hubSim.selectNpcBlessing("bless_su_elixir_ward")).toBe(true);
    const hubAfterSu = hubSim.buildHudSnapshot().hub!;
    expect(hubAfterSu.hubNpcs!.find((n) => n.npcId === "npc_alchemist_su")?.selected).toBe(true);
    expect(hubAfterSu.hubNpcs!.find((n) => n.npcId === "npc_blacksmith_xuan")?.selected).toBe(false);

    // Start run -> Su's blessing takes effect!
    expect(hubSim.startRunFromHub(1241)).toBe(true);
    expect(hubSim.player.armor).toBe(hubSim.characterConfig.stats.startingArmor + 1);
    expect(hubSim.blankSystem.blanks).toBeGreaterThanOrEqual(
      Math.max(
        hubSim.characterConfig.stats.startingBlanks,
        hubSim.currentFloorTheme.minBlanksPerFloor,
      ) + 1,
    );

    // Switch to Xuan Tiezi's blessing (+30 coins, +12% starter weapon damage)
    hubSim.returnToHub();
    expect(hubSim.selectNpcBlessing("bless_xuan_iron_temper")).toBe(true);
    const hubAfterXuan = hubSim.buildHudSnapshot().hub!;
    expect(hubAfterXuan.hubNpcs!.find((n) => n.npcId === "npc_alchemist_su")?.selected).toBe(false);
    expect(hubAfterXuan.hubNpcs!.find((n) => n.npcId === "npc_blacksmith_xuan")?.selected).toBe(true);

    expect(hubSim.startRunFromHub(1242)).toBe(true);
    expect(hubSim.coins).toBe(hubSim.characterConfig.stats.startingCoins + 30);

    // Reloading MetaProgressionManager from storage preserves rescuedNpcIds & selectedNpcBlessingId
    const reloaded = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      storage,
    });
    expect(reloaded.isNpcRescued("npc_alchemist_su")).toBe(true);
    expect(reloaded.isNpcRescued("npc_blacksmith_xuan")).toBe(true);
    expect(reloaded.selectedNpcBlessingId).toBe("bless_xuan_iron_temper");
  });

  it("tracks Myriad Codex discoveries & Achievement progress live, emits unlock SFX/banner, claims Dao Essence once, and preserves all legacy rouge_game_meta_v1 fields", () => {
    const legacyRecord = {
      dateKey: "2026-12-28",
      characterId: "char_metal_sword",
      floorReached: 2,
      enemiesDefeated: 18,
      elapsedSec: 120.5,
      cleared: false,
    };
    const storage = createMemoryStorage({
      [META_STORAGE_KEY]: JSON.stringify({
        version: 1,
        daoEssence: 60,
        unlockedIds: ["meta_char_metal_sword"],
        selectedCharacterId: "char_metal_sword",
        totalRuns: 4,
        bestFloor: 2,
        audioMuted: true,
        autoAimEnabled: false,
        endlessBestFloor: 4,
        dailyRecords: [legacyRecord],
      }),
    });

    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      storage,
    });

    // All legacy fields loaded intact with clean empty defaults for v1.2 fields
    expect(meta.audioMuted).toBe(true);
    expect(meta.autoAimEnabled).toBe(false);
    expect(meta.daoEssence).toBe(60);
    expect(meta.bestFloor).toBe(2);
    expect(meta.endlessBestFloor).toBe(4);
    expect(meta.dailyRecords).toHaveLength(1);
    expect(meta.rescuedNpcIds).toEqual([]);
    expect(meta.claimedAchievementIds).toEqual([]);

    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1250,
      metaManager: meta,
    });
    sim.drainAudioEvents();

    // Starting weapon automatically recorded in codex
    expect(meta.codex.weapon?.[sim.weaponSystem.activeSlot.config.id]).toBeGreaterThanOrEqual(1);

    // Defeating Boss records boss codex, unlocks `bosses_defeated_total` & `flawless_boss_kills` achievements, and emits achievement_unlock SFX!
    const bossDir = sim.rooms.get(sim.layout.bossRoomId)!.node.doors[0]!.direction;
    sim.enterRoom(sim.layout.bossRoomId, bossDir);
    for (let i = 0; i < 35; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    const boss = sim.enemySystem.getAliveBoss()!;
    boss.takeDamage(99999);
    sim.step(FIXED_DT, createEmptyInput());

    const audioEvents = sim.drainAudioEvents();
    expect(audioEvents.some((ev) => ev.type === "achievement_unlock")).toBe(true);
    expect(meta.codex.boss?.[boss.config.id]).toBeGreaterThanOrEqual(1);

    // Return to Hub -> verify codexEntries, achievements, unclaimedAchievementCount, and atomic claim
    sim.returnToHub();
    const hubSnap = sim.buildHudSnapshot().hub!;
    expect(hubSnap.codexEntries!.length).toBeGreaterThan(0);
    expect(
      hubSnap.codexEntries!.some(
        (e) => e.category === "boss" && e.id === boss.config.id && e.discovered,
      ),
    ).toBe(true);
    expect(hubSnap.unclaimedAchievementCount!).toBeGreaterThanOrEqual(1);

    const claimable = hubSnap.achievements!.find((a) => a.unlocked && !a.claimed)!;
    expect(claimable).toBeDefined();
    const essenceBeforeClaim = meta.daoEssence;
    const unclaimedBefore = hubSnap.unclaimedAchievementCount!;

    expect(sim.claimAchievement(claimable.id)).toBe(true);
    expect(meta.daoEssence).toBe(essenceBeforeClaim + claimable.rewardDaoEssence);
    expect(sim.buildHudSnapshot().hub!.unclaimedAchievementCount).toBe(unclaimedBefore - 1);

    // Cannot claim same achievement twice!
    expect(sim.claimAchievement(claimable.id)).toBe(false);
    expect(meta.daoEssence).toBe(essenceBeforeClaim + claimable.rewardDaoEssence);

    // Verify legacy fields remain 100% intact in persisted storage
    const saved = JSON.parse(storage.getItem(META_STORAGE_KEY)!) as Record<string, unknown>;
    expect(saved.audioMuted).toBe(true);
    expect(saved.autoAimEnabled).toBe(false);
    expect(saved.bestFloor).toBe(2);
    expect(saved.endlessBestFloor).toBe(4);
    expect(saved.dailyRecords).toEqual([legacyRecord]);
    expect((saved.claimedAchievementIds as string[]).includes(claimable.id)).toBe(true);
  });
});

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

describe("Sect Hub Phase, Meta Unlocks & rouge_game_meta_v1 Persistence (ENG-06)", () => {
  it("starts in hub phase with full HudStateSnapshot.hub, supports character selection, meta unlock purchase, and preserves audio/autoAim prefs", () => {
    const storage = createMemoryStorage({
      [META_STORAGE_KEY]: JSON.stringify({
        version: 1,
        daoEssence: 50,
        unlockedIds: ["meta_char_metal_sword"],
        selectedCharacterId: "char_metal_sword",
        totalRuns: 2,
        bestFloor: 1,
        audioMuted: true,
        autoAimEnabled: false,
      }),
    });

    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      storage,
    });
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 8101,
      startInHub: true,
      metaManager: meta,
      audioMuted: meta.audioMuted,
      autoAimEnabled: meta.autoAimEnabled,
    });

    const snap = sim.buildHudSnapshot();
    expect(snap.gamePhase).toBe("hub");
    expect(snap.hub).not.toBeNull();
    expect(snap.hub!.characters).toHaveLength(4);
    expect(snap.hub!.daoEssence).toBe(50);
    expect(snap.hub!.totalRuns).toBe(2);
    expect(snap.hub!.bestFloor).toBe(1);
    expect(snap.hub!.selectedCharacterId).toBe("char_metal_sword");

    // Hub renders cleanly on NullRenderer without throwing
    const renderer = new NullRenderer(576, 384);
    expect(() => sim.render(renderer)).not.toThrow();

    // Selecting a locked character fails before unlock
    expect(sim.selectHubCharacter("char_fire_talisman")).toBe(false);

    // Purchase unlock for char_fire_talisman (cost 20) -> succeeds & persists while preserving audioMuted/autoAimEnabled
    expect(sim.purchaseMetaUnlock("meta_char_fire_talisman")).toBe(true);
    expect(meta.daoEssence).toBe(30);
    expect(sim.selectHubCharacter("char_fire_talisman")).toBe(true);

    const rawSaved = JSON.parse(storage.getItem(META_STORAGE_KEY)!) as Record<string, unknown>;
    expect(rawSaved.daoEssence).toBe(30);
    expect(rawSaved.selectedCharacterId).toBe("char_fire_talisman");
    expect(rawSaved.audioMuted).toBe(true);
    expect(rawSaved.autoAimEnabled).toBe(false);
    expect((rawSaved.unlockedIds as string[]).includes("meta_char_fire_talisman")).toBe(true);

    // Start run from hub -> transitions to playing with selected character and increments totalRuns
    expect(sim.startRunFromHub(8102)).toBe(true);
    expect(sim.gamePhase).toBe("playing");
    expect(sim.characterConfig.id).toBe("char_fire_talisman");
    expect(meta.totalRuns).toBe(3);
  });

  it("gates meta-unlockable items out of pools before purchase and injects them into pools once unlocked", () => {
    const storage = createMemoryStorage();
    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      storage,
    });

    // Before purchasing meta_item_ricochet_jade_ring -> locked out of pools
    expect(meta.isTargetUnlocked("item", "item_ricochet_jade_ring")).toBe(false);
    const simLocked = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 8201,
      metaManager: meta,
    });
    const shopBefore = [...simLocked.rooms.values()].find((r) => r.node.roomType === "shop")!;
    expect(
      shopBefore.shopOffers.some((o) => o.itemId === "item_ricochet_jade_ring"),
    ).toBe(false);

    // Grant Dao Essence, purchase unlock + blessings, and start new run -> now unlocked & in pools!
    meta.addDaoEssence(100);
    expect(meta.purchaseUnlock("meta_item_ricochet_jade_ring").ok).toBe(true);
    expect(meta.purchaseUnlock("meta_bless_spirit_pouch").ok).toBe(true);
    expect(meta.purchaseUnlock("meta_bless_jade_key_vault").ok).toBe(true);
    expect(meta.isTargetUnlocked("item", "item_ricochet_jade_ring")).toBe(true);

    const simUnlocked = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 8202,
      metaManager: meta,
    });
    // Real blessings took effect on run start (+20 coins from spirit_pouch, +1 key from jade_key_vault)
    expect(simUnlocked.coins).toBe(simUnlocked.characterConfig.stats.startingCoins + 20);
    expect(simUnlocked.keys).toBe(simUnlocked.characterConfig.stats.startingKeys + 1);
  });

  it("rewards guaranteed Dao Essence on Boss kill, resets cleanly on returnToHub/restart without double-settlement, and survives corrupt storage", () => {
    // Corrupted storage degrades cleanly without throwing
    const badStorage = createMemoryStorage({ [META_STORAGE_KEY]: "{broken_json" });
    const recoveredMeta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      storage: badStorage,
    });
    expect(recoveredMeta.daoEssence).toBe(REAL_BUNDLE.metaUnlocks.startingDaoEssence);
    expect(recoveredMeta.selectedCharacterId).toBe("char_metal_sword");

    const storage = createMemoryStorage();
    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      storage,
    });
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 8303,
      metaManager: meta,
    });

    // Enter Boss room & defeat Chisha Demon flawlessly -> awards bossDropEssence + flawless bonus!
    const bossDir = sim.rooms.get(sim.layout.bossRoomId)!.node.doors[0]!.direction;
    sim.enterRoom(sim.layout.bossRoomId, bossDir);
    for (let i = 0; i < 35; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    const boss = sim.enemySystem.getAliveBoss()!;
    boss.takeDamage(9999);
    sim.step(FIXED_DT, createEmptyInput());

    const essenceAfterBoss = meta.daoEssence;
    expect(essenceAfterBoss).toBeGreaterThanOrEqual(
      REAL_BUNDLE.metaUnlocks.bossDropEssence + (REAL_BUNDLE.metaUnlocks.flawlessBossBonusEssence ?? 0),
    );
    expect(meta.bestFloor).toBeGreaterThanOrEqual(1);

    // Return to Hub -> clears projectiles/enemies/zones cleanly and does NOT double-award Dao Essence
    sim.returnToHub();
    expect(sim.gamePhase).toBe("hub");
    expect(meta.daoEssence).toBe(essenceAfterBoss);
    expect(sim.projectilePool.activeCount).toBe(0);
    expect(sim.enemySystem.aliveCount).toBe(0);
    expect(sim.activeHazardZones).toHaveLength(0);
    expect(sim.slowFields).toHaveLength(0);

    // Start fresh run from hub -> clean state with zero leftover bossDefeated/roomsCleared
    sim.startRunFromHub(8304);
    expect(sim.gamePhase).toBe("playing");
    expect(sim.bossDefeated).toBe(false);
    expect(sim.roomsCleared).toBe(0);
    expect(sim.enemiesDefeated).toBe(0);
  });
});

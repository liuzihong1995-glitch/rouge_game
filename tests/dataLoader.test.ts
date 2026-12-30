import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  createFallbackGameDataBundle,
  loadGameDataFromFetch,
  validateRuntimeEntity,
} from "../src/engine/dataLoader.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");

function countJsonFilesInDir(dirPath: string): number {
  if (!fs.existsSync(dirPath)) return 0;
  return fs.readdirSync(dirPath).filter((name) => name.endsWith(".json")).length;
}

describe("Runtime DataLoader & Schema Checks (ENG-03 + ENG-05 dynamic discovery)", () => {
  it("loads all real JSON files from data/ cleanly with zero warnings and merges P3-B fallbacks dynamically", () => {
    const bundle = loadGameDataFromDirectory(REPO_DATA_DIR);
    const spriteFilesOnDisk = countJsonFilesInDir(path.join(REPO_DATA_DIR, "sprites"));
    const roomFilesOnDisk = countJsonFilesInDir(path.join(REPO_DATA_DIR, "rooms"));
    const enemyFilesOnDisk = countJsonFilesInDir(path.join(REPO_DATA_DIR, "enemies"));
    const itemFilesOnDisk = countJsonFilesInDir(path.join(REPO_DATA_DIR, "items"));

    expect(bundle.source).toBe("fs");
    expect(bundle.warnings).toEqual([]);
    expect(bundle.elementReactions.id).toBe("element-reactions");
    expect(bundle.elementReactions.reactions).toHaveLength(5);

    // All 4 frozen WuXing characters available (real data/ merged with schema-compliant P3-B fallbacks)
    expect(bundle.characters.size).toBeGreaterThanOrEqual(4);
    expect(bundle.characters.has("char_metal_sword")).toBe(true);
    expect(bundle.characters.has("char_fire_talisman")).toBe(true);
    expect(bundle.characters.has("char_wood_water_wanderer")).toBe(true);
    expect(bundle.characters.has("char_earth_golemancer")).toBe(true);

    expect(bundle.weapons.size).toBeGreaterThanOrEqual(3);
    expect(bundle.weapons.has("wpn_qingfeng_sword")).toBe(true);
    expect(bundle.weapons.has("wpn_lihuo_fan")).toBe(true);
    expect(bundle.weapons.has("wpn_guishui_staff")).toBe(true);

    expect(bundle.projectiles.size).toBeGreaterThanOrEqual(7);
    // 3 base enemies + 4 P3-B roles + Boss = >= 8
    expect(bundle.enemies.size).toBeGreaterThanOrEqual(8);
    expect(bundle.enemies.has("boss_chisha_demon")).toBe(true);
    expect(bundle.enemies.has("enemy_charger_bomber")).toBe(true);
    expect(bundle.enemies.has("enemy_formation_controller")).toBe(true);
    expect(bundle.enemies.has("enemy_spirit_summoner")).toBe(true);
    expect(bundle.enemies.has("enemy_chest_mimic")).toBe(true);

    expect(bundle.items.size).toBeGreaterThanOrEqual(11);
    expect(bundle.items.has("item_sword_ward")).toBe(true);
    expect(bundle.items.has("item_dao_fruit_floor1")).toBe(true);

    // P3-B v1.2 & v1.1 Sprint 1 v1.3 singletons always loaded cleanly (real file or built-in fallback)
    expect(bundle.synergies.schemaVersion).toBe("1.2.0");
    expect(bundle.synergies.synergies.length).toBeGreaterThanOrEqual(1);
    expect(bundle.metaUnlocks.schemaVersion).toBe("1.2.0");
    expect(bundle.metaUnlocks.unlocks.length).toBeGreaterThanOrEqual(1);
    expect(bundle.floors.schemaVersion).toBe("1.3.0");
    expect(bundle.floors.floors.length).toBeGreaterThanOrEqual(3);
    expect(bundle.cultivationArts.schemaVersion).toBe("1.3.0");
    expect(bundle.cultivationArts.realms.length).toBe(5);
    expect(bundle.cultivationArts.arts.length).toBeGreaterThanOrEqual(15);
    // v1.1 Sprint 2 v1.4 singletons always loaded cleanly (real file when present, fallback otherwise)
    expect(bundle.forgeAffixes.schemaVersion).toBe("1.4.0");
    expect(bundle.forgeAffixes.generationLinks.length).toBe(5);
    expect(bundle.forgeAffixes.spiritOrbs.length).toBeGreaterThanOrEqual(1);
    expect(bundle.forgeAffixes.affixes.length).toBeGreaterThanOrEqual(1);
    expect(bundle.towerAnomalies.schemaVersion).toBe("1.4.0");
    expect(bundle.towerAnomalies.anomalies.length).toBeGreaterThanOrEqual(1);
    // v1.2 Sprint 1 v1.5 singletons always loaded cleanly (real file when present, fallback otherwise)
    expect(bundle.encounters.schemaVersion).toBe("1.5.0");
    expect(bundle.encounters.hubNpcs.length).toBeGreaterThanOrEqual(2);
    expect(bundle.encounters.encounters.length).toBeGreaterThanOrEqual(6);
    expect(bundle.achievements.schemaVersion).toBe("1.5.0");
    expect(bundle.achievements.achievements.length).toBeGreaterThanOrEqual(15);
    // v1.3.0 v1.6 singletons always loaded cleanly (real file when present, fallback otherwise)
    expect(bundle.pets.schemaVersion).toBe("1.6.0");
    expect(bundle.pets.pets.length).toBeGreaterThanOrEqual(5);
    expect(bundle.weaponFusions.schemaVersion).toBe("1.6.0");
    expect(bundle.weaponFusions.recipes.length).toBeGreaterThanOrEqual(5);

    // Real Data Single Source of Truth: real data/ entity collections are NEVER polluted with unused fallback entries
    expect(bundle.enemies.size).toBe(enemyFilesOnDisk);
    expect(bundle.items.size).toBe(itemFilesOnDisk);

    // Dynamic assertions matching actual data/ directory so future P3-B content/art merges pass cleanly
    expect(bundle.rooms.size).toBe(roomFilesOnDisk);
    expect(bundle.rooms.size).toBeGreaterThanOrEqual(8);
    expect(bundle.sprites.size).toBe(spriteFilesOnDisk);
    expect(bundle.sprites.size).toBeGreaterThanOrEqual(47);

    // Required tile, prop, actor & UI sprite manifests mapped in RoomWorld, FloorRunSimulation & UI
    for (const reqSprite of [
      "spr_tile_dungeon_floor",
      "spr_tile_dungeon_wall",
      "spr_tile_hazards",
      "spr_prop_stone_table",
      "spr_prop_talisman_screen",
      "spr_prop_alchemy_furnace",
      "spr_prop_spirit_chest",
      "spr_prop_realm_fixtures",
      "spr_char_metal_sword",
      "spr_boss_chisha_demon",
      "spr_ui_minimap_icons",
      "spr_ui_ornaments",
    ]) {
      expect(bundle.sprites.has(reqSprite)).toBe(true);
    }
  });

  it("gracefully falls back when directory is missing or fetch fails completely", async () => {
    const fsFallback = loadGameDataFromDirectory(path.join(REPO_DATA_DIR, "__does_not_exist__"));
    expect(fsFallback.source).toBe("fallback");
    expect(fsFallback.warnings.length).toBeGreaterThan(0);
    expect(fsFallback.characters.has("char_metal_sword")).toBe(true);
    expect(fsFallback.enemies.has("boss_chisha_demon")).toBe(true);

    const failingFetch: typeof fetch = async () => {
      throw new Error("Network offline");
    };
    const fetchFallback = await loadGameDataFromFetch({
      baseUrl: "/subpath/",
      fetchFn: failingFetch,
    });
    expect(fetchFallback.source).toBe("fallback");
    expect(fetchFallback.weapons.size).toBeGreaterThanOrEqual(3);
    expect(fetchFallback.rooms.size).toBeGreaterThanOrEqual(7);
  });

  it("loads via fetch manifest discovery and rejects malformed runtime entities without crashing", async () => {
    const real = loadGameDataFromDirectory(REPO_DATA_DIR);
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "/game/data/manifest.json") {
        return new Response(
          JSON.stringify({
            files: [
              "element-reactions.json",
              "characters/char_metal_sword.json",
              "weapons/wpn_qingfeng_sword.json",
              "weapons/broken_weapon.json",
            ],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("element-reactions.json")) {
        return new Response(JSON.stringify(real.elementReactions), { status: 200 });
      }
      if (url.endsWith("char_metal_sword.json")) {
        return new Response(JSON.stringify(real.characters.get("char_metal_sword")), {
          status: 200,
        });
      }
      if (url.endsWith("wpn_qingfeng_sword.json")) {
        return new Response(JSON.stringify(real.weapons.get("wpn_qingfeng_sword")), {
          status: 200,
        });
      }
      if (url.endsWith("broken_weapon.json")) {
        return new Response(JSON.stringify({ schemaVersion: "0.0.1", id: "bad" }), {
          status: 200,
        });
      }
      return new Response("Not Found", { status: 404 });
    };

    const bundle = await loadGameDataFromFetch({ baseUrl: "/game/", fetchFn: mockFetch });
    expect(bundle.source).toBe("runtime");
    expect(bundle.weapons.has("wpn_qingfeng_sword")).toBe(true);
    expect(bundle.weapons.has("bad")).toBe(false);
    expect(bundle.warnings.some((w) => w.includes("broken_weapon.json"))).toBe(true);
    // Missing categories merged cleanly from fallback
    expect(bundle.enemies.has("boss_chisha_demon")).toBe(true);
    expect(bundle.rooms.size).toBeGreaterThanOrEqual(7);
  });

  it("validates runtime entity structure cleanly", () => {
    const fallback = createFallbackGameDataBundle();
    expect(validateRuntimeEntity("character", fallback.characters.get("char_metal_sword"))).toBeNull();
    expect(validateRuntimeEntity("character", { schemaVersion: "1.0.0", id: "x" })).not.toBeNull();
    expect(
      validateRuntimeEntity("room-template", {
        schemaVersion: "1.1.0",
        id: "r",
        roomType: "combat",
        widthTiles: 5,
        heightTiles: 3,
        grid: ["#####", "#...#"], // wrong height
        doors: [],
        props: [],
        waves: [],
      }),
    ).not.toBeNull();
    expect(validateRuntimeEntity("synergy", fallback.synergies)).toBeNull();
    expect(validateRuntimeEntity("meta-unlock", fallback.metaUnlocks)).toBeNull();
    expect(validateRuntimeEntity("synergy", { schemaVersion: "1.1.0", synergies: [] })).not.toBeNull();
    expect(validateRuntimeEntity("meta-unlock", { schemaVersion: "1.1.0", unlocks: [] })).not.toBeNull();
    expect(validateRuntimeEntity("floor-theme", fallback.floors)).toBeNull();
    expect(validateRuntimeEntity("cultivation-art", fallback.cultivationArts)).toBeNull();
    expect(validateRuntimeEntity("forge-affix", fallback.forgeAffixes)).toBeNull();
    expect(validateRuntimeEntity("tower-anomaly", fallback.towerAnomalies)).toBeNull();
    expect(validateRuntimeEntity("encounter-event", fallback.encounters)).toBeNull();
    expect(validateRuntimeEntity("achievement", fallback.achievements)).toBeNull();
    expect(validateRuntimeEntity("floor-theme", { schemaVersion: "1.2.0", floors: [] })).not.toBeNull();
    expect(validateRuntimeEntity("cultivation-art", { schemaVersion: "1.2.0", realms: [], arts: [] })).not.toBeNull();
    expect(validateRuntimeEntity("forge-affix", { schemaVersion: "1.3.0", generationLinks: [] })).not.toBeNull();
    expect(validateRuntimeEntity("tower-anomaly", { schemaVersion: "1.3.0", anomalies: [] })).not.toBeNull();
    expect(validateRuntimeEntity("encounter-event", { schemaVersion: "1.4.0", hubNpcs: [], encounters: [] })).not.toBeNull();
    expect(validateRuntimeEntity("achievement", { schemaVersion: "1.4.0", achievements: [] })).not.toBeNull();
    expect(validateRuntimeEntity("pet", fallback.pets)).toBeNull();
    expect(validateRuntimeEntity("weapon-fusion", fallback.weaponFusions)).toBeNull();
    expect(validateRuntimeEntity("pet", { schemaVersion: "1.5.0", stageExpThresholds: [100, 50], pets: [] })).not.toBeNull();
    expect(validateRuntimeEntity("weapon-fusion", { schemaVersion: "1.5.0", recipes: [] })).not.toBeNull();
  });

  it("prefers real forge-affixes.json and tower-anomalies.json over built-in fallbacks when present", async () => {
    const customForge = {
      ...createFallbackGameDataBundle().forgeAffixes,
      generationCooldownMs: 4200,
    };
    const customAnom = {
      ...createFallbackGameDataBundle().towerAnomalies,
      dailyAnomalyCount: 1,
    };
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "/s2/data/manifest.json") {
        return new Response(
          JSON.stringify({
            schemaVersion: "1.4.0",
            files: ["forge-affixes.json", "tower-anomalies.json"],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("forge-affixes.json")) {
        return new Response(JSON.stringify(customForge), { status: 200 });
      }
      if (url.endsWith("tower-anomalies.json")) {
        return new Response(JSON.stringify(customAnom), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    };

    const bundle = await loadGameDataFromFetch({ baseUrl: "/s2/", fetchFn: mockFetch });
    expect(bundle.forgeAffixes.generationCooldownMs).toBe(4200);
    expect(bundle.towerAnomalies.dailyAnomalyCount).toBe(1);
  });

  it("prefers real encounters.json and achievements.json over built-in fallbacks when present", async () => {
    const base = createFallbackGameDataBundle();
    const customEncounters = {
      ...base.encounters,
      encounters: [base.encounters.encounters[0]!],
    };
    const customAchievements = {
      ...base.achievements,
      achievements: [
        {
          ...base.achievements.achievements[0]!,
          rewardDaoEssence: 77,
        },
      ],
    };

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "/v12/data/manifest.json") {
        return new Response(
          JSON.stringify({
            schemaVersion: "1.5.0",
            files: ["encounters.json", "achievements.json"],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("encounters.json")) {
        return new Response(JSON.stringify(customEncounters), { status: 200 });
      }
      if (url.endsWith("achievements.json")) {
        return new Response(JSON.stringify(customAchievements), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    };

    const bundle = await loadGameDataFromFetch({ baseUrl: "/v12/", fetchFn: mockFetch });
    expect(bundle.encounters.encounters).toHaveLength(1);
    expect(bundle.achievements.achievements).toHaveLength(1);
    expect(bundle.achievements.achievements[0]!.rewardDaoEssence).toBe(77);
  });

  it("prefers real pets.json and weapon-fusions.json over built-in fallbacks when present", async () => {
    const base = createFallbackGameDataBundle();
    const customPets = {
      ...base.pets,
      stageExpThresholds: [80, 200] as [number, number],
      pets: [base.pets.pets[0]!],
    };
    const customFusions = {
      ...base.weaponFusions,
      recipes: [
        {
          ...base.weaponFusions.recipes[0]!,
          costCoins: 55,
        },
      ],
    };

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "/v13/data/manifest.json") {
        return new Response(
          JSON.stringify({
            schemaVersion: "1.6.0",
            files: ["pets.json", "weapon-fusions.json"],
          }),
          { status: 200 },
        );
      }
      if (url.endsWith("pets.json")) {
        return new Response(JSON.stringify(customPets), { status: 200 });
      }
      if (url.endsWith("weapon-fusions.json")) {
        return new Response(JSON.stringify(customFusions), { status: 200 });
      }
      return new Response("Not Found", { status: 404 });
    };

    const bundle = await loadGameDataFromFetch({ baseUrl: "/v13/", fetchFn: mockFetch });
    expect(bundle.pets.stageExpThresholds).toEqual([80, 200]);
    expect(bundle.pets.pets).toHaveLength(1);
    expect(bundle.weaponFusions.recipes).toHaveLength(1);
    expect(bundle.weaponFusions.recipes[0]!.costCoins).toBe(55);
  });
});

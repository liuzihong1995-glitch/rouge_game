import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  createFallbackGameDataBundle,
  loadGameDataFromFetch,
  validateRuntimeEntity,
} from "../src/engine/dataLoader.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");

describe("Runtime DataLoader & Schema Checks (ENG-03)", () => {
  it("loads all 82 real JSON files from data/ cleanly with zero warnings", () => {
    const bundle = loadGameDataFromDirectory(REPO_DATA_DIR);

    expect(bundle.source).toBe("fs");
    expect(bundle.warnings).toEqual([]);
    expect(bundle.elementReactions.id).toBe("element-reactions");
    expect(bundle.elementReactions.reactions).toHaveLength(5);

    expect(bundle.characters.size).toBe(1);
    expect(bundle.characters.has("char_metal_sword")).toBe(true);

    expect(bundle.weapons.size).toBe(3);
    expect(bundle.weapons.has("wpn_qingfeng_sword")).toBe(true);
    expect(bundle.weapons.has("wpn_lihuo_fan")).toBe(true);
    expect(bundle.weapons.has("wpn_guishui_staff")).toBe(true);

    expect(bundle.projectiles.size).toBe(7);
    expect(bundle.enemies.size).toBe(4);
    expect(bundle.enemies.has("boss_chisha_demon")).toBe(true);

    expect(bundle.items.size).toBe(11);
    expect(bundle.items.has("item_sword_ward")).toBe(true);
    expect(bundle.items.has("item_dao_fruit_floor1")).toBe(true);

    expect(bundle.rooms.size).toBe(8);
    expect(bundle.sprites.size).toBe(47);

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
  });
});

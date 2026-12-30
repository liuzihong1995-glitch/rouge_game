import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  SINGLETON_FILE_TO_SCHEMA,
  createSchemaValidator,
  validateDataDirectory,
  validateElementReactionRules,
  validateEncounterEventRules,
  validateEnemyLootRanges,
  validateForgeAffixRules,
  validatePetRules,
  validateRoomGeometry,
  validateTowerAnomalyRules,
  validateWeaponFusionRules,
  validateAchievementRules,
  type SchemaName,
} from "../scripts/data-validator.js";
import {
  P3_FALLBACK_CHARACTERS,
  P3_FALLBACK_ENEMIES,
  P3_FALLBACK_ITEMS,
  P3_FALLBACK_META_UNLOCKS,
  P3_FALLBACK_PROJECTILES,
  P3_FALLBACK_SYNERGIES,
  P3_FALLBACK_WEAPONS,
} from "../src/engine/p3FallbackData.js";
import {
  V11_FALLBACK_BOSSES,
  V11_FALLBACK_CULTIVATION_ARTS,
  V11_FALLBACK_FLOORS,
  V11_FALLBACK_ITEMS,
} from "../src/engine/v11FallbackData.js";
import {
  V11_S2_FALLBACK_FORGE_AFFIXES,
  V11_S2_FALLBACK_TOWER_ANOMALIES,
} from "../src/engine/v11S2FallbackData.js";
import {
  V12_FALLBACK_ACHIEVEMENTS,
  V12_FALLBACK_ENCOUNTERS,
  V12_S2_FALLBACK_ACHIEVEMENTS,
  V12_S2_FALLBACK_BOSS,
  V12_S2_FALLBACK_BOSS_ROOM,
  V12_S2_FALLBACK_DAO_FRUIT,
  V12_S2_FALLBACK_SECRET_FLOOR,
} from "../src/engine/v12FallbackData.js";
import {
  V13_FALLBACK_ACHIEVEMENTS,
  V13_FALLBACK_GOD_PROJECTILES,
  V13_FALLBACK_GOD_WEAPONS,
  V13_FALLBACK_PETS,
  V13_FALLBACK_WEAPON_FUSIONS,
} from "../src/engine/v13FallbackData.js";
import {
  SANDBOX_CHARACTER,
  SANDBOX_ELEMENT_REACTIONS,
  SANDBOX_ENEMIES,
  SANDBOX_PROJECTILES,
  SANDBOX_ROOM,
  SANDBOX_SPRITE_MANIFESTS,
  SANDBOX_WEAPONS,
} from "../src/world/sandboxData.js";

const FIXTURES_DIR = path.resolve(process.cwd(), "tests", "fixtures");
const ALL_SCHEMAS: readonly SchemaName[] = [
  "character",
  "element-reaction",
  "weapon",
  "projectile",
  "enemy",
  "item",
  "room-template",
  "sprite-manifest",
  "synergy",
  "meta-unlock",
  "floor-theme",
  "cultivation-art",
  "forge-affix",
  "tower-anomaly",
  "encounter-event",
  "achievement",
  "pet",
  "weapon-fusion",
];

function readJson(filePath: string): unknown {
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

describe("JSON Schema Draft 2020-12 data validator (v1.1.0 + v1.2.0 P3 + v1.3.0 S1 + v1.4.0 S2 + v1.5.0 v1.2-S1 + v1.6.0 v1.3 — 18 schemas)", () => {
  const registry = createSchemaValidator();

  it("dynamically loads all 8 frozen v1.1 schemas, 2 P3 v1.2 schemas, 2 v1.3 Sprint 1 schemas, 2 v1.4 Sprint 2 schemas, 2 v1.5 v1.2-S1 schemas, and 2 v1.6 v1.3 schemas from docs/schemas", () => {
    for (const schema of ALL_SCHEMAS) {
      expect(registry.schemaNames).toContain(schema);
    }
    expect(registry.schemaNames).toContain("synergy");
    expect(registry.schemaNames).toContain("meta-unlock");
    expect(registry.schemaNames).toContain("floor-theme");
    expect(registry.schemaNames).toContain("cultivation-art");
    expect(registry.schemaNames).toContain("forge-affix");
    expect(registry.schemaNames).toContain("tower-anomaly");
    expect(registry.schemaNames).toContain("encounter-event");
    expect(registry.schemaNames).toContain("achievement");
    expect(registry.schemaNames).toContain("pet");
    expect(registry.schemaNames).toContain("weapon-fusion");
    expect(registry.schemaNames.length).toBe(18);
  });

  for (const schema of ALL_SCHEMAS) {
    it(`accepts valid ${schema} fixture`, () => {
      const fixture = readJson(path.join(FIXTURES_DIR, "valid", `${schema}.valid.json`));
      const res = registry.validate(schema, fixture);
      expect(res.valid, res.errors.join("\n")).toBe(true);
      expect(res.errors).toHaveLength(0);
    });

    it(`rejects invalid ${schema} fixture`, () => {
      const fixture = readJson(path.join(FIXTURES_DIR, "invalid", `${schema}.invalid.json`));
      const res = registry.validate(schema, fixture);
      expect(res.valid).toBe(false);
      expect(res.errors.length).toBeGreaterThan(0);
    });
  }

  it("validates all built-in v1.1 sandboxData configs & reaction table against frozen schemas", () => {
    const reactRes = registry.validate("element-reaction", SANDBOX_ELEMENT_REACTIONS);
    expect(reactRes.valid, reactRes.errors.join("\n")).toBe(true);
    expect(
      validateElementReactionRules("element-reactions.json", SANDBOX_ELEMENT_REACTIONS),
    ).toHaveLength(0);

    const charRes = registry.validate("character", SANDBOX_CHARACTER);
    expect(charRes.valid, charRes.errors.join("\n")).toBe(true);

    for (const wpn of SANDBOX_WEAPONS) {
      const res = registry.validate("weapon", wpn);
      expect(res.valid, `${wpn.id}: ${res.errors.join("\n")}`).toBe(true);
    }
    for (const proj of SANDBOX_PROJECTILES) {
      const res = registry.validate("projectile", proj);
      expect(res.valid, `${proj.id}: ${res.errors.join("\n")}`).toBe(true);
    }
    for (const enemy of SANDBOX_ENEMIES) {
      const res = registry.validate("enemy", enemy);
      expect(res.valid, `${enemy.id}: ${res.errors.join("\n")}`).toBe(true);
      expect(validateEnemyLootRanges(enemy.id, enemy)).toHaveLength(0);
    }
    const roomRes = registry.validate("room-template", SANDBOX_ROOM);
    expect(roomRes.valid, roomRes.errors.join("\n")).toBe(true);
    expect(validateRoomGeometry(SANDBOX_ROOM.id, SANDBOX_ROOM)).toHaveLength(0);

    for (const spr of SANDBOX_SPRITE_MANIFESTS) {
      const res = registry.validate("sprite-manifest", spr);
      expect(res.valid, `${spr.id}: ${res.errors.join("\n")}`).toBe(true);
    }
  });

  it("validates all built-in P3-B fallback entities (characters, enemies, weapons, items, projectiles, synergies, meta-unlocks) against frozen schemas", () => {
    for (const ch of P3_FALLBACK_CHARACTERS) {
      const res = registry.validate("character", ch);
      expect(res.valid, `${ch.id}: ${res.errors.join("\n")}`).toBe(true);
    }
    for (const wpn of P3_FALLBACK_WEAPONS) {
      const res = registry.validate("weapon", wpn);
      expect(res.valid, `${wpn.id}: ${res.errors.join("\n")}`).toBe(true);
    }
    for (const proj of P3_FALLBACK_PROJECTILES) {
      const res = registry.validate("projectile", proj);
      expect(res.valid, `${proj.id}: ${res.errors.join("\n")}`).toBe(true);
    }
    for (const enemy of P3_FALLBACK_ENEMIES) {
      const res = registry.validate("enemy", enemy);
      expect(res.valid, `${enemy.id}: ${res.errors.join("\n")}`).toBe(true);
      expect(validateEnemyLootRanges(enemy.id, enemy)).toHaveLength(0);
    }
    for (const item of P3_FALLBACK_ITEMS) {
      const res = registry.validate("item", item);
      expect(res.valid, `${item.id}: ${res.errors.join("\n")}`).toBe(true);
    }
    const synRes = registry.validate("synergy", P3_FALLBACK_SYNERGIES);
    expect(synRes.valid, synRes.errors.join("\n")).toBe(true);
    const metaRes = registry.validate("meta-unlock", P3_FALLBACK_META_UNLOCKS);
    expect(metaRes.valid, metaRes.errors.join("\n")).toBe(true);
  });

  it("validates all built-in v1.1 Sprint 1 fallback entities (floors, cultivation-arts, Floor 2/3 bosses & dao fruits) against frozen schemas", () => {
    const floorRes = registry.validate("floor-theme", V11_FALLBACK_FLOORS);
    expect(floorRes.valid, floorRes.errors.join("\n")).toBe(true);

    const artRes = registry.validate("cultivation-art", V11_FALLBACK_CULTIVATION_ARTS);
    expect(artRes.valid, artRes.errors.join("\n")).toBe(true);

    for (const boss of V11_FALLBACK_BOSSES) {
      const res = registry.validate("enemy", boss);
      expect(res.valid, `${boss.id}: ${res.errors.join("\n")}`).toBe(true);
      expect(validateEnemyLootRanges(boss.id, boss)).toHaveLength(0);
    }

    for (const item of V11_FALLBACK_ITEMS) {
      const res = registry.validate("item", item);
      expect(res.valid, `${item.id}: ${res.errors.join("\n")}`).toBe(true);
    }
  });

  it("validates all built-in v1.1 Sprint 2 fallback entities (forge-affixes & tower-anomalies) against frozen v1.4.0 schemas", () => {
    const forgeRes = registry.validate("forge-affix", V11_S2_FALLBACK_FORGE_AFFIXES);
    expect(forgeRes.valid, forgeRes.errors.join("\n")).toBe(true);
    expect(validateForgeAffixRules("forge-affixes.json", V11_S2_FALLBACK_FORGE_AFFIXES)).toHaveLength(0);

    const anomalyRes = registry.validate("tower-anomaly", V11_S2_FALLBACK_TOWER_ANOMALIES);
    expect(anomalyRes.valid, anomalyRes.errors.join("\n")).toBe(true);
    expect(validateTowerAnomalyRules("tower-anomalies.json", V11_S2_FALLBACK_TOWER_ANOMALIES)).toHaveLength(0);
  });

  it("validates all built-in v1.2 Sprint 1 fallback entities (encounters & achievements) against frozen v1.5.0 schemas", () => {
    const encRes = registry.validate("encounter-event", V12_FALLBACK_ENCOUNTERS);
    expect(encRes.valid, encRes.errors.join("\n")).toBe(true);
    expect(validateEncounterEventRules("encounters.json", V12_FALLBACK_ENCOUNTERS)).toHaveLength(0);

    const achRes = registry.validate("achievement", V12_FALLBACK_ACHIEVEMENTS);
    expect(achRes.valid, achRes.errors.join("\n")).toBe(true);
    expect(validateAchievementRules("achievements.json", V12_FALLBACK_ACHIEVEMENTS)).toHaveLength(0);
  });

  it("validates all v1.2 Sprint 2 v1.5.1 extensions (floorIndex 4 secret floor, chaos_rift propType, 3-phase Chaos Boss, Dao Fruit 4, and ultimate hidden achievements)", () => {
    const fourFloors = {
      ...V11_FALLBACK_FLOORS,
      floors: [...V11_FALLBACK_FLOORS.floors, V12_S2_FALLBACK_SECRET_FLOOR],
    };
    const floor4Res = registry.validate("floor-theme", fourFloors);
    expect(floor4Res.valid, floor4Res.errors.join("\n")).toBe(true);

    // Rejects floorIndex > 4
    const floor5Invalid = {
      ...fourFloors,
      floors: [...fourFloors.floors, { ...V12_S2_FALLBACK_SECRET_FLOOR, floorIndex: 5, id: "floor_5_invalid" }],
    };
    expect(registry.validate("floor-theme", floor5Invalid).valid).toBe(false);

    // Room template with chaos_rift propType passes v1.5.1 schema & geometry validation
    const bossRoomWithRift = {
      ...V12_S2_FALLBACK_BOSS_ROOM,
      props: [
        ...V12_S2_FALLBACK_BOSS_ROOM.props,
        { propType: "chaos_rift", tileX: 14, tileY: 2, widthTiles: 1, heightTiles: 1 },
      ],
    };
    const roomRes = registry.validate("room-template", bossRoomWithRift);
    expect(roomRes.valid, roomRes.errors.join("\n")).toBe(true);
    expect(validateRoomGeometry(bossRoomWithRift.id, bossRoomWithRift)).toHaveLength(0);

    // Fallback Chaos Sovereign Boss & Floor 4 Dao Fruit pass schemas
    const bossRes = registry.validate("enemy", V12_S2_FALLBACK_BOSS);
    expect(bossRes.valid, bossRes.errors.join("\n")).toBe(true);
    expect(validateEnemyLootRanges(V12_S2_FALLBACK_BOSS.id, V12_S2_FALLBACK_BOSS)).toHaveLength(0);

    const fruitRes = registry.validate("item", V12_S2_FALLBACK_DAO_FRUIT);
    expect(fruitRes.valid, fruitRes.errors.join("\n")).toBe(true);

    // Ultimate hidden achievements with frozen v1.5.1 metricKeys pass achievement schema
    const achConfig = {
      schemaVersion: "1.5.0",
      id: "achievements",
      achievements: [...V12_S2_FALLBACK_ACHIEVEMENTS],
    };
    const s2AchRes = registry.validate("achievement", achConfig);
    expect(s2AchRes.valid, s2AchRes.errors.join("\n")).toBe(true);
    expect(validateAchievementRules("achievements.json", achConfig)).toHaveLength(0);
  });

  it("gracefully passes when data directory does not exist", () => {
    const missingDir = path.join(os.tmpdir(), `rouge-missing-data-${Date.now()}`);
    const res = validateDataDirectory({ dataDir: missingDir });
    expect(res.ok).toBe(true);
    expect(res.skippedEmpty).toBe(true);
    expect(res.filesChecked).toBe(0);
  });

  it("gracefully passes when data directory exists but is empty", () => {
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), "rouge-empty-data-"));
    try {
      const res = validateDataDirectory({ dataDir: emptyDir });
      expect(res.ok).toBe(true);
      expect(res.skippedEmpty).toBe(true);
      expect(res.filesChecked).toBe(0);
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  it("validates a complete linked v1.1 dataset (including data/element-reactions.json) and catches cross-reference & WuXing consistency bugs", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rouge-dataset-v11-"));
    try {
      const write = (rel: string, obj: unknown) => {
        const full = path.join(tmpDir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, JSON.stringify(obj, null, 2), "utf-8");
      };

      const baseSprite = readJson(
        path.join(FIXTURES_DIR, "valid", "sprite-manifest.valid.json"),
      ) as Record<string, unknown>;

      write("sprites/spr_char_metal_sword.json", baseSprite);
      write("sprites/spr_wpn_qingfeng_sword.json", { ...baseSprite, id: "spr_wpn_qingfeng_sword" });
      write("sprites/spr_enemy_wood_puppet.json", { ...baseSprite, id: "spr_enemy_wood_puppet" });
      write("sprites/spr_item_sword_ward.json", { ...baseSprite, id: "spr_item_sword_ward" });
      write("sprites/spr_vfx_react_fenlin.json", { ...baseSprite, id: "spr_vfx_react_fenlin", paletteLayer: "element_vfx" });
      write("sprites/spr_vfx_react_hanfeng.json", { ...baseSprite, id: "spr_vfx_react_hanfeng", paletteLayer: "element_vfx" });

      write("element-reactions.json", readJson(path.join(FIXTURES_DIR, "valid", "element-reaction.valid.json")));
      write("projectiles/proj_player_qingfeng.json", readJson(path.join(FIXTURES_DIR, "valid", "projectile.valid.json")));
      write("weapons/wpn_qingfeng_sword.json", readJson(path.join(FIXTURES_DIR, "valid", "weapon.valid.json")));
      write("items/item_sword_ward.json", readJson(path.join(FIXTURES_DIR, "valid", "item.valid.json")));
      write("characters/char_metal_sword.json", readJson(path.join(FIXTURES_DIR, "valid", "character.valid.json")));
      write("enemies/enemy_wood_puppet.json", readJson(path.join(FIXTURES_DIR, "valid", "enemy.valid.json")));
      write("rooms/room_combat_test_01.json", readJson(path.join(FIXTURES_DIR, "valid", "room-template.valid.json")));

      const okRes = validateDataDirectory({ dataDir: tmpDir });
      expect(okRes.ok, okRes.errors.map((e) => e.message).join("\n")).toBe(true);
      expect(okRes.filesChecked).toBe(13);

      // Inject self-loop counterMatrix, broken reaction reference, and room geometry mismatch
      write("element-reactions.json", {
        ...(readJson(path.join(FIXTURES_DIR, "valid", "element-reaction.valid.json")) as Record<string, unknown>),
        counterMatrix: {
          metal: "metal",
          wood: "earth",
          earth: "water",
          water: "fire",
          fire: "metal",
        },
      });
      write("items/item_sword_ward.json", {
        ...(readJson(path.join(FIXTURES_DIR, "valid", "item.valid.json")) as Record<string, unknown>),
        reactionModifiers: [{ reactionId: "react_missing_one", damageMultiplierAdd: 0.2 }],
      });
      write("rooms/room_combat_test_01.json", {
        ...(readJson(path.join(FIXTURES_DIR, "valid", "room-template.valid.json")) as Record<string, unknown>),
        widthTiles: 10,
      });

      const badRes = validateDataDirectory({ dataDir: tmpDir });
      expect(badRes.ok).toBe(false);
      expect(badRes.errors.some((e) => e.code === "WUXING_COUNTER_SELF_LOOP")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REACTION_REFERENCE")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "ROOM_GRID_WIDTH_MISMATCH")).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("maps synergies.json -> synergy and meta-unlocks.json -> meta-unlock singletons and checks cross-references", () => {
    expect(SINGLETON_FILE_TO_SCHEMA["synergies.json"]).toBe("synergy");
    expect(SINGLETON_FILE_TO_SCHEMA["meta-unlocks.json"]).toBe("meta-unlock");

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rouge-dataset-v12-"));
    try {
      const write = (rel: string, obj: unknown) => {
        const full = path.join(tmpDir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, JSON.stringify(obj, null, 2), "utf-8");
      };

      const baseSprite = readJson(
        path.join(FIXTURES_DIR, "valid", "sprite-manifest.valid.json"),
      ) as Record<string, unknown>;

      write("sprites/spr_char_metal_sword.json", baseSprite);
      write("sprites/spr_wpn_qingfeng_sword.json", { ...baseSprite, id: "spr_wpn_qingfeng_sword" });
      write("sprites/spr_item_sword_ward.json", { ...baseSprite, id: "spr_item_sword_ward" });
      write("sprites/spr_vfx_react_fenlin.json", {
        ...baseSprite,
        id: "spr_vfx_react_fenlin",
        paletteLayer: "element_vfx",
      });
      write("sprites/spr_vfx_react_hanfeng.json", {
        ...baseSprite,
        id: "spr_vfx_react_hanfeng",
        paletteLayer: "element_vfx",
      });
      write("element-reactions.json", readJson(path.join(FIXTURES_DIR, "valid", "element-reaction.valid.json")));
      write("projectiles/proj_player_qingfeng.json", readJson(path.join(FIXTURES_DIR, "valid", "projectile.valid.json")));
      write("weapons/wpn_qingfeng_sword.json", readJson(path.join(FIXTURES_DIR, "valid", "weapon.valid.json")));
      write("items/item_sword_ward.json", readJson(path.join(FIXTURES_DIR, "valid", "item.valid.json")));
      write("characters/char_metal_sword.json", readJson(path.join(FIXTURES_DIR, "valid", "character.valid.json")));
      write("synergies.json", readJson(path.join(FIXTURES_DIR, "valid", "synergy.valid.json")));
      write("meta-unlocks.json", readJson(path.join(FIXTURES_DIR, "valid", "meta-unlock.valid.json")));

      const okRes = validateDataDirectory({ dataDir: tmpDir });
      expect(okRes.ok, okRes.errors.map((e) => e.message).join("\n")).toBe(true);
      expect(okRes.countsBySchema["synergy"]).toBe(1);
      expect(okRes.countsBySchema["meta-unlock"]).toBe(1);

      // Inject broken foreign keys and duplicate IDs in synergies.json & meta-unlocks.json
      const syn = readJson(path.join(FIXTURES_DIR, "valid", "synergy.valid.json")) as {
        schemaVersion: string;
        id: string;
        synergies: Array<Record<string, unknown>>;
      };
      write("synergies.json", {
        ...syn,
        synergies: [
          ...syn.synergies,
          {
            ...syn.synergies[0],
            requiredWeaponIds: ["wpn_missing_blade"],
          },
        ],
      });

      const meta = readJson(path.join(FIXTURES_DIR, "valid", "meta-unlock.valid.json")) as {
        schemaVersion: string;
        id: string;
        startingDaoEssence: number;
        bossDropEssence: number;
        unlocks: Array<Record<string, unknown>>;
      };
      write("meta-unlocks.json", {
        ...meta,
        unlocks: [
          ...meta.unlocks,
          {
            ...meta.unlocks[0],
            targetId: "char_missing_cultivator",
          },
        ],
      });

      const badRes = validateDataDirectory({ dataDir: tmpDir });
      expect(badRes.ok).toBe(false);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_SYNERGY_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_META_UNLOCK_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REFERENCE" && e.schemaName === "synergy")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REFERENCE" && e.schemaName === "meta-unlock")).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("maps floors.json -> floor-theme and cultivation-arts.json -> cultivation-art singletons and enforces cross-reference & uniqueness rules", () => {
    expect(SINGLETON_FILE_TO_SCHEMA["floors.json"]).toBe("floor-theme");
    expect(SINGLETON_FILE_TO_SCHEMA["cultivation-arts.json"]).toBe("cultivation-art");

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rouge-dataset-v13-"));
    try {
      const write = (rel: string, obj: unknown) => {
        const full = path.join(tmpDir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, JSON.stringify(obj, null, 2), "utf-8");
      };

      const baseSprite = readJson(
        path.join(FIXTURES_DIR, "valid", "sprite-manifest.valid.json"),
      ) as Record<string, unknown>;
      const baseEnemy = readJson(
        path.join(FIXTURES_DIR, "valid", "enemy.valid.json"),
      ) as Record<string, unknown>;
      const baseItem = readJson(
        path.join(FIXTURES_DIR, "valid", "item.valid.json"),
      ) as Record<string, unknown>;

      write("sprites/spr_char_metal_sword.json", baseSprite);
      write("sprites/spr_wpn_qingfeng_sword.json", { ...baseSprite, id: "spr_wpn_qingfeng_sword" });
      write("sprites/spr_enemy_wood_puppet.json", { ...baseSprite, id: "spr_enemy_wood_puppet" });
      write("sprites/spr_item_sword_ward.json", { ...baseSprite, id: "spr_item_sword_ward" });
      write("sprites/spr_tile_dungeon_floor.json", { ...baseSprite, id: "spr_tile_dungeon_floor", paletteLayer: "background" });
      write("sprites/spr_tile_dungeon_wall.json", { ...baseSprite, id: "spr_tile_dungeon_wall", paletteLayer: "background" });
      write("sprites/spr_tile_hazards.json", { ...baseSprite, id: "spr_tile_hazards", paletteLayer: "background" });
      write("sprites/spr_vfx_react_fenlin.json", { ...baseSprite, id: "spr_vfx_react_fenlin", paletteLayer: "element_vfx" });
      write("sprites/spr_vfx_react_hanfeng.json", { ...baseSprite, id: "spr_vfx_react_hanfeng", paletteLayer: "element_vfx" });

      write("element-reactions.json", readJson(path.join(FIXTURES_DIR, "valid", "element-reaction.valid.json")));
      write("projectiles/proj_player_qingfeng.json", readJson(path.join(FIXTURES_DIR, "valid", "projectile.valid.json")));
      write("weapons/wpn_qingfeng_sword.json", readJson(path.join(FIXTURES_DIR, "valid", "weapon.valid.json")));
      write("items/item_sword_ward.json", baseItem);
      write("items/item_dao_fruit_floor1.json", {
        ...baseItem,
        id: "item_dao_fruit_floor1",
        cultivationCategory: "dao_fruit",
        itemType: "relic",
        category: "stat_relic",
      });
      write("characters/char_metal_sword.json", readJson(path.join(FIXTURES_DIR, "valid", "character.valid.json")));
      write("enemies/enemy_wood_puppet.json", baseEnemy);
      write("enemies/boss_chisha_demon.json", {
        ...baseEnemy,
        id: "boss_chisha_demon",
        role: "boss",
        isBoss: true,
      });
      write("floors.json", readJson(path.join(FIXTURES_DIR, "valid", "floor-theme.valid.json")));
      write("cultivation-arts.json", readJson(path.join(FIXTURES_DIR, "valid", "cultivation-art.valid.json")));

      const okRes = validateDataDirectory({ dataDir: tmpDir });
      expect(okRes.ok, okRes.errors.map((e) => e.message).join("\n")).toBe(true);
      expect(okRes.countsBySchema["floor-theme"]).toBe(1);
      expect(okRes.countsBySchema["cultivation-art"]).toBe(1);

      // Inject cross-reference & uniqueness failures into floors.json and cultivation-arts.json
      const validFloors = readJson(path.join(FIXTURES_DIR, "valid", "floor-theme.valid.json")) as {
        schemaVersion: string;
        id: string;
        floors: Array<Record<string, unknown>>;
      };
      write("floors.json", {
        ...validFloors,
        floors: [
          {
            ...validFloors.floors[0],
            floorIndex: 2, // non-consecutive (skips 1)
            bossEnemyId: "boss_missing_dragon",
            flawlessRewardItemId: "item_missing_fruit",
            tileSpriteIds: {
              floor: "spr_missing_floor",
              wall: "spr_tile_dungeon_wall",
            },
            enemyPool: [{ enemyId: "enemy_missing_puppet", weight: 1 }],
          },
          {
            ...validFloors.floors[0],
            floorIndex: 2, // duplicate floorIndex & duplicate id
          },
        ],
      });

      const validArts = readJson(path.join(FIXTURES_DIR, "valid", "cultivation-art.valid.json")) as {
        schemaVersion: string;
        id: string;
        realms: Array<Record<string, unknown>>;
        arts: Array<Record<string, unknown>>;
      };
      write("cultivation-arts.json", {
        ...validArts,
        realms: [
          { id: "qi_refining", name: "炼气", level: 1, expRequired: 100 },
          { id: "foundation", name: "筑基", level: 2, expRequired: 50 }, // decreasing exp!
        ],
        arts: [
          ...validArts.arts,
          {
            ...validArts.arts[0], // duplicate art id + broken spriteId
            spriteId: "spr_missing_art_icon",
          },
        ],
      });

      const badRes = validateDataDirectory({ dataDir: tmpDir });
      expect(badRes.ok).toBe(false);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_FLOOR_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_FLOOR_INDEX")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "NON_CONSECUTIVE_FLOOR_INDEX")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REFERENCE" && e.schemaName === "floor-theme")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "REALM_EXP_NOT_INCREASING")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_CULTIVATION_ART_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REFERENCE" && e.schemaName === "cultivation-art")).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("maps forge-affixes.json -> forge-affix and tower-anomalies.json -> tower-anomaly singletons and enforces cross-references & uniqueness rules", () => {
    expect(SINGLETON_FILE_TO_SCHEMA["forge-affixes.json"]).toBe("forge-affix");
    expect(SINGLETON_FILE_TO_SCHEMA["tower-anomalies.json"]).toBe("tower-anomaly");

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rouge-dataset-v14-"));
    try {
      const write = (rel: string, obj: unknown) => {
        const full = path.join(tmpDir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, JSON.stringify(obj, null, 2), "utf-8");
      };

      const baseSprite = readJson(
        path.join(FIXTURES_DIR, "valid", "sprite-manifest.valid.json"),
      ) as Record<string, unknown>;
      write("sprites/spr_item_sword_ward.json", { ...baseSprite, id: "spr_item_sword_ward" });
      write("forge-affixes.json", readJson(path.join(FIXTURES_DIR, "valid", "forge-affix.valid.json")));
      write("tower-anomalies.json", readJson(path.join(FIXTURES_DIR, "valid", "tower-anomaly.valid.json")));

      const okRes = validateDataDirectory({ dataDir: tmpDir });
      expect(okRes.ok, okRes.errors.map((e) => e.message).join("\n")).toBe(true);
      expect(okRes.countsBySchema["forge-affix"]).toBe(1);
      expect(okRes.countsBySchema["tower-anomaly"]).toBe(1);

      // Inject invalid generation cycle, duplicate IDs, and broken sprite references
      const validForge = readJson(path.join(FIXTURES_DIR, "valid", "forge-affix.valid.json")) as {
        generationLinks: Array<Record<string, unknown>>;
        spiritOrbs: Array<Record<string, unknown>>;
        affixes: Array<Record<string, unknown>>;
        [key: string]: unknown;
      };
      write("forge-affixes.json", {
        ...validForge,
        generationLinks: [
          { ...validForge.generationLinks[0], fromElement: "wood", toElement: "water" },
          { ...validForge.generationLinks[0] },
        ],
        spiritOrbs: [
          { ...validForge.spiritOrbs[0], spriteId: "spr_missing_orb" },
          { ...validForge.spiritOrbs[0] },
        ],
        affixes: [
          { ...validForge.affixes[0], spriteId: "spr_missing_affix" },
          { ...validForge.affixes[0] },
        ],
      });

      const validAnom = readJson(path.join(FIXTURES_DIR, "valid", "tower-anomaly.valid.json")) as {
        anomalies: Array<Record<string, unknown>>;
        [key: string]: unknown;
      };
      write("tower-anomalies.json", {
        ...validAnom,
        anomalies: [
          { ...validAnom.anomalies[0], spriteId: "spr_missing_anom" },
          { ...validAnom.anomalies[0] },
        ],
      });

      const badRes = validateDataDirectory({ dataDir: tmpDir });
      expect(badRes.ok).toBe(false);
      expect(badRes.errors.some((e) => e.code === "INVALID_GENERATION_LINK_CYCLE")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_GENERATION_LINK_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_SPIRIT_ORB_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_FORGE_AFFIX_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_TOWER_ANOMALY_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REFERENCE" && e.schemaName === "forge-affix")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REFERENCE" && e.schemaName === "tower-anomaly")).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("maps encounters.json -> encounter-event and achievements.json -> achievement singletons and enforces cross-references & uniqueness rules", () => {
    expect(SINGLETON_FILE_TO_SCHEMA["encounters.json"]).toBe("encounter-event");
    expect(SINGLETON_FILE_TO_SCHEMA["achievements.json"]).toBe("achievement");

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rouge-dataset-v15-"));
    try {
      const write = (rel: string, obj: unknown) => {
        const full = path.join(tmpDir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, JSON.stringify(obj, null, 2), "utf-8");
      };

      const baseSprite = readJson(
        path.join(FIXTURES_DIR, "valid", "sprite-manifest.valid.json"),
      ) as Record<string, unknown>;
      write("sprites/spr_item_sword_ward.json", { ...baseSprite, id: "spr_item_sword_ward" });
      write("encounters.json", readJson(path.join(FIXTURES_DIR, "valid", "encounter-event.valid.json")));
      write("achievements.json", readJson(path.join(FIXTURES_DIR, "valid", "achievement.valid.json")));

      const okRes = validateDataDirectory({ dataDir: tmpDir });
      expect(okRes.ok, okRes.errors.map((e) => e.message).join("\n")).toBe(true);
      expect(okRes.countsBySchema["encounter-event"]).toBe(1);
      expect(okRes.countsBySchema["achievement"]).toBe(1);

      // Inject duplicate IDs and broken NPC / sprite references
      const validEnc = readJson(path.join(FIXTURES_DIR, "valid", "encounter-event.valid.json")) as {
        hubNpcs: Array<Record<string, unknown>>;
        encounters: Array<Record<string, unknown>>;
        [key: string]: unknown;
      };
      write("encounters.json", {
        ...validEnc,
        hubNpcs: [
          { ...validEnc.hubNpcs[0], spriteId: "spr_missing_npc" },
          { ...validEnc.hubNpcs[0] },
        ],
        encounters: [
          { ...validEnc.encounters[0], npcRescueId: "npc_missing_sage" },
          { ...validEnc.encounters[0] },
        ],
      });

      const validAch = readJson(path.join(FIXTURES_DIR, "valid", "achievement.valid.json")) as {
        achievements: Array<Record<string, unknown>>;
        [key: string]: unknown;
      };
      write("achievements.json", {
        ...validAch,
        achievements: [
          { ...validAch.achievements[0], spriteId: "spr_missing_ach" },
          { ...validAch.achievements[0] },
        ],
      });

      const badRes = validateDataDirectory({ dataDir: tmpDir });
      expect(badRes.ok).toBe(false);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_HUB_NPC_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_ENCOUNTER_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_ENCOUNTER_NPC_REFERENCE")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_ACHIEVEMENT_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REFERENCE" && e.schemaName === "encounter-event")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REFERENCE" && e.schemaName === "achievement")).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("validates all built-in v1.3 fallback entities (pets, weapon-fusions, 5 god weapons, 5 god projectiles, and v1.3 achievements) against frozen v1.6.0 schemas", () => {
    const petRes = registry.validate("pet", V13_FALLBACK_PETS);
    expect(petRes.valid, petRes.errors.join("\n")).toBe(true);
    expect(validatePetRules("pets.json", V13_FALLBACK_PETS)).toHaveLength(0);

    const fusionRes = registry.validate("weapon-fusion", V13_FALLBACK_WEAPON_FUSIONS);
    expect(fusionRes.valid, fusionRes.errors.join("\n")).toBe(true);
    expect(validateWeaponFusionRules("weapon-fusions.json", V13_FALLBACK_WEAPON_FUSIONS)).toHaveLength(0);

    for (const wpn of V13_FALLBACK_GOD_WEAPONS) {
      const res = registry.validate("weapon", wpn);
      expect(res.valid, `${wpn.id}: ${res.errors.join("\n")}`).toBe(true);
    }
    for (const proj of V13_FALLBACK_GOD_PROJECTILES) {
      const res = registry.validate("projectile", proj);
      expect(res.valid, `${proj.id}: ${res.errors.join("\n")}`).toBe(true);
    }

    const v13AchConfig = {
      schemaVersion: "1.5.0",
      id: "achievements",
      achievements: [...V13_FALLBACK_ACHIEVEMENTS],
    };
    const achRes = registry.validate("achievement", v13AchConfig);
    expect(achRes.valid, achRes.errors.join("\n")).toBe(true);
    expect(validateAchievementRules("achievements.json", v13AchConfig)).toHaveLength(0);
  });

  it("maps pets.json -> pet and weapon-fusions.json -> weapon-fusion singletons and enforces cross-references, thresholds, and uniqueness rules", () => {
    expect(SINGLETON_FILE_TO_SCHEMA["pets.json"]).toBe("pet");
    expect(SINGLETON_FILE_TO_SCHEMA["weapon-fusions.json"]).toBe("weapon-fusion");

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rouge-dataset-v16-"));
    try {
      const write = (rel: string, obj: unknown) => {
        const full = path.join(tmpDir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, JSON.stringify(obj, null, 2), "utf-8");
      };

      const baseSprite = readJson(
        path.join(FIXTURES_DIR, "valid", "sprite-manifest.valid.json"),
      ) as Record<string, unknown>;
      const baseWeapon = readJson(
        path.join(FIXTURES_DIR, "valid", "weapon.valid.json"),
      ) as Record<string, unknown>;

      write("sprites/spr_item_sword_ward.json", { ...baseSprite, id: "spr_item_sword_ward" });
      write("sprites/spr_wpn_qingfeng_sword.json", { ...baseSprite, id: "spr_wpn_qingfeng_sword" });
      write("sprites/spr_vfx_react_fenlin.json", { ...baseSprite, id: "spr_vfx_react_fenlin", paletteLayer: "element_vfx" });
      write("sprites/spr_vfx_react_hanfeng.json", { ...baseSprite, id: "spr_vfx_react_hanfeng", paletteLayer: "element_vfx" });
      write("element-reactions.json", readJson(path.join(FIXTURES_DIR, "valid", "element-reaction.valid.json")));
      write("projectiles/proj_player_qingfeng.json", readJson(path.join(FIXTURES_DIR, "valid", "projectile.valid.json")));
      write("weapons/wpn_qingfeng_sword.json", baseWeapon);
      write("weapons/wpn_guishui_staff.json", { ...baseWeapon, id: "wpn_guishui_staff", element: "water" });
      write("weapons/wpn_god_taiyi_frost_sword.json", {
        ...baseWeapon,
        id: "wpn_god_taiyi_frost_sword",
        rarity: "gold",
        element: "metal",
        secondaryElement: "water",
      });
      write("pets.json", readJson(path.join(FIXTURES_DIR, "valid", "pet.valid.json")));
      write("weapon-fusions.json", readJson(path.join(FIXTURES_DIR, "valid", "weapon-fusion.valid.json")));

      const okRes = validateDataDirectory({ dataDir: tmpDir });
      expect(okRes.ok, okRes.errors.map((e) => e.message).join("\n")).toBe(true);
      expect(okRes.countsBySchema["pet"]).toBe(1);
      expect(okRes.countsBySchema["weapon-fusion"]).toBe(1);

      // Inject semantic & cross-reference violations in pets.json and weapon-fusions.json
      const validPets = readJson(path.join(FIXTURES_DIR, "valid", "pet.valid.json")) as {
        pets: Array<Record<string, unknown>>;
        [key: string]: unknown;
      };
      write("pets.json", {
        ...validPets,
        stageExpThresholds: [200, 150], // non-increasing!
        pets: [
          { ...validPets.pets[0], spriteId: "spr_missing_pet_icon" },
          { ...validPets.pets[0] }, // duplicate pet id!
        ],
      });

      const validFusions = readJson(path.join(FIXTURES_DIR, "valid", "weapon-fusion.valid.json")) as {
        recipes: Array<Record<string, unknown>>;
        [key: string]: unknown;
      };
      write("weapon-fusions.json", {
        ...validFusions,
        recipes: [
          {
            ...validFusions.recipes[0],
            primaryElement: "fire", // mismatches wpn_god_taiyi_frost_sword (metal)
            secondaryElement: "fire", // same as primary!
            ingredientWeaponIds: ["wpn_qingfeng_sword", "wpn_missing_material"],
            reactionId: "react_missing_reaction",
            spriteId: "spr_missing_fusion_icon",
          },
          { ...validFusions.recipes[0] }, // duplicate recipe id & resultWeaponId!
        ],
      });

      const badRes = validateDataDirectory({ dataDir: tmpDir });
      expect(badRes.ok).toBe(false);
      expect(badRes.errors.some((e) => e.code === "PET_STAGE_THRESHOLDS_NOT_INCREASING")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_PET_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REFERENCE" && e.schemaName === "pet")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "DUPLICATE_WEAPON_FUSION_ID")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "WEAPON_FUSION_SAME_ELEMENTS")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "WEAPON_FUSION_PRIMARY_ELEMENT_MISMATCH")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REACTION_REFERENCE")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REFERENCE" && e.schemaName === "weapon-fusion")).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

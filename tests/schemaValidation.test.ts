import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  SINGLETON_FILE_TO_SCHEMA,
  createSchemaValidator,
  validateDataDirectory,
  validateElementReactionRules,
  validateEnemyLootRanges,
  validateRoomGeometry,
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
];

function readJson(filePath: string): unknown {
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

describe("JSON Schema Draft 2020-12 data validator (v1.1.0 + v1.2.0 P3 + v1.3.0 v1.1 Sprint 1 — 12 schemas)", () => {
  const registry = createSchemaValidator();

  it("dynamically loads all 8 frozen v1.1 schemas, 2 P3 v1.2 schemas, and 2 v1.3 Sprint 1 schemas from docs/schemas", () => {
    for (const schema of ALL_SCHEMAS) {
      expect(registry.schemaNames).toContain(schema);
    }
    expect(registry.schemaNames).toContain("synergy");
    expect(registry.schemaNames).toContain("meta-unlock");
    expect(registry.schemaNames).toContain("floor-theme");
    expect(registry.schemaNames).toContain("cultivation-art");
    expect(registry.schemaNames.length).toBe(12);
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
});

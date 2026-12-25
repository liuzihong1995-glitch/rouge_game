import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  createSchemaValidator,
  validateDataDirectory,
  validateEnemyLootRanges,
  validateRoomGeometry,
  type SchemaName,
} from "../scripts/data-validator.js";
import {
  SANDBOX_CHARACTER,
  SANDBOX_ENEMIES,
  SANDBOX_PROJECTILES,
  SANDBOX_ROOM,
  SANDBOX_SPRITE_MANIFESTS,
  SANDBOX_WEAPONS,
} from "../src/world/sandboxData.js";

const FIXTURES_DIR = path.resolve(process.cwd(), "tests", "fixtures");
const ALL_SCHEMAS: readonly SchemaName[] = [
  "character",
  "weapon",
  "projectile",
  "enemy",
  "item",
  "room-template",
  "sprite-manifest",
];

function readJson(filePath: string): unknown {
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

describe("JSON Schema Draft 2020-12 data validator", () => {
  const registry = createSchemaValidator();

  it("dynamically loads all 7 frozen schemas from docs/schemas", () => {
    for (const schema of ALL_SCHEMAS) {
      expect(registry.schemaNames).toContain(schema);
    }
    expect(registry.schemaNames.length).toBeGreaterThanOrEqual(7);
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

  it("validates all built-in sandboxData configs against frozen schemas", () => {
    expect(registry.validate("character", SANDBOX_CHARACTER).valid).toBe(true);
    for (const wpn of SANDBOX_WEAPONS) {
      expect(registry.validate("weapon", wpn).valid, wpn.id).toBe(true);
    }
    for (const proj of SANDBOX_PROJECTILES) {
      expect(registry.validate("projectile", proj).valid, proj.id).toBe(true);
    }
    for (const enemy of SANDBOX_ENEMIES) {
      expect(registry.validate("enemy", enemy).valid, enemy.id).toBe(true);
      expect(validateEnemyLootRanges(enemy.id, enemy)).toHaveLength(0);
    }
    expect(registry.validate("room-template", SANDBOX_ROOM).valid).toBe(true);
    expect(validateRoomGeometry(SANDBOX_ROOM.id, SANDBOX_ROOM)).toHaveLength(0);
    for (const spr of SANDBOX_SPRITE_MANIFESTS) {
      expect(registry.validate("sprite-manifest", spr).valid, spr.id).toBe(true);
    }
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

  it("validates a complete linked dataset and catches broken cross-references & geometry bugs", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rouge-dataset-"));
    try {
      const write = (rel: string, obj: unknown) => {
        const full = path.join(tmpDir, rel);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, JSON.stringify(obj, null, 2), "utf-8");
      };

      // Write coherent linked dataset
      write("sprites/spr_char_veteran_marine.json", readJson(path.join(FIXTURES_DIR, "valid", "sprite-manifest.valid.json")));
      write("sprites/spr_wpn_service_pistol.json", {
        ...(readJson(path.join(FIXTURES_DIR, "valid", "sprite-manifest.valid.json")) as Record<string, unknown>),
        id: "spr_wpn_service_pistol",
      });
      write("sprites/spr_enemy_bullet_kin.json", {
        ...(readJson(path.join(FIXTURES_DIR, "valid", "sprite-manifest.valid.json")) as Record<string, unknown>),
        id: "spr_enemy_bullet_kin",
      });
      write("sprites/spr_item_ammo_drop.json", {
        ...(readJson(path.join(FIXTURES_DIR, "valid", "sprite-manifest.valid.json")) as Record<string, unknown>),
        id: "spr_item_ammo_drop",
      });
      write("projectiles/proj_player_pistol.json", readJson(path.join(FIXTURES_DIR, "valid", "projectile.valid.json")));
      write("weapons/wpn_service_pistol.json", readJson(path.join(FIXTURES_DIR, "valid", "weapon.valid.json")));
      write("items/item_ammo_drop.json", readJson(path.join(FIXTURES_DIR, "valid", "item.valid.json")));
      write("characters/char_veteran_marine.json", readJson(path.join(FIXTURES_DIR, "valid", "character.valid.json")));
      write("enemies/enemy_bullet_kin.json", readJson(path.join(FIXTURES_DIR, "valid", "enemy.valid.json")));
      write("rooms/room_combat_test_01.json", readJson(path.join(FIXTURES_DIR, "valid", "room-template.valid.json")));

      const okRes = validateDataDirectory({ dataDir: tmpDir });
      expect(okRes.ok, okRes.errors.map((e) => e.message).join("\n")).toBe(true);
      expect(okRes.filesChecked).toBe(10);

      // Break cross-reference & room geometry
      write("rooms/room_combat_test_01.json", {
        ...(readJson(path.join(FIXTURES_DIR, "valid", "room-template.valid.json")) as Record<string, unknown>),
        widthTiles: 10, // mismatches 9-char grid rows
        waves: [
          {
            waveIndex: 0,
            trigger: "on_enter",
            spawns: [{ enemyId: "enemy_nonexistent", tileX: 6, tileY: 3 }],
          },
        ],
      });

      const badRes = validateDataDirectory({ dataDir: tmpDir });
      expect(badRes.ok).toBe(false);
      expect(badRes.errors.some((e) => e.code === "ROOM_GRID_WIDTH_MISMATCH")).toBe(true);
      expect(badRes.errors.some((e) => e.code === "BROKEN_REFERENCE")).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

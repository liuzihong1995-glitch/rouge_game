import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020, { type ErrorObject, type ValidateFunction } from "ajv/dist/2020";
import addFormats from "ajv-formats";

export type SchemaName =
  | "character"
  | "element-reaction"
  | "weapon"
  | "projectile"
  | "enemy"
  | "item"
  | "room-template"
  | "sprite-manifest"
  | "synergy"
  | "meta-unlock"
  | "floor-theme"
  | "cultivation-art"
  | "forge-affix"
  | "tower-anomaly"
  | "encounter-event"
  | "achievement"
  | "pet"
  | "weapon-fusion";

export const DIRECTORY_TO_SCHEMA: Readonly<Record<string, SchemaName>> = {
  characters: "character",
  weapons: "weapon",
  projectiles: "projectile",
  enemies: "enemy",
  items: "item",
  rooms: "room-template",
  sprites: "sprite-manifest",
};

export const SINGLETON_FILE_TO_SCHEMA: Readonly<Record<string, SchemaName>> = {
  "element-reactions.json": "element-reaction",
  "synergies.json": "synergy",
  "meta-unlocks.json": "meta-unlock",
  "floors.json": "floor-theme",
  "cultivation-arts.json": "cultivation-art",
  "forge-affixes.json": "forge-affix",
  "tower-anomalies.json": "tower-anomaly",
  "encounters.json": "encounter-event",
  "achievements.json": "achievement",
  "pets.json": "pet",
  "weapon-fusions.json": "weapon-fusion",
};

export interface ValidationIssue {
  filePath: string;
  schemaName?: string;
  code: string;
  message: string;
}

export interface EntityValidationResult {
  valid: boolean;
  errors: string[];
}

export interface DirectoryValidationResult {
  ok: boolean;
  skippedEmpty: boolean;
  message: string;
  schemasLoaded: string[];
  filesChecked: number;
  countsBySchema: Record<string, number>;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export interface SchemaValidatorRegistry {
  schemasDir: string;
  schemaNames: string[];
  validate(schemaName: string, data: unknown): EntityValidationResult;
}

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = path.resolve(SCRIPT_DIR, "..");
export const DEFAULT_SCHEMAS_DIR = path.join(DEFAULT_REPO_ROOT, "docs", "schemas");
export const DEFAULT_DATA_DIR = path.join(DEFAULT_REPO_ROOT, "data");

function formatAjvError(err: ErrorObject): string {
  const location = err.instancePath && err.instancePath.length > 0 ? err.instancePath : "/";
  const details = err.params ? ` (${JSON.stringify(err.params)})` : "";
  return `${location}: ${err.message ?? "validation failed"}${details}`;
}

/**
 * Dynamically loads and compiles every `*.schema.json` file in `schemasDir`
 * using JSON Schema Draft 2020-12. No schema field structures are hardcoded.
 */
export function createSchemaValidator(
  schemasDir: string = DEFAULT_SCHEMAS_DIR,
): SchemaValidatorRegistry {
  if (!fs.existsSync(schemasDir)) {
    throw new Error(`Schemas directory not found: ${schemasDir}`);
  }

  const ajv = new Ajv2020({
    allErrors: true,
    strict: false,
    allowUnionTypes: true,
  });
  addFormats(ajv);

  const entries = fs
    .readdirSync(schemasDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".schema.json"))
    .sort((a, b) => a.name.localeCompare(b.name));

  const validators = new Map<string, ValidateFunction>();
  const schemaNames: string[] = [];

  for (const entry of entries) {
    const schemaName = entry.name.replace(/\.schema\.json$/, "");
    const fullPath = path.join(schemasDir, entry.name);
    const raw = fs.readFileSync(fullPath, "utf-8");
    const schemaObj = JSON.parse(raw) as Record<string, unknown>;
    const validateFn = ajv.compile(schemaObj);
    validators.set(schemaName, validateFn);
    schemaNames.push(schemaName);
  }

  return {
    schemasDir,
    schemaNames,
    validate(schemaName: string, data: unknown): EntityValidationResult {
      const fn = validators.get(schemaName);
      if (!fn) {
        return {
          valid: false,
          errors: [`Unknown schema "${schemaName}". Available: ${schemaNames.join(", ")}`],
        };
      }
      const ok = Boolean(fn(data));
      if (ok) {
        return { valid: true, errors: [] };
      }
      return {
        valid: false,
        errors: (fn.errors ?? []).map(formatAjvError),
      };
    },
  };
}

export function validateEntityAgainstSchema(
  schemaName: string,
  data: unknown,
  schemasDir: string = DEFAULT_SCHEMAS_DIR,
): EntityValidationResult {
  const registry = createSchemaValidator(schemasDir);
  return registry.validate(schemaName, data);
}

function collectJsonFiles(rootDir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(rootDir)) {
    return results;
  }

  const stack = [rootDir];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) {
      continue;
    }
    const entries = fs.readdirSync(current, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(".json")) {
        results.push(fullPath);
      }
    }
  }

  results.sort((a, b) => a.localeCompare(b));
  return results;
}

function resolveSchemaForDataFile(
  relPath: string,
  availableSchemas: readonly string[],
): string | null {
  const normalized = relPath.split(path.sep).join("/");
  const segments = normalized.split("/");

  // Root-level singleton files (e.g. data/element-reactions.json)
  if (segments.length === 1) {
    const fileName = segments[0]!;
    const explicitSingleton = SINGLETON_FILE_TO_SCHEMA[fileName];
    if (explicitSingleton && availableSchemas.includes(explicitSingleton)) {
      return explicitSingleton;
    }
    const stem = fileName.replace(/\.json$/, "");
    if (availableSchemas.includes(stem)) {
      return stem;
    }
    const singularStem = stem.endsWith("s") ? stem.slice(0, -1) : stem;
    if (availableSchemas.includes(singularStem)) {
      return singularStem;
    }
    return null;
  }

  const topDir = segments[0];
  if (!topDir) {
    return null;
  }

  const explicit = DIRECTORY_TO_SCHEMA[topDir];
  if (explicit && availableSchemas.includes(explicit)) {
    return explicit;
  }

  if (availableSchemas.includes(topDir)) {
    return topDir;
  }
  const singular = topDir.endsWith("s") ? topDir.slice(0, -1) : topDir;
  if (availableSchemas.includes(singular)) {
    return singular;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Validates WuXing counterMatrix (no self-loops, bijection across 5 elements) and
 * reaction uniqueness (unique reaction IDs and unique unordered triggerElements pairs).
 */
export function validateElementReactionRules(
  filePath: string,
  data: unknown,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data)) {
    return issues;
  }

  if (isRecord(data.counterMatrix)) {
    const matrix = data.counterMatrix;
    const seenTargets = new Set<string>();
    for (const [attacker, target] of Object.entries(matrix)) {
      if (typeof target !== "string") continue;
      if (attacker === target) {
        issues.push({
          filePath,
          schemaName: "element-reaction",
          code: "WUXING_COUNTER_SELF_LOOP",
          message: `counterMatrix["${attacker}"] cannot counter itself ("${target}")`,
        });
      }
      if (seenTargets.has(target)) {
        issues.push({
          filePath,
          schemaName: "element-reaction",
          code: "WUXING_COUNTER_DUPLICATE_TARGET",
          message: `counterMatrix has duplicate countered target "${target}"`,
        });
      }
      seenTargets.add(target);
    }
  }

  if (Array.isArray(data.reactions)) {
    const seenIds = new Set<string>();
    const seenPairs = new Map<string, string>();
    for (let i = 0; i < data.reactions.length; i++) {
      const r = data.reactions[i];
      if (!isRecord(r)) continue;
      const rid = typeof r.id === "string" ? r.id : `reactions[${i}]`;
      if (typeof r.id === "string") {
        if (seenIds.has(r.id)) {
          issues.push({
            filePath,
            schemaName: "element-reaction",
            code: "DUPLICATE_REACTION_ID",
            message: `Duplicate reaction id "${r.id}" in reactions array`,
          });
        }
        seenIds.add(r.id);
      }

      if (Array.isArray(r.triggerElements) && r.triggerElements.length === 2) {
        const pairKey = [...r.triggerElements].map(String).sort().join("+");
        const prev = seenPairs.get(pairKey);
        if (prev) {
          issues.push({
            filePath,
            schemaName: "element-reaction",
            code: "DUPLICATE_REACTION_TRIGGER_PAIR",
            message: `Reaction "${rid}" duplicates unordered triggerElements pair [${pairKey}] already used by "${prev}"`,
          });
        } else {
          seenPairs.set(pairKey, rid);
        }
      }
    }
  }

  return issues;
}

export function validateRoomGeometry(filePath: string, data: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data)) {
    return issues;
  }

  const widthTiles = typeof data.widthTiles === "number" ? data.widthTiles : null;
  const heightTiles = typeof data.heightTiles === "number" ? data.heightTiles : null;
  const grid = Array.isArray(data.grid) ? data.grid : null;

  if (widthTiles === null || heightTiles === null || grid === null) {
    return issues;
  }

  if (grid.length !== heightTiles) {
    issues.push({
      filePath,
      schemaName: "room-template",
      code: "ROOM_GRID_HEIGHT_MISMATCH",
      message: `grid.length (${grid.length}) must equal heightTiles (${heightTiles})`,
    });
  }

  for (let rowIdx = 0; rowIdx < grid.length; rowIdx++) {
    const row = grid[rowIdx];
    if (typeof row === "string" && row.length !== widthTiles) {
      issues.push({
        filePath,
        schemaName: "room-template",
        code: "ROOM_GRID_WIDTH_MISMATCH",
        message: `grid[${rowIdx}].length (${row.length}) must equal widthTiles (${widthTiles})`,
      });
    }
  }

  const checkCoord = (label: string, tileX: unknown, tileY: unknown) => {
    if (typeof tileX !== "number" || typeof tileY !== "number") {
      return;
    }
    if (tileX < 0 || tileX >= widthTiles || tileY < 0 || tileY >= heightTiles) {
      issues.push({
        filePath,
        schemaName: "room-template",
        code: "ROOM_COORD_OUT_OF_BOUNDS",
        message: `${label} (${tileX}, ${tileY}) out of bounds [0..${widthTiles - 1}] x [0..${heightTiles - 1}]`,
      });
    }
  };

  if (Array.isArray(data.doors)) {
    data.doors.forEach((door, i) => {
      if (isRecord(door)) {
        checkCoord(`doors[${i}]`, door.tileX, door.tileY);
      }
    });
  }

  if (Array.isArray(data.props)) {
    data.props.forEach((prop, i) => {
      if (isRecord(prop)) {
        checkCoord(`props[${i}]`, prop.tileX, prop.tileY);
        const pw = typeof prop.widthTiles === "number" ? prop.widthTiles : 1;
        const ph = typeof prop.heightTiles === "number" ? prop.heightTiles : 1;
        if (typeof prop.tileX === "number" && typeof prop.tileY === "number") {
          if (prop.tileX + pw > widthTiles || prop.tileY + ph > heightTiles) {
            issues.push({
              filePath,
              schemaName: "room-template",
              code: "ROOM_PROP_EXTENTS_OUT_OF_BOUNDS",
              message: `props[${i}] span (${prop.tileX}..${prop.tileX + pw - 1}, ${prop.tileY}..${prop.tileY + ph - 1}) exceeds room bounds`,
            });
          }
        }
      }
    });
  }

  if (Array.isArray(data.waves)) {
    data.waves.forEach((wave, wi) => {
      if (isRecord(wave) && Array.isArray(wave.spawns)) {
        wave.spawns.forEach((spawn, si) => {
          if (isRecord(spawn)) {
            checkCoord(`waves[${wi}].spawns[${si}]`, spawn.tileX, spawn.tileY);
          }
        });
      }
    });
  }

  return issues;
}

export function validateEnemyLootRanges(filePath: string, data: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data) || !isRecord(data.lootTable)) {
    return issues;
  }

  const loot = data.lootTable;
  if (typeof loot.coinMin === "number" && typeof loot.coinMax === "number") {
    if (loot.coinMax < loot.coinMin) {
      issues.push({
        filePath,
        schemaName: "enemy",
        code: "ENEMY_LOOT_COIN_RANGE",
        message: `lootTable.coinMax (${loot.coinMax}) must be >= coinMin (${loot.coinMin})`,
      });
    }
  }

  if (Array.isArray(loot.drops)) {
    loot.drops.forEach((drop, idx) => {
      if (!isRecord(drop)) {
        return;
      }
      const minCount = typeof drop.minCount === "number" ? drop.minCount : 1;
      const maxCount = typeof drop.maxCount === "number" ? drop.maxCount : 1;
      if (maxCount < minCount) {
        issues.push({
          filePath,
          schemaName: "enemy",
          code: "ENEMY_LOOT_DROP_RANGE",
          message: `lootTable.drops[${idx}].maxCount (${maxCount}) must be >= minCount (${minCount})`,
        });
      }
    });
  }

  return issues;
}

export function validateSynergyRules(filePath: string, data: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data) || !Array.isArray(data.synergies)) {
    return issues;
  }

  const seenIds = new Set<string>();
  for (let i = 0; i < data.synergies.length; i++) {
    const entry = data.synergies[i];
    if (!isRecord(entry) || typeof entry.id !== "string") continue;
    if (seenIds.has(entry.id)) {
      issues.push({
        filePath,
        schemaName: "synergy",
        code: "DUPLICATE_SYNERGY_ID",
        message: `Duplicate synergy id "${entry.id}" in synergies array`,
      });
    }
    seenIds.add(entry.id);
  }
  return issues;
}

export function validateMetaUnlockRules(filePath: string, data: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data) || !Array.isArray(data.unlocks)) {
    return issues;
  }

  const seenIds = new Set<string>();
  for (let i = 0; i < data.unlocks.length; i++) {
    const entry = data.unlocks[i];
    if (!isRecord(entry) || typeof entry.id !== "string") continue;
    if (seenIds.has(entry.id)) {
      issues.push({
        filePath,
        schemaName: "meta-unlock",
        code: "DUPLICATE_META_UNLOCK_ID",
        message: `Duplicate meta unlock id "${entry.id}" in unlocks array`,
      });
    }
    seenIds.add(entry.id);
  }
  return issues;
}

export function validateFloorThemeRules(filePath: string, data: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data) || !Array.isArray(data.floors)) {
    return issues;
  }

  const seenIds = new Set<string>();
  const seenIndices = new Set<number>();
  for (let i = 0; i < data.floors.length; i++) {
    const entry = data.floors[i];
    if (!isRecord(entry)) continue;
    if (typeof entry.id === "string") {
      if (seenIds.has(entry.id)) {
        issues.push({
          filePath,
          schemaName: "floor-theme",
          code: "DUPLICATE_FLOOR_ID",
          message: `Duplicate floor id "${entry.id}" in floors array`,
        });
      }
      seenIds.add(entry.id);
    }
    if (typeof entry.floorIndex === "number") {
      if (seenIndices.has(entry.floorIndex)) {
        issues.push({
          filePath,
          schemaName: "floor-theme",
          code: "DUPLICATE_FLOOR_INDEX",
          message: `Duplicate floorIndex ${entry.floorIndex} in floors array`,
        });
      }
      seenIndices.add(entry.floorIndex);
    }
  }

  const sortedIndices = [...seenIndices].sort((a, b) => a - b);
  for (let i = 0; i < sortedIndices.length; i++) {
    if (sortedIndices[i] !== i + 1) {
      issues.push({
        filePath,
        schemaName: "floor-theme",
        code: "NON_CONSECUTIVE_FLOOR_INDEX",
        message: `floors[].floorIndex must cover consecutive 1..${sortedIndices.length}, got [${sortedIndices.join(", ")}]`,
      });
      break;
    }
  }

  return issues;
}

export function validateCultivationArtRules(filePath: string, data: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data)) {
    return issues;
  }

  if (Array.isArray(data.realms)) {
    const seenRealmIds = new Set<string>();
    const seenLevels = new Set<number>();
    const realmsByLevel: Array<{ level: number; expRequired: number; id: string }> = [];

    for (let i = 0; i < data.realms.length; i++) {
      const r = data.realms[i];
      if (!isRecord(r)) continue;
      const rid = typeof r.id === "string" ? r.id : `realms[${i}]`;
      if (typeof r.id === "string") {
        if (seenRealmIds.has(r.id)) {
          issues.push({
            filePath,
            schemaName: "cultivation-art",
            code: "DUPLICATE_REALM_ID",
            message: `Duplicate realm id "${r.id}" in realms array`,
          });
        }
        seenRealmIds.add(r.id);
      }
      if (typeof r.level === "number") {
        if (seenLevels.has(r.level)) {
          issues.push({
            filePath,
            schemaName: "cultivation-art",
            code: "DUPLICATE_REALM_LEVEL",
            message: `Duplicate realm level ${r.level} in realms array`,
          });
        }
        seenLevels.add(r.level);
        if (typeof r.expRequired === "number") {
          realmsByLevel.push({ level: r.level, expRequired: r.expRequired, id: rid });
        }
      }
    }

    realmsByLevel.sort((a, b) => a.level - b.level);
    for (let i = 1; i < realmsByLevel.length; i++) {
      const prev = realmsByLevel[i - 1]!;
      const curr = realmsByLevel[i]!;
      if (curr.expRequired < prev.expRequired) {
        issues.push({
          filePath,
          schemaName: "cultivation-art",
          code: "REALM_EXP_NOT_INCREASING",
          message: `Realm "${curr.id}" (level ${curr.level}) expRequired (${curr.expRequired}) must be >= level ${prev.level} (${prev.expRequired})`,
        });
      }
    }
  }

  if (Array.isArray(data.arts)) {
    const seenArtIds = new Set<string>();
    for (let i = 0; i < data.arts.length; i++) {
      const a = data.arts[i];
      if (!isRecord(a) || typeof a.id !== "string") continue;
      if (seenArtIds.has(a.id)) {
        issues.push({
          filePath,
          schemaName: "cultivation-art",
          code: "DUPLICATE_CULTIVATION_ART_ID",
          message: `Duplicate cultivation art id "${a.id}" in arts array`,
        });
      }
      seenArtIds.add(a.id);
    }
  }

  return issues;
}

const GENERATION_CYCLE_NEXT: Readonly<Record<string, string>> = {
  wood: "fire",
  fire: "earth",
  earth: "metal",
  metal: "water",
  water: "wood",
};

export function validateForgeAffixRules(filePath: string, data: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data)) {
    return issues;
  }

  if (Array.isArray(data.generationLinks)) {
    const seenLinkIds = new Set<string>();
    const seenPairs = new Set<string>();
    for (let i = 0; i < data.generationLinks.length; i++) {
      const link = data.generationLinks[i];
      if (!isRecord(link)) continue;
      if (typeof link.id === "string") {
        if (seenLinkIds.has(link.id)) {
          issues.push({
            filePath,
            schemaName: "forge-affix",
            code: "DUPLICATE_GENERATION_LINK_ID",
            message: `Duplicate generationLink id "${link.id}" in generationLinks array`,
          });
        }
        seenLinkIds.add(link.id);
      }
      if (typeof link.fromElement === "string" && typeof link.toElement === "string") {
        if (GENERATION_CYCLE_NEXT[link.fromElement] !== link.toElement) {
          issues.push({
            filePath,
            schemaName: "forge-affix",
            code: "INVALID_GENERATION_LINK_CYCLE",
            message: `generationLinks[${i}] ("${link.fromElement}" -> "${link.toElement}") violates WuXing generation cycle (expected "${GENERATION_CYCLE_NEXT[link.fromElement] ?? "unknown"}")`,
          });
        }
        const pairKey = `${link.fromElement}->${link.toElement}`;
        if (seenPairs.has(pairKey)) {
          issues.push({
            filePath,
            schemaName: "forge-affix",
            code: "DUPLICATE_GENERATION_LINK_PAIR",
            message: `Duplicate generationLink pair "${pairKey}" in generationLinks array`,
          });
        }
        seenPairs.add(pairKey);
      }
    }
  }

  if (Array.isArray(data.spiritOrbs)) {
    const seenOrbIds = new Set<string>();
    const seenOrbElements = new Set<string>();
    for (let i = 0; i < data.spiritOrbs.length; i++) {
      const orb = data.spiritOrbs[i];
      if (!isRecord(orb)) continue;
      if (typeof orb.id === "string") {
        if (seenOrbIds.has(orb.id)) {
          issues.push({
            filePath,
            schemaName: "forge-affix",
            code: "DUPLICATE_SPIRIT_ORB_ID",
            message: `Duplicate spiritOrb id "${orb.id}" in spiritOrbs array`,
          });
        }
        seenOrbIds.add(orb.id);
      }
      if (typeof orb.element === "string") {
        if (seenOrbElements.has(orb.element)) {
          issues.push({
            filePath,
            schemaName: "forge-affix",
            code: "DUPLICATE_SPIRIT_ORB_ELEMENT",
            message: `Duplicate spiritOrb element "${orb.element}" in spiritOrbs array`,
          });
        }
        seenOrbElements.add(orb.element);
      }
    }
  }

  if (Array.isArray(data.affixes)) {
    const seenAffixIds = new Set<string>();
    for (let i = 0; i < data.affixes.length; i++) {
      const affix = data.affixes[i];
      if (!isRecord(affix) || typeof affix.id !== "string") continue;
      if (seenAffixIds.has(affix.id)) {
        issues.push({
          filePath,
          schemaName: "forge-affix",
          code: "DUPLICATE_FORGE_AFFIX_ID",
          message: `Duplicate forge affix id "${affix.id}" in affixes array`,
        });
      }
      seenAffixIds.add(affix.id);
    }
  }

  return issues;
}

export function validateTowerAnomalyRules(filePath: string, data: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data) || !Array.isArray(data.anomalies)) {
    return issues;
  }

  const seenIds = new Set<string>();
  for (let i = 0; i < data.anomalies.length; i++) {
    const entry = data.anomalies[i];
    if (!isRecord(entry) || typeof entry.id !== "string") continue;
    if (seenIds.has(entry.id)) {
      issues.push({
        filePath,
        schemaName: "tower-anomaly",
        code: "DUPLICATE_TOWER_ANOMALY_ID",
        message: `Duplicate tower anomaly id "${entry.id}" in anomalies array`,
      });
    }
    seenIds.add(entry.id);
  }

  return issues;
}

export function validateEncounterEventRules(
  filePath: string,
  data: unknown,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data)) {
    return issues;
  }

  const definedNpcIds = new Set<string>();
  const seenBlessingIds = new Set<string>();
  if (Array.isArray(data.hubNpcs)) {
    for (let i = 0; i < data.hubNpcs.length; i++) {
      const npc = data.hubNpcs[i];
      if (!isRecord(npc)) continue;
      if (typeof npc.npcId === "string") {
        if (definedNpcIds.has(npc.npcId)) {
          issues.push({
            filePath,
            schemaName: "encounter-event",
            code: "DUPLICATE_HUB_NPC_ID",
            message: `Duplicate hubNpc npcId "${npc.npcId}" in hubNpcs array`,
          });
        }
        definedNpcIds.add(npc.npcId);
      }
      if (typeof npc.blessingId === "string") {
        if (seenBlessingIds.has(npc.blessingId)) {
          issues.push({
            filePath,
            schemaName: "encounter-event",
            code: "DUPLICATE_HUB_NPC_BLESSING_ID",
            message: `Duplicate hubNpc blessingId "${npc.blessingId}" in hubNpcs array`,
          });
        }
        seenBlessingIds.add(npc.blessingId);
      }
    }
  }

  if (Array.isArray(data.encounters)) {
    const seenEncIds = new Set<string>();
    for (let ei = 0; ei < data.encounters.length; ei++) {
      const enc = data.encounters[ei];
      if (!isRecord(enc)) continue;
      if (typeof enc.id === "string") {
        if (seenEncIds.has(enc.id)) {
          issues.push({
            filePath,
            schemaName: "encounter-event",
            code: "DUPLICATE_ENCOUNTER_ID",
            message: `Duplicate encounter id "${enc.id}" in encounters array`,
          });
        }
        seenEncIds.add(enc.id);
      }
      if (typeof enc.npcRescueId === "string" && !definedNpcIds.has(enc.npcRescueId)) {
        issues.push({
          filePath,
          schemaName: "encounter-event",
          code: "BROKEN_ENCOUNTER_NPC_REFERENCE",
          message: `encounters[${ei}].npcRescueId "${enc.npcRescueId}" is not defined in hubNpcs[]`,
        });
      }
      if (Array.isArray(enc.choices)) {
        const seenChoiceIds = new Set<string>();
        for (let ci = 0; ci < enc.choices.length; ci++) {
          const ch = enc.choices[ci];
          if (!isRecord(ch)) continue;
          if (typeof ch.id === "string") {
            if (seenChoiceIds.has(ch.id)) {
              issues.push({
                filePath,
                schemaName: "encounter-event",
                code: "DUPLICATE_ENCOUNTER_CHOICE_ID",
                message: `Duplicate choice id "${ch.id}" in encounters[${ei}].choices`,
              });
            }
            seenChoiceIds.add(ch.id);
          }
          if (Array.isArray(ch.outcomes)) {
            for (let oi = 0; oi < ch.outcomes.length; oi++) {
              const out = ch.outcomes[oi];
              if (!isRecord(out) || !isRecord(out.effects)) continue;
              if (
                typeof out.effects.rescueNpcId === "string" &&
                !definedNpcIds.has(out.effects.rescueNpcId)
              ) {
                issues.push({
                  filePath,
                  schemaName: "encounter-event",
                  code: "BROKEN_ENCOUNTER_NPC_REFERENCE",
                  message: `encounters[${ei}].choices[${ci}].outcomes[${oi}].effects.rescueNpcId "${out.effects.rescueNpcId}" is not defined in hubNpcs[]`,
                });
              }
            }
          }
        }
      }
    }
  }

  return issues;
}

export function validateAchievementRules(
  filePath: string,
  data: unknown,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data) || !Array.isArray(data.achievements)) {
    return issues;
  }

  const seenIds = new Set<string>();
  for (let i = 0; i < data.achievements.length; i++) {
    const entry = data.achievements[i];
    if (!isRecord(entry) || typeof entry.id !== "string") continue;
    if (seenIds.has(entry.id)) {
      issues.push({
        filePath,
        schemaName: "achievement",
        code: "DUPLICATE_ACHIEVEMENT_ID",
        message: `Duplicate achievement id "${entry.id}" in achievements array`,
      });
    }
    seenIds.add(entry.id);
  }

  return issues;
}

export function validatePetRules(filePath: string, data: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data)) {
    return issues;
  }

  if (Array.isArray(data.stageExpThresholds) && data.stageExpThresholds.length === 2) {
    const t2 = data.stageExpThresholds[0];
    const t3 = data.stageExpThresholds[1];
    if (typeof t2 === "number" && typeof t3 === "number" && t3 <= t2) {
      issues.push({
        filePath,
        schemaName: "pet",
        code: "PET_STAGE_THRESHOLDS_NOT_INCREASING",
        message: `stageExpThresholds[1] (${t3}) must be strictly greater than stageExpThresholds[0] (${t2})`,
      });
    }
  }

  if (Array.isArray(data.pets)) {
    const seenIds = new Set<string>();
    for (let i = 0; i < data.pets.length; i++) {
      const pet = data.pets[i];
      if (!isRecord(pet)) continue;
      if (typeof pet.id === "string") {
        if (seenIds.has(pet.id)) {
          issues.push({
            filePath,
            schemaName: "pet",
            code: "DUPLICATE_PET_ID",
            message: `Duplicate pet id "${pet.id}" in pets array`,
          });
        }
        seenIds.add(pet.id);
      }
      if (Array.isArray(pet.stages)) {
        const stages = pet.stages.map((s) => (isRecord(s) ? s.stage : null));
        if (stages.length !== 3 || stages[0] !== 1 || stages[1] !== 2 || stages[2] !== 3) {
          issues.push({
            filePath,
            schemaName: "pet",
            code: "INVALID_PET_STAGE_SEQUENCE",
            message: `pets[${i}].stages must sequentially cover stages [1, 2, 3], got [${stages.join(", ")}]`,
          });
        }
      }
    }
  }

  return issues;
}

export function validateWeaponFusionRules(filePath: string, data: unknown): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!isRecord(data) || !Array.isArray(data.recipes)) {
    return issues;
  }

  const seenIds = new Set<string>();
  const seenResultIds = new Set<string>();
  for (let i = 0; i < data.recipes.length; i++) {
    const recipe = data.recipes[i];
    if (!isRecord(recipe)) continue;
    const rid = typeof recipe.id === "string" ? recipe.id : `recipes[${i}]`;
    if (typeof recipe.id === "string") {
      if (seenIds.has(recipe.id)) {
        issues.push({
          filePath,
          schemaName: "weapon-fusion",
          code: "DUPLICATE_WEAPON_FUSION_ID",
          message: `Duplicate weapon fusion recipe id "${recipe.id}" in recipes array`,
        });
      }
      seenIds.add(recipe.id);
    }
    if (typeof recipe.resultWeaponId === "string") {
      if (seenResultIds.has(recipe.resultWeaponId)) {
        issues.push({
          filePath,
          schemaName: "weapon-fusion",
          code: "DUPLICATE_WEAPON_FUSION_RESULT",
          message: `Duplicate resultWeaponId "${recipe.resultWeaponId}" in recipes array`,
        });
      }
      seenResultIds.add(recipe.resultWeaponId);
    }
    if (
      typeof recipe.primaryElement === "string" &&
      typeof recipe.secondaryElement === "string" &&
      recipe.primaryElement === recipe.secondaryElement
    ) {
      issues.push({
        filePath,
        schemaName: "weapon-fusion",
        code: "WEAPON_FUSION_SAME_ELEMENTS",
        message: `Recipe "${rid}" primaryElement and secondaryElement cannot both be "${recipe.primaryElement}"`,
      });
    }
    if (Array.isArray(recipe.ingredientWeaponIds) && recipe.ingredientWeaponIds.length === 2) {
      const [ing0, ing1] = recipe.ingredientWeaponIds;
      if (typeof ing0 === "string" && typeof ing1 === "string" && ing0 === ing1) {
        issues.push({
          filePath,
          schemaName: "weapon-fusion",
          code: "WEAPON_FUSION_DUPLICATE_INGREDIENT",
          message: `Recipe "${rid}" ingredientWeaponIds must be two distinct weapons (got "${ing0}" twice)`,
        });
      }
      if (
        typeof recipe.resultWeaponId === "string" &&
        (ing0 === recipe.resultWeaponId || ing1 === recipe.resultWeaponId)
      ) {
        issues.push({
          filePath,
          schemaName: "weapon-fusion",
          code: "WEAPON_FUSION_SELF_INGREDIENT",
          message: `Recipe "${rid}" resultWeaponId "${recipe.resultWeaponId}" cannot also be an ingredient`,
        });
      }
    }
  }

  return issues;
}

export function validateWeaponAmmoConsistency(
  filePath: string,
  data: unknown,
): ValidationIssue[] {
  const warnings: ValidationIssue[] = [];
  if (!isRecord(data)) {
    return warnings;
  }

  const infiniteAmmo = data.infiniteAmmo;
  const magazineSize = data.magazineSize;
  const maxReserveAmmo = data.maxReserveAmmo;

  if (
    infiniteAmmo === false &&
    typeof magazineSize === "number" &&
    typeof maxReserveAmmo === "number" &&
    maxReserveAmmo < magazineSize
  ) {
    warnings.push({
      filePath,
      schemaName: "weapon",
      code: "WEAPON_RESERVE_LESS_THAN_MAGAZINE",
      message: `maxReserveAmmo (${maxReserveAmmo}) is less than magazineSize (${magazineSize})`,
    });
  }

  if (infiniteAmmo === true && typeof maxReserveAmmo === "number" && maxReserveAmmo !== 0) {
    warnings.push({
      filePath,
      schemaName: "weapon",
      code: "WEAPON_INFINITE_NONZERO_RESERVE",
      message: `infiniteAmmo is true, recommended maxReserveAmmo is 0 (got ${maxReserveAmmo})`,
    });
  }

  return warnings;
}

interface ParsedRecord {
  filePath: string;
  relPath: string;
  schemaName: string;
  data: Record<string, unknown>;
}

export function validateDataDirectory(options?: {
  dataDir?: string;
  schemasDir?: string;
  checkCrossReferences?: boolean;
}): DirectoryValidationResult {
  const dataDir = options?.dataDir ?? DEFAULT_DATA_DIR;
  const schemasDir = options?.schemasDir ?? DEFAULT_SCHEMAS_DIR;
  const checkCrossReferences = options?.checkCrossReferences ?? true;

  const registry = createSchemaValidator(schemasDir);
  const countsBySchema: Record<string, number> = {};
  for (const name of registry.schemaNames) {
    countsBySchema[name] = 0;
  }

  if (!fs.existsSync(dataDir)) {
    return {
      ok: true,
      skippedEmpty: true,
      message: `Data directory "${dataDir}" does not exist yet; skipping validation (0 files checked).`,
      schemasLoaded: registry.schemaNames,
      filesChecked: 0,
      countsBySchema,
      errors: [],
      warnings: [],
    };
  }

  const jsonFiles = collectJsonFiles(dataDir);
  if (jsonFiles.length === 0) {
    return {
      ok: true,
      skippedEmpty: true,
      message: `Data directory "${dataDir}" contains no JSON files yet; skipping validation (0 files checked).`,
      schemasLoaded: registry.schemaNames,
      filesChecked: 0,
      countsBySchema,
      errors: [],
      warnings: [],
    };
  }

  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const validRecords: ParsedRecord[] = [];

  for (const fullPath of jsonFiles) {
    const relPath = path.relative(dataDir, fullPath);
    const schemaName = resolveSchemaForDataFile(relPath, registry.schemaNames);

    if (!schemaName) {
      errors.push({
        filePath: relPath,
        code: "UNKNOWN_DATA_CATEGORY",
        message: `Cannot map "${relPath}" to any schema in ${schemasDir}`,
      });
      continue;
    }

    let parsed: unknown;
    try {
      const content = fs.readFileSync(fullPath, "utf-8");
      parsed = JSON.parse(content);
    } catch (err) {
      errors.push({
        filePath: relPath,
        schemaName,
        code: "INVALID_JSON",
        message: err instanceof Error ? err.message : String(err),
      });
      continue;
    }

    countsBySchema[schemaName] = (countsBySchema[schemaName] ?? 0) + 1;

    const result = registry.validate(schemaName, parsed);
    if (!result.valid) {
      for (const errMsg of result.errors) {
        errors.push({
          filePath: relPath,
          schemaName,
          code: "SCHEMA_VALIDATION_ERROR",
          message: errMsg,
        });
      }
      continue;
    }

    if (isRecord(parsed)) {
      const fileStem = path.basename(fullPath, ".json");
      if (typeof parsed.id === "string" && parsed.id !== fileStem) {
        errors.push({
          filePath: relPath,
          schemaName,
          code: "ID_FILENAME_MISMATCH",
          message: `Entity id "${parsed.id}" does not match filename "${fileStem}.json"`,
        });
      }

      if (schemaName === "element-reaction") {
        errors.push(...validateElementReactionRules(relPath, parsed));
      }
      if (schemaName === "synergy") {
        errors.push(...validateSynergyRules(relPath, parsed));
      }
      if (schemaName === "meta-unlock") {
        errors.push(...validateMetaUnlockRules(relPath, parsed));
      }
      if (schemaName === "floor-theme") {
        errors.push(...validateFloorThemeRules(relPath, parsed));
      }
      if (schemaName === "cultivation-art") {
        errors.push(...validateCultivationArtRules(relPath, parsed));
      }
      if (schemaName === "forge-affix") {
        errors.push(...validateForgeAffixRules(relPath, parsed));
      }
      if (schemaName === "tower-anomaly") {
        errors.push(...validateTowerAnomalyRules(relPath, parsed));
      }
      if (schemaName === "encounter-event") {
        errors.push(...validateEncounterEventRules(relPath, parsed));
      }
      if (schemaName === "achievement") {
        errors.push(...validateAchievementRules(relPath, parsed));
      }
      if (schemaName === "pet") {
        errors.push(...validatePetRules(relPath, parsed));
      }
      if (schemaName === "weapon-fusion") {
        errors.push(...validateWeaponFusionRules(relPath, parsed));
      }
      if (schemaName === "room-template") {
        errors.push(...validateRoomGeometry(relPath, parsed));
      }
      if (schemaName === "enemy") {
        errors.push(...validateEnemyLootRanges(relPath, parsed));
      }
      if (schemaName === "weapon") {
        warnings.push(...validateWeaponAmmoConsistency(relPath, parsed));
      }

      validRecords.push({
        filePath: fullPath,
        relPath,
        schemaName,
        data: parsed,
      });
    }
  }

  // Duplicate ID check across all parsed files + collect known reaction IDs & boss flags
  const idOwner = new Map<string, string>();
  const idsBySchema = new Map<string, Set<string>>();
  const reactionIds = new Set<string>();
  const enemyIsBossById = new Map<string, boolean>();
  const weaponElementById = new Map<string, string>();
  for (const name of registry.schemaNames) {
    idsBySchema.set(name, new Set());
  }

  for (const rec of validRecords) {
    const id = rec.data.id;
    if (typeof id === "string") {
      const existing = idOwner.get(id);
      if (existing) {
        errors.push({
          filePath: rec.relPath,
          schemaName: rec.schemaName,
          code: "DUPLICATE_ID",
          message: `Duplicate entity id "${id}" (already defined in ${existing})`,
        });
      } else {
        idOwner.set(id, rec.relPath);
        idsBySchema.get(rec.schemaName)?.add(id);
      }
      if (rec.schemaName === "enemy") {
        enemyIsBossById.set(id, rec.data.isBoss === true);
      }
      if (rec.schemaName === "weapon" && typeof rec.data.element === "string") {
        weaponElementById.set(id, rec.data.element);
      }
    }

    if (rec.schemaName === "element-reaction" && Array.isArray(rec.data.reactions)) {
      for (const r of rec.data.reactions) {
        if (isRecord(r) && typeof r.id === "string") {
          reactionIds.add(r.id);
        }
      }
    }
  }

  // Level-2 foreign-key cross-reference checks
  if (checkCrossReferences) {
    const requireRef = (
      rec: ParsedRecord,
      targetSchema: string,
      fieldLabel: string,
      refId: unknown,
    ) => {
      if (typeof refId !== "string" || refId.length === 0) {
        return;
      }
      const set = idsBySchema.get(targetSchema);
      if (!set || !set.has(refId)) {
        errors.push({
          filePath: rec.relPath,
          schemaName: rec.schemaName,
          code: "BROKEN_REFERENCE",
          message: `${fieldLabel} references missing ${targetSchema} id "${refId}"`,
        });
      }
    };

    for (const rec of validRecords) {
      const d = rec.data;

      if (typeof d.spriteId === "string") {
        requireRef(rec, "sprite-manifest", "spriteId", d.spriteId);
      }

      if (rec.schemaName === "element-reaction" && Array.isArray(d.reactions)) {
        d.reactions.forEach((r, i) => {
          if (isRecord(r) && typeof r.vfxSpriteId === "string") {
            requireRef(rec, "sprite-manifest", `reactions[${i}].vfxSpriteId`, r.vfxSpriteId);
          }
        });
      }

      if (rec.schemaName === "character" && isRecord(d.loadout)) {
        requireRef(rec, "weapon", "loadout.primaryWeaponId", d.loadout.primaryWeaponId);
        if (typeof d.loadout.secondaryWeaponId === "string") {
          requireRef(rec, "weapon", "loadout.secondaryWeaponId", d.loadout.secondaryWeaponId);
        }
        if (Array.isArray(d.loadout.activeItemIds)) {
          d.loadout.activeItemIds.forEach((id, i) =>
            requireRef(rec, "item", `loadout.activeItemIds[${i}]`, id),
          );
        }
        if (Array.isArray(d.loadout.passiveItemIds)) {
          d.loadout.passiveItemIds.forEach((id, i) =>
            requireRef(rec, "item", `loadout.passiveItemIds[${i}]`, id),
          );
        }
      }

      if (rec.schemaName === "weapon") {
        requireRef(rec, "projectile", "projectileId", d.projectileId);
        if (isRecord(d.muzzleFlash) && typeof d.muzzleFlash.spriteId === "string") {
          requireRef(rec, "sprite-manifest", "muzzleFlash.spriteId", d.muzzleFlash.spriteId);
        }
      }

      if (rec.schemaName === "item" && Array.isArray(d.reactionModifiers)) {
        d.reactionModifiers.forEach((mod, i) => {
          if (!isRecord(mod) || typeof mod.reactionId !== "string") return;
          if (mod.reactionId !== "all" && !reactionIds.has(mod.reactionId)) {
            errors.push({
              filePath: rec.relPath,
              schemaName: rec.schemaName,
              code: "BROKEN_REACTION_REFERENCE",
              message: `reactionModifiers[${i}].reactionId references missing reaction id "${mod.reactionId}"`,
            });
          }
        });
      }

      if (rec.schemaName === "enemy") {
        if (Array.isArray(d.attackPatterns)) {
          d.attackPatterns.forEach((pat, i) => {
            if (!isRecord(pat)) return;
            if (typeof pat.projectileId === "string") {
              requireRef(rec, "projectile", `attackPatterns[${i}].projectileId`, pat.projectileId);
            }
            if (typeof pat.summonEnemyId === "string") {
              requireRef(rec, "enemy", `attackPatterns[${i}].summonEnemyId`, pat.summonEnemyId);
            }
          });
        }
        if (isRecord(d.deathProjectile)) {
          requireRef(rec, "projectile", "deathProjectile.projectileId", d.deathProjectile.projectileId);
        }
        if (isRecord(d.lootTable)) {
          if (Array.isArray(d.lootTable.drops)) {
            d.lootTable.drops.forEach((drop, i) => {
              if (isRecord(drop)) {
                requireRef(rec, "item", `lootTable.drops[${i}].itemId`, drop.itemId);
              }
            });
          }
          if (typeof d.lootTable.flawlessBossDropItemId === "string") {
            requireRef(
              rec,
              "item",
              "lootTable.flawlessBossDropItemId",
              d.lootTable.flawlessBossDropItemId,
            );
          }
        }
      }

      if (rec.schemaName === "room-template" && Array.isArray(d.waves)) {
        d.waves.forEach((wave, wi) => {
          if (isRecord(wave) && Array.isArray(wave.spawns)) {
            wave.spawns.forEach((spawn, si) => {
              if (isRecord(spawn)) {
                requireRef(rec, "enemy", `waves[${wi}].spawns[${si}].enemyId`, spawn.enemyId);
              }
            });
          }
        });
      }

      if (rec.schemaName === "synergy" && Array.isArray(d.synergies)) {
        d.synergies.forEach((syn, si) => {
          if (!isRecord(syn)) return;
          if (Array.isArray(syn.requiredWeaponIds)) {
            syn.requiredWeaponIds.forEach((wid, wi) => {
              requireRef(rec, "weapon", `synergies[${si}].requiredWeaponIds[${wi}]`, wid);
            });
          }
          if (Array.isArray(syn.requiredItemIds)) {
            syn.requiredItemIds.forEach((iid, ii) => {
              requireRef(rec, "item", `synergies[${si}].requiredItemIds[${ii}]`, iid);
            });
          }
        });
      }

      if (rec.schemaName === "meta-unlock" && Array.isArray(d.unlocks)) {
        d.unlocks.forEach((u, ui) => {
          if (!isRecord(u)) return;
          if (typeof u.spriteId === "string") {
            requireRef(rec, "sprite-manifest", `unlocks[${ui}].spriteId`, u.spriteId);
          }
          if (typeof u.category === "string" && typeof u.targetId === "string") {
            if (u.category === "weapon") {
              requireRef(rec, "weapon", `unlocks[${ui}].targetId`, u.targetId);
            } else if (u.category === "item") {
              requireRef(rec, "item", `unlocks[${ui}].targetId`, u.targetId);
            } else if (u.category === "character") {
              requireRef(rec, "character", `unlocks[${ui}].targetId`, u.targetId);
            }
          }
        });
      }

      if (rec.schemaName === "floor-theme" && Array.isArray(d.floors)) {
        d.floors.forEach((floor, fi) => {
          if (!isRecord(floor)) return;
          if (typeof floor.bossEnemyId === "string") {
            requireRef(rec, "enemy", `floors[${fi}].bossEnemyId`, floor.bossEnemyId);
            if (enemyIsBossById.has(floor.bossEnemyId) && !enemyIsBossById.get(floor.bossEnemyId)) {
              errors.push({
                filePath: rec.relPath,
                schemaName: rec.schemaName,
                code: "FLOOR_BOSS_NOT_MARKED_BOSS",
                message: `floors[${fi}].bossEnemyId "${floor.bossEnemyId}" must reference an enemy with isBoss === true`,
              });
            }
          }
          if (typeof floor.flawlessRewardItemId === "string") {
            requireRef(rec, "item", `floors[${fi}].flawlessRewardItemId`, floor.flawlessRewardItemId);
          }
          if (isRecord(floor.tileSpriteIds)) {
            requireRef(rec, "sprite-manifest", `floors[${fi}].tileSpriteIds.floor`, floor.tileSpriteIds.floor);
            requireRef(rec, "sprite-manifest", `floors[${fi}].tileSpriteIds.wall`, floor.tileSpriteIds.wall);
            if (typeof floor.tileSpriteIds.hazards === "string") {
              requireRef(rec, "sprite-manifest", `floors[${fi}].tileSpriteIds.hazards`, floor.tileSpriteIds.hazards);
            }
          }
          if (Array.isArray(floor.enemyPool)) {
            floor.enemyPool.forEach((poolEntry, pi) => {
              if (isRecord(poolEntry)) {
                requireRef(rec, "enemy", `floors[${fi}].enemyPool[${pi}].enemyId`, poolEntry.enemyId);
              }
            });
          }
        });
      }

      if (rec.schemaName === "cultivation-art" && Array.isArray(d.arts)) {
        d.arts.forEach((art, ai) => {
          if (!isRecord(art)) return;
          if (typeof art.spriteId === "string") {
            requireRef(rec, "sprite-manifest", `arts[${ai}].spriteId`, art.spriteId);
          }
        });
      }

      if (rec.schemaName === "forge-affix") {
        if (Array.isArray(d.spiritOrbs)) {
          d.spiritOrbs.forEach((orb, oi) => {
            if (!isRecord(orb)) return;
            if (typeof orb.spriteId === "string") {
              requireRef(rec, "sprite-manifest", `spiritOrbs[${oi}].spriteId`, orb.spriteId);
            }
          });
        }
        if (Array.isArray(d.affixes)) {
          d.affixes.forEach((affix, ai) => {
            if (!isRecord(affix)) return;
            if (typeof affix.spriteId === "string") {
              requireRef(rec, "sprite-manifest", `affixes[${ai}].spriteId`, affix.spriteId);
            }
          });
        }
      }

      if (rec.schemaName === "tower-anomaly" && Array.isArray(d.anomalies)) {
        d.anomalies.forEach((anom, ai) => {
          if (!isRecord(anom)) return;
          if (typeof anom.spriteId === "string") {
            requireRef(rec, "sprite-manifest", `anomalies[${ai}].spriteId`, anom.spriteId);
          }
        });
      }

      if (rec.schemaName === "encounter-event") {
        if (Array.isArray(d.hubNpcs)) {
          d.hubNpcs.forEach((npc, ni) => {
            if (!isRecord(npc)) return;
            if (typeof npc.spriteId === "string") {
              requireRef(rec, "sprite-manifest", `hubNpcs[${ni}].spriteId`, npc.spriteId);
            }
          });
        }
        if (Array.isArray(d.encounters)) {
          d.encounters.forEach((enc, ei) => {
            if (!isRecord(enc)) return;
            if (typeof enc.spriteId === "string") {
              requireRef(rec, "sprite-manifest", `encounters[${ei}].spriteId`, enc.spriteId);
            }
            if (Array.isArray(enc.choices)) {
              enc.choices.forEach((ch, ci) => {
                if (!isRecord(ch) || !Array.isArray(ch.outcomes)) return;
                ch.outcomes.forEach((out, oi) => {
                  if (!isRecord(out) || !isRecord(out.effects)) return;
                  if (typeof out.effects.grantSpecificItemId === "string") {
                    requireRef(
                      rec,
                      "item",
                      `encounters[${ei}].choices[${ci}].outcomes[${oi}].effects.grantSpecificItemId`,
                      out.effects.grantSpecificItemId,
                    );
                  }
                  if (typeof out.effects.grantSpecificWeaponId === "string") {
                    requireRef(
                      rec,
                      "weapon",
                      `encounters[${ei}].choices[${ci}].outcomes[${oi}].effects.grantSpecificWeaponId`,
                      out.effects.grantSpecificWeaponId,
                    );
                  }
                });
              });
            }
          });
        }
      }

      if (rec.schemaName === "achievement" && Array.isArray(d.achievements)) {
        d.achievements.forEach((ach, ai) => {
          if (!isRecord(ach)) return;
          if (typeof ach.spriteId === "string") {
            requireRef(rec, "sprite-manifest", `achievements[${ai}].spriteId`, ach.spriteId);
          }
        });
      }

      if (rec.schemaName === "pet" && Array.isArray(d.pets)) {
        d.pets.forEach((pet, pi) => {
          if (!isRecord(pet)) return;
          if (typeof pet.spriteId === "string") {
            requireRef(rec, "sprite-manifest", `pets[${pi}].spriteId`, pet.spriteId);
          }
        });
      }

      if (rec.schemaName === "weapon-fusion" && Array.isArray(d.recipes)) {
        d.recipes.forEach((recipe, ri) => {
          if (!isRecord(recipe)) return;
          if (typeof recipe.resultWeaponId === "string") {
            requireRef(rec, "weapon", `recipes[${ri}].resultWeaponId`, recipe.resultWeaponId);
            const resultElem = weaponElementById.get(recipe.resultWeaponId);
            if (
              resultElem &&
              typeof recipe.primaryElement === "string" &&
              resultElem !== recipe.primaryElement
            ) {
              errors.push({
                filePath: rec.relPath,
                schemaName: rec.schemaName,
                code: "WEAPON_FUSION_PRIMARY_ELEMENT_MISMATCH",
                message: `recipes[${ri}].primaryElement ("${recipe.primaryElement}") does not match resultWeaponId "${recipe.resultWeaponId}" element ("${resultElem}")`,
              });
            }
          }
          if (Array.isArray(recipe.ingredientWeaponIds)) {
            recipe.ingredientWeaponIds.forEach((wid, wi) => {
              requireRef(rec, "weapon", `recipes[${ri}].ingredientWeaponIds[${wi}]`, wid);
            });
          }
          if (typeof recipe.spriteId === "string") {
            requireRef(rec, "sprite-manifest", `recipes[${ri}].spriteId`, recipe.spriteId);
          }
          if (typeof recipe.reactionId === "string" && reactionIds.size > 0 && !reactionIds.has(recipe.reactionId)) {
            errors.push({
              filePath: rec.relPath,
              schemaName: rec.schemaName,
              code: "BROKEN_REACTION_REFERENCE",
              message: `recipes[${ri}].reactionId references missing reaction id "${recipe.reactionId}"`,
            });
          }
        });
      }
    }
  }

  const ok = errors.length === 0;
  const message = ok
    ? `Validated ${jsonFiles.length} file(s) across ${registry.schemaNames.length} schema(s) with 0 errors and ${warnings.length} warning(s).`
    : `Validation failed with ${errors.length} error(s) and ${warnings.length} warning(s) across ${jsonFiles.length} file(s).`;

  return {
    ok,
    skippedEmpty: false,
    message,
    schemasLoaded: registry.schemaNames,
    filesChecked: jsonFiles.length,
    countsBySchema,
    errors,
    warnings,
  };
}

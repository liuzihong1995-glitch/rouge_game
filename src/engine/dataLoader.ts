import type {
  AchievementConfig,
  CharacterConfig,
  CultivationArtConfig,
  ElementReactionConfig,
  EncounterEventConfig,
  EnemyConfig,
  FloorThemeConfig,
  ForgeAffixRootConfig,
  ItemConfig,
  MetaUnlockConfig,
  PetConfig,
  ProjectileConfig,
  RoomTemplateConfig,
  SpriteManifestConfig,
  SynergyConfig,
  TowerAnomalyConfig,
  WeaponConfig,
  WeaponFusionConfig,
} from "./types/schemas.js";
import {
  P3_FALLBACK_CHARACTERS,
  P3_FALLBACK_ENEMIES,
  P3_FALLBACK_ITEMS,
  P3_FALLBACK_META_UNLOCKS,
  P3_FALLBACK_PROJECTILES,
  P3_FALLBACK_SYNERGIES,
  P3_FALLBACK_WEAPONS,
} from "./p3FallbackData.js";
import {
  V11_FALLBACK_BOSSES,
  V11_FALLBACK_CULTIVATION_ARTS,
  V11_FALLBACK_FLOORS,
  V11_FALLBACK_ITEMS,
} from "./v11FallbackData.js";
import {
  V11_S2_FALLBACK_FORGE_AFFIXES,
  V11_S2_FALLBACK_TOWER_ANOMALIES,
} from "./v11S2FallbackData.js";
import {
  V12_FALLBACK_ACHIEVEMENTS,
  V12_FALLBACK_ENCOUNTERS,
} from "./v12FallbackData.js";
import {
  V13_FALLBACK_GOD_PROJECTILES,
  V13_FALLBACK_GOD_WEAPONS,
  V13_FALLBACK_PETS,
  V13_FALLBACK_WEAPON_FUSIONS,
} from "./v13FallbackData.js";
import {
  SANDBOX_CHARACTER,
  SANDBOX_ELEMENT_REACTIONS,
  SANDBOX_ENEMIES,
  SANDBOX_PROJECTILES,
  SANDBOX_ROOM,
  SANDBOX_SPRITE_MANIFESTS,
  SANDBOX_WEAPONS,
} from "../world/sandboxData.js";

export type DataCategory =
  | "element-reaction"
  | "synergy"
  | "meta-unlock"
  | "floor-theme"
  | "cultivation-art"
  | "forge-affix"
  | "tower-anomaly"
  | "encounter-event"
  | "achievement"
  | "pet"
  | "weapon-fusion"
  | "character"
  | "weapon"
  | "projectile"
  | "enemy"
  | "item"
  | "room-template"
  | "sprite-manifest";

export interface GameDataBundle {
  readonly source: "runtime" | "fs" | "fallback";
  readonly elementReactions: ElementReactionConfig;
  readonly synergies: SynergyConfig;
  readonly metaUnlocks: MetaUnlockConfig;
  readonly floors: FloorThemeConfig;
  readonly cultivationArts: CultivationArtConfig;
  readonly forgeAffixes: ForgeAffixRootConfig;
  readonly towerAnomalies: TowerAnomalyConfig;
  readonly encounters: EncounterEventConfig;
  readonly achievements: AchievementConfig;
  readonly pets: PetConfig;
  readonly weaponFusions: WeaponFusionConfig;
  readonly characters: ReadonlyMap<string, CharacterConfig>;
  readonly weapons: ReadonlyMap<string, WeaponConfig>;
  readonly projectiles: ReadonlyMap<string, ProjectileConfig>;
  readonly enemies: ReadonlyMap<string, EnemyConfig>;
  readonly items: ReadonlyMap<string, ItemConfig>;
  readonly rooms: ReadonlyMap<string, RoomTemplateConfig>;
  readonly sprites: ReadonlyMap<string, SpriteManifestConfig>;
  readonly warnings: readonly string[];
}

export interface RuntimeDataLoadOptions {
  baseUrl?: string;
  fetchFn?: typeof fetch;
  manifestFiles?: readonly string[];
}

/**
 * Known MVP v1.1 data file list used as a secondary discovery fallback
 * when running on a static HTTP server without `/data/manifest.json`.
 */
export const DEFAULT_DATA_FILE_LIST: readonly string[] = [
  "element-reactions.json",
  "characters/char_metal_sword.json",
  "weapons/wpn_qingfeng_sword.json",
  "weapons/wpn_lihuo_fan.json",
  "weapons/wpn_guishui_staff.json",
  "projectiles/proj_player_qingfeng.json",
  "projectiles/proj_player_lihuo.json",
  "projectiles/proj_player_guishui.json",
  "projectiles/proj_enemy_wood_orb.json",
  "projectiles/proj_enemy_fire_pellet.json",
  "projectiles/proj_enemy_earth_lance.json",
  "projectiles/proj_enemy_boss_ember.json",
  "enemies/enemy_wood_puppet.json",
  "enemies/enemy_flame_cultivator.json",
  "enemies/enemy_earth_sniper_golem.json",
  "enemies/boss_chisha_demon.json",
  "items/item_ammo_pouch.json",
  "items/item_blank_talisman.json",
  "items/item_dao_fruit_floor1.json",
  "items/item_jade_key.json",
  "items/item_metal_sword_heart.json",
  "items/item_qi_armor.json",
  "items/item_spirit_heart_full.json",
  "items/item_spirit_heart_half.json",
  "items/item_spirit_stone.json",
  "items/item_sword_ward.json",
  "items/item_xuanbing_tassel.json",
  "rooms/room_start_01.json",
  "rooms/room_combat_stone_tables_01.json",
  "rooms/room_combat_abyss_furnace_02.json",
  "rooms/room_treasure_01.json",
  "rooms/room_shop_01.json",
  "rooms/room_special_01.json",
  "rooms/room_secret_01.json",
  "rooms/room_boss_chisha_01.json",
  "sprites/spr_boss_chisha_demon.json",
  "sprites/spr_char_metal_sword.json",
  "sprites/spr_enemy_earth_sniper_golem.json",
  "sprites/spr_enemy_flame_cultivator.json",
  "sprites/spr_enemy_wood_puppet.json",
  "sprites/spr_item_ammo_pouch.json",
  "sprites/spr_item_blank_talisman.json",
  "sprites/spr_item_dao_fruit_floor1.json",
  "sprites/spr_item_heart_full.json",
  "sprites/spr_item_heart_half.json",
  "sprites/spr_item_jade_key.json",
  "sprites/spr_item_metal_sword_heart.json",
  "sprites/spr_item_qi_armor.json",
  "sprites/spr_item_spirit_stone.json",
  "sprites/spr_item_sword_ward.json",
  "sprites/spr_item_xuanbing_tassel.json",
  "sprites/spr_proj_enemy_boss_fire.json",
  "sprites/spr_proj_enemy_earth.json",
  "sprites/spr_proj_enemy_fire.json",
  "sprites/spr_proj_enemy_wood.json",
  "sprites/spr_proj_player_fire.json",
  "sprites/spr_proj_player_metal.json",
  "sprites/spr_proj_player_water.json",
  "sprites/spr_prop_alchemy_furnace.json",
  "sprites/spr_prop_realm_fixtures.json",
  "sprites/spr_prop_spirit_chest.json",
  "sprites/spr_prop_stone_table.json",
  "sprites/spr_prop_talisman_screen.json",
  "sprites/spr_tile_dungeon_floor.json",
  "sprites/spr_tile_dungeon_wall.json",
  "sprites/spr_tile_hazards.json",
  "sprites/spr_ui_hud_hearts.json",
  "sprites/spr_ui_hud_resources.json",
  "sprites/spr_ui_wuxing_emblems.json",
  "sprites/spr_vfx_muzzle_fire.json",
  "sprites/spr_vfx_muzzle_metal.json",
  "sprites/spr_vfx_muzzle_water.json",
  "sprites/spr_vfx_react_fenlin.json",
  "sprites/spr_vfx_react_hanfeng.json",
  "sprites/spr_vfx_react_lingze.json",
  "sprites/spr_vfx_react_rongyan.json",
  "sprites/spr_vfx_react_zhenyue.json",
  "sprites/spr_wpn_guishui_staff.json",
  "sprites/spr_wpn_lihuo_fan.json",
  "sprites/spr_wpn_qingfeng_sword.json",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function resolveDataCategory(relPath: string): DataCategory | null {
  const normalized = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (normalized === "element-reactions.json") {
    return "element-reaction";
  }
  if (normalized === "synergies.json") {
    return "synergy";
  }
  if (normalized === "meta-unlocks.json") {
    return "meta-unlock";
  }
  if (normalized === "floors.json") {
    return "floor-theme";
  }
  if (normalized === "cultivation-arts.json") {
    return "cultivation-art";
  }
  if (normalized === "forge-affixes.json") {
    return "forge-affix";
  }
  if (normalized === "tower-anomalies.json") {
    return "tower-anomaly";
  }
  if (normalized === "encounters.json") {
    return "encounter-event";
  }
  if (normalized === "achievements.json") {
    return "achievement";
  }
  if (normalized === "pets.json") {
    return "pet";
  }
  if (normalized === "weapon-fusions.json") {
    return "weapon-fusion";
  }
  const topDir = normalized.split("/")[0];
  switch (topDir) {
    case "characters":
      return "character";
    case "weapons":
      return "weapon";
    case "projectiles":
      return "projectile";
    case "enemies":
      return "enemy";
    case "items":
      return "item";
    case "rooms":
      return "room-template";
    case "sprites":
      return "sprite-manifest";
    default:
      return null;
  }
}

/**
 * Lightweight browser-safe runtime structural validation aligned with v1.1.0 schemas.
 * Returns null if valid, or a descriptive error string if invalid.
 */
export function validateRuntimeEntity(category: DataCategory, raw: unknown): string | null {
  if (!isRecord(raw)) {
    return "root must be a JSON object";
  }
  if (category === "synergy") {
    if (raw.schemaVersion !== "1.2.0") {
      return `synergy schemaVersion must be "1.2.0", got ${String(raw.schemaVersion)}`;
    }
    if (!Array.isArray(raw.synergies) || raw.synergies.length === 0) {
      return "synergy requires non-empty synergies array";
    }
    for (let i = 0; i < raw.synergies.length; i++) {
      const s = raw.synergies[i];
      if (!isRecord(s) || typeof s.id !== "string" || typeof s.name !== "string" || !isRecord(s.effects)) {
        return `synergies[${i}] missing required id/name/effects`;
      }
    }
    return null;
  }
  if (category === "meta-unlock") {
    if (raw.schemaVersion !== "1.2.0") {
      return `meta-unlock schemaVersion must be "1.2.0", got ${String(raw.schemaVersion)}`;
    }
    if (
      typeof raw.startingDaoEssence !== "number" ||
      typeof raw.bossDropEssence !== "number" ||
      !Array.isArray(raw.unlocks) ||
      raw.unlocks.length === 0
    ) {
      return "meta-unlock requires numeric startingDaoEssence, bossDropEssence, and non-empty unlocks array";
    }
    for (let i = 0; i < raw.unlocks.length; i++) {
      const u = raw.unlocks[i];
      if (
        !isRecord(u) ||
        typeof u.id !== "string" ||
        typeof u.name !== "string" ||
        typeof u.category !== "string" ||
        typeof u.targetId !== "string" ||
        typeof u.cost !== "number"
      ) {
        return `unlocks[${i}] missing required id/name/category/targetId/cost`;
      }
    }
    return null;
  }
  if (category === "floor-theme") {
    if (raw.schemaVersion !== "1.3.0") {
      return `floor-theme schemaVersion must be "1.3.0", got ${String(raw.schemaVersion)}`;
    }
    if (!Array.isArray(raw.floors) || raw.floors.length === 0 || raw.floors.length > 4) {
      return "floor-theme requires floors array with 1..4 entries";
    }
    for (let i = 0; i < raw.floors.length; i++) {
      const f = raw.floors[i];
      if (
        !isRecord(f) ||
        typeof f.floorIndex !== "number" ||
        f.floorIndex < 1 ||
        f.floorIndex > 4 ||
        typeof f.id !== "string" ||
        typeof f.name !== "string" ||
        typeof f.bossEnemyId !== "string" ||
        typeof f.flawlessRewardItemId !== "string" ||
        !isRecord(f.tilePalette) ||
        !isRecord(f.tileSpriteIds) ||
        !Array.isArray(f.enemyPool)
      ) {
        return `floors[${i}] missing required floorIndex(1..4)/id/name/bossEnemyId/flawlessRewardItemId/tilePalette/tileSpriteIds/enemyPool`;
      }
      if (f.isSecretFloor !== undefined && typeof f.isSecretFloor !== "boolean") {
        return `floors[${i}].isSecretFloor must be boolean when provided`;
      }
      if (f.unlockHint !== undefined && (typeof f.unlockHint !== "string" || f.unlockHint.length === 0)) {
        return `floors[${i}].unlockHint must be non-empty string when provided`;
      }
    }
    return null;
  }
  if (category === "cultivation-art") {
    if (raw.schemaVersion !== "1.3.0") {
      return `cultivation-art schemaVersion must be "1.3.0", got ${String(raw.schemaVersion)}`;
    }
    if (!Array.isArray(raw.realms) || raw.realms.length === 0) {
      return "cultivation-art requires non-empty realms array";
    }
    if (!Array.isArray(raw.arts) || raw.arts.length < 3) {
      return "cultivation-art requires arts array with at least 3 entries";
    }
    for (let i = 0; i < raw.realms.length; i++) {
      const r = raw.realms[i];
      if (
        !isRecord(r) ||
        typeof r.id !== "string" ||
        typeof r.name !== "string" ||
        typeof r.level !== "number" ||
        typeof r.expRequired !== "number"
      ) {
        return `realms[${i}] missing required id/name/level/expRequired`;
      }
    }
    for (let i = 0; i < raw.arts.length; i++) {
      const a = raw.arts[i];
      if (
        !isRecord(a) ||
        typeof a.id !== "string" ||
        typeof a.name !== "string" ||
        typeof a.description !== "string" ||
        typeof a.spriteId !== "string" ||
        !Array.isArray(a.effects) ||
        a.effects.length === 0
      ) {
        return `arts[${i}] missing required id/name/description/spriteId/effects`;
      }
    }
    return null;
  }
  if (category === "forge-affix") {
    if (raw.schemaVersion !== "1.4.0") {
      return `forge-affix schemaVersion must be "1.4.0", got ${String(raw.schemaVersion)}`;
    }
    if (
      typeof raw.generationCooldownMs !== "number" ||
      !Array.isArray(raw.generationLinks) ||
      raw.generationLinks.length === 0 ||
      !Array.isArray(raw.spiritOrbs) ||
      raw.spiritOrbs.length === 0 ||
      !Array.isArray(raw.affixes) ||
      raw.affixes.length === 0 ||
      typeof raw.expandAmmoCostCoins !== "number" ||
      typeof raw.expandAmmoMultiplier !== "number" ||
      typeof raw.rerollCostCoins !== "number"
    ) {
      return "forge-affix missing required generationCooldownMs/generationLinks/spiritOrbs/affixes/expandAmmo*/rerollCostCoins";
    }
    for (let i = 0; i < raw.generationLinks.length; i++) {
      const link = raw.generationLinks[i];
      if (
        !isRecord(link) ||
        typeof link.id !== "string" ||
        typeof link.name !== "string" ||
        typeof link.fromElement !== "string" ||
        typeof link.toElement !== "string" ||
        typeof link.durationMs !== "number" ||
        !isRecord(link.effects)
      ) {
        return `generationLinks[${i}] missing required id/name/fromElement/toElement/durationMs/effects`;
      }
    }
    for (let i = 0; i < raw.spiritOrbs.length; i++) {
      const orb = raw.spiritOrbs[i];
      if (
        !isRecord(orb) ||
        typeof orb.id !== "string" ||
        typeof orb.name !== "string" ||
        typeof orb.element !== "string" ||
        typeof orb.costCoins !== "number" ||
        typeof orb.spriteId !== "string"
      ) {
        return `spiritOrbs[${i}] missing required id/name/element/costCoins/spriteId`;
      }
    }
    for (let i = 0; i < raw.affixes.length; i++) {
      const affix = raw.affixes[i];
      if (
        !isRecord(affix) ||
        typeof affix.id !== "string" ||
        typeof affix.name !== "string" ||
        typeof affix.costCoins !== "number" ||
        typeof affix.maxStacks !== "number" ||
        typeof affix.spriteId !== "string" ||
        !isRecord(affix.effects)
      ) {
        return `affixes[${i}] missing required id/name/costCoins/maxStacks/spriteId/effects`;
      }
    }
    return null;
  }
  if (category === "tower-anomaly") {
    if (raw.schemaVersion !== "1.4.0") {
      return `tower-anomaly schemaVersion must be "1.4.0", got ${String(raw.schemaVersion)}`;
    }
    if (!Array.isArray(raw.anomalies) || raw.anomalies.length === 0) {
      return "tower-anomaly requires non-empty anomalies array";
    }
    for (let i = 0; i < raw.anomalies.length; i++) {
      const a = raw.anomalies[i];
      if (
        !isRecord(a) ||
        typeof a.id !== "string" ||
        typeof a.name !== "string" ||
        typeof a.description !== "string" ||
        typeof a.element !== "string" ||
        typeof a.severity !== "string" ||
        typeof a.minFloor !== "number" ||
        typeof a.weight !== "number" ||
        typeof a.spriteId !== "string" ||
        !isRecord(a.modifiers)
      ) {
        return `anomalies[${i}] missing required id/name/description/element/severity/minFloor/weight/spriteId/modifiers`;
      }
    }
    return null;
  }
  if (category === "encounter-event") {
    if (raw.schemaVersion !== "1.5.0") {
      return `encounter-event schemaVersion must be "1.5.0", got ${String(raw.schemaVersion)}`;
    }
    if (!Array.isArray(raw.hubNpcs) || raw.hubNpcs.length === 0) {
      return "encounter-event requires non-empty hubNpcs array";
    }
    if (!Array.isArray(raw.encounters) || raw.encounters.length === 0) {
      return "encounter-event requires non-empty encounters array";
    }
    for (let i = 0; i < raw.hubNpcs.length; i++) {
      const npc = raw.hubNpcs[i];
      if (
        !isRecord(npc) ||
        typeof npc.npcId !== "string" ||
        typeof npc.npcName !== "string" ||
        typeof npc.title !== "string" ||
        typeof npc.spriteId !== "string" ||
        typeof npc.blessingId !== "string" ||
        typeof npc.blessingName !== "string" ||
        typeof npc.blessingDescription !== "string" ||
        !isRecord(npc.blessingEffects)
      ) {
        return `hubNpcs[${i}] missing required npcId/npcName/title/spriteId/blessing*`;
      }
    }
    for (let i = 0; i < raw.encounters.length; i++) {
      const enc = raw.encounters[i];
      if (
        !isRecord(enc) ||
        typeof enc.id !== "string" ||
        typeof enc.title !== "string" ||
        typeof enc.description !== "string" ||
        typeof enc.spriteId !== "string" ||
        typeof enc.minFloor !== "number" ||
        typeof enc.weight !== "number" ||
        !Array.isArray(enc.choices) ||
        enc.choices.length === 0
      ) {
        return `encounters[${i}] missing required id/title/description/spriteId/minFloor/weight/choices`;
      }
    }
    return null;
  }
  if (category === "achievement") {
    if (raw.schemaVersion !== "1.5.0") {
      return `achievement schemaVersion must be "1.5.0", got ${String(raw.schemaVersion)}`;
    }
    if (!Array.isArray(raw.achievements) || raw.achievements.length === 0) {
      return "achievement requires non-empty achievements array";
    }
    for (let i = 0; i < raw.achievements.length; i++) {
      const ach = raw.achievements[i];
      if (
        !isRecord(ach) ||
        typeof ach.id !== "string" ||
        typeof ach.name !== "string" ||
        typeof ach.description !== "string" ||
        typeof ach.category !== "string" ||
        typeof ach.rewardDaoEssence !== "number" ||
        typeof ach.metricKey !== "string" ||
        typeof ach.targetValue !== "number" ||
        typeof ach.spriteId !== "string" ||
        typeof ach.hidden !== "boolean"
      ) {
        return `achievements[${i}] missing required id/name/description/category/rewardDaoEssence/metricKey/targetValue/spriteId/hidden`;
      }
    }
    return null;
  }
  if (category === "pet") {
    if (raw.schemaVersion !== "1.6.0") {
      return `pet schemaVersion must be "1.6.0", got ${String(raw.schemaVersion)}`;
    }
    if (
      !Array.isArray(raw.stageExpThresholds) ||
      raw.stageExpThresholds.length !== 2 ||
      typeof raw.stageExpThresholds[0] !== "number" ||
      typeof raw.stageExpThresholds[1] !== "number" ||
      raw.stageExpThresholds[0] < 1 ||
      raw.stageExpThresholds[1] <= raw.stageExpThresholds[0]
    ) {
      return "pet requires strictly increasing 2-element stageExpThresholds";
    }
    if (!Array.isArray(raw.pets) || raw.pets.length === 0) {
      return "pet requires non-empty pets array";
    }
    for (let i = 0; i < raw.pets.length; i++) {
      const pet = raw.pets[i];
      if (
        !isRecord(pet) ||
        typeof pet.id !== "string" ||
        typeof pet.name !== "string" ||
        typeof pet.element !== "string" ||
        typeof pet.defaultUnlocked !== "boolean" ||
        typeof pet.costDaoEssence !== "number" ||
        typeof pet.spriteId !== "string" ||
        typeof pet.abilityType !== "string" ||
        typeof pet.abilitySummary !== "string" ||
        !Array.isArray(pet.stages) ||
        pet.stages.length !== 3
      ) {
        return `pets[${i}] missing required id/name/element/defaultUnlocked/costDaoEssence/spriteId/abilityType/abilitySummary/stages(3)`;
      }
      for (let si = 0; si < 3; si++) {
        const st = pet.stages[si];
        if (
          !isRecord(st) ||
          st.stage !== si + 1 ||
          typeof st.name !== "string" ||
          typeof st.cooldownMs !== "number" ||
          typeof st.damageMultiplier !== "number" ||
          typeof st.effectMultiplier !== "number" ||
          typeof st.auraRadiusPx !== "number"
        ) {
          return `pets[${i}].stages[${si}] invalid stage config`;
        }
      }
    }
    return null;
  }
  if (category === "weapon-fusion") {
    if (raw.schemaVersion !== "1.6.0") {
      return `weapon-fusion schemaVersion must be "1.6.0", got ${String(raw.schemaVersion)}`;
    }
    if (!Array.isArray(raw.recipes) || raw.recipes.length === 0) {
      return "weapon-fusion requires non-empty recipes array";
    }
    for (let i = 0; i < raw.recipes.length; i++) {
      const r = raw.recipes[i];
      if (
        !isRecord(r) ||
        typeof r.id !== "string" ||
        typeof r.resultWeaponId !== "string" ||
        !Array.isArray(r.ingredientWeaponIds) ||
        r.ingredientWeaponIds.length !== 2 ||
        typeof r.ingredientWeaponIds[0] !== "string" ||
        typeof r.ingredientWeaponIds[1] !== "string" ||
        r.ingredientWeaponIds[0] === r.ingredientWeaponIds[1] ||
        typeof r.primaryElement !== "string" ||
        typeof r.secondaryElement !== "string" ||
        r.primaryElement === r.secondaryElement ||
        typeof r.costCoins !== "number" ||
        typeof r.description !== "string" ||
        typeof r.preserveAffixes !== "boolean"
      ) {
        return `recipes[${i}] missing or invalid required weapon fusion fields`;
      }
    }
    return null;
  }
  if (raw.schemaVersion !== "1.1.0") {
    return `schemaVersion must be "1.1.0", got ${String(raw.schemaVersion)}`;
  }
  if (typeof raw.id !== "string" || raw.id.length === 0) {
    return "missing non-empty string id";
  }

  switch (category) {
    case "element-reaction": {
      if (!isRecord(raw.counterMatrix) || !Array.isArray(raw.reactions)) {
        return "element-reaction requires counterMatrix object and reactions array";
      }
      if (typeof raw.counterMultiplier !== "number" || typeof raw.resistedMultiplier !== "number") {
        return "element-reaction requires numeric counterMultiplier and resistedMultiplier";
      }
      return null;
    }
    case "character": {
      if (
        typeof raw.name !== "string" ||
        typeof raw.spriteId !== "string" ||
        !isRecord(raw.stats) ||
        !isRecord(raw.dodgeRoll) ||
        !isRecord(raw.loadout)
      ) {
        return "character missing required name/spriteId/stats/dodgeRoll/loadout";
      }
      return null;
    }
    case "weapon": {
      if (
        typeof raw.name !== "string" ||
        typeof raw.spriteId !== "string" ||
        typeof raw.projectileId !== "string" ||
        typeof raw.magazineSize !== "number" ||
        typeof raw.fireIntervalMs !== "number" ||
        !isRecord(raw.gripAnchor) ||
        !isRecord(raw.muzzleOffset)
      ) {
        return "weapon missing required fields";
      }
      return null;
    }
    case "projectile": {
      if (
        typeof raw.faction !== "string" ||
        typeof raw.speedPxPerSec !== "number" ||
        typeof raw.radiusPx !== "number" ||
        typeof raw.damage !== "number" ||
        typeof raw.lifetimeMs !== "number"
      ) {
        return "projectile missing required numeric/faction fields";
      }
      return null;
    }
    case "enemy": {
      if (
        typeof raw.name !== "string" ||
        typeof raw.spriteId !== "string" ||
        !isRecord(raw.hitbox) ||
        !isRecord(raw.stats) ||
        !Array.isArray(raw.attackPatterns)
      ) {
        return "enemy missing required fields";
      }
      return null;
    }
    case "item": {
      if (
        typeof raw.name !== "string" ||
        typeof raw.spriteId !== "string" ||
        typeof raw.itemType !== "string" ||
        !Array.isArray(raw.statModifiers)
      ) {
        return "item missing required fields";
      }
      return null;
    }
    case "room-template": {
      if (
        typeof raw.roomType !== "string" ||
        typeof raw.widthTiles !== "number" ||
        typeof raw.heightTiles !== "number" ||
        !Array.isArray(raw.grid) ||
        raw.grid.length !== raw.heightTiles ||
        !Array.isArray(raw.doors) ||
        !Array.isArray(raw.props) ||
        !Array.isArray(raw.waves)
      ) {
        return "room-template missing required fields or grid height mismatch";
      }
      for (let i = 0; i < raw.grid.length; i++) {
        const row = raw.grid[i];
        if (typeof row !== "string" || row.length !== raw.widthTiles) {
          return `room-template grid[${i}] width mismatch`;
        }
      }
      return null;
    }
    case "sprite-manifest": {
      if (
        typeof raw.imagePath !== "string" ||
        typeof raw.frameWidthPx !== "number" ||
        typeof raw.frameHeightPx !== "number" ||
        !isRecord(raw.anchor) ||
        !isRecord(raw.animations) ||
        !isRecord(raw.fallback)
      ) {
        return "sprite-manifest missing required fields";
      }
      return null;
    }
  }
}

function createFallbackItems(): ItemConfig[] {
  return [
    {
      schemaVersion: "1.1.0",
      id: "item_sword_ward",
      name: "护身剑罡",
      element: "metal",
      cultivationCategory: "treasure",
      itemType: "active",
      category: "defense",
      rarity: "blue",
      spriteId: "spr_item_sword_ward",
      shopPriceCoins: 55,
      activeConfig: {
        cooldownType: "damage",
        cooldownValue: 180,
        effectType: "sword_ward",
        params: { clearRadiusPx: 72, buffDurationMs: 4000, damageBonusRatio: 0.25 },
      },
      statModifiers: [],
      reactionModifiers: [],
      synergyTags: ["flying_sword", "metal_arts"],
    },
    {
      schemaVersion: "1.1.0",
      id: "item_metal_sword_heart",
      name: "剑心通明",
      element: "metal",
      cultivationCategory: "treasure",
      itemType: "passive",
      category: "bullet_mod",
      rarity: "blue",
      spriteId: "spr_item_metal_sword_heart",
      shopPriceCoins: 0,
      statModifiers: [
        { stat: "reloadTimeMultiplier", op: "multiply", value: 0.8 },
        { stat: "spreadMultiplier", op: "multiply", value: 0.75 },
        { stat: "counterMultiplierBonus", op: "add", value: 0.1 },
      ],
      reactionModifiers: [
        { reactionId: "react_hanfeng", damageMultiplierAdd: 0.15, areaRadiusBonusPx: 8, durationBonusMs: 300 },
      ],
      synergyTags: ["flying_sword", "metal_arts"],
    },
    {
      schemaVersion: "1.1.0",
      id: "item_dao_fruit_floor1",
      name: "赤霞本命道果",
      element: "fire",
      cultivationCategory: "dao_fruit",
      itemType: "relic",
      category: "stat_relic",
      rarity: "gold",
      spriteId: "spr_item_dao_fruit_floor1",
      shopPriceCoins: 0,
      statModifiers: [
        { stat: "maxHalfHearts", op: "add", value: 2 },
        { stat: "reactionDamageBonus", op: "add", value: 0.1 },
      ],
      reactionModifiers: [{ reactionId: "all", damageMultiplierAdd: 0.1 }],
      synergyTags: ["dao_fruit", "flawless_boss_relic"],
    },
    {
      schemaVersion: "1.1.0",
      id: "item_xuanbing_tassel",
      name: "玄冰剑穗",
      element: "water",
      cultivationCategory: "treasure",
      itemType: "passive",
      category: "bullet_mod",
      rarity: "blue",
      spriteId: "spr_item_xuanbing_tassel",
      shopPriceCoins: 50,
      statModifiers: [{ stat: "projectileSpeedMultiplier", op: "multiply", value: 1.1 }],
      reactionModifiers: [
        { reactionId: "react_hanfeng", damageMultiplierAdd: 0.25, areaRadiusBonusPx: 16, durationBonusMs: 500 },
      ],
      synergyTags: ["flying_sword", "frost_resonance"],
    },
    {
      schemaVersion: "1.1.0",
      id: "item_spirit_heart_full",
      name: "凝血灵心（满）",
      element: "none",
      cultivationCategory: "pill",
      itemType: "pickup",
      category: "consumable",
      rarity: "white",
      spriteId: "spr_item_heart_full",
      shopPriceCoins: 20,
      pickupConfig: { resource: "half_heart", amount: 2 },
      statModifiers: [],
      synergyTags: [],
    },
    {
      schemaVersion: "1.1.0",
      id: "item_spirit_heart_half",
      name: "凝血灵心（半）",
      element: "none",
      cultivationCategory: "pill",
      itemType: "pickup",
      category: "consumable",
      rarity: "white",
      spriteId: "spr_item_heart_half",
      shopPriceCoins: 12,
      pickupConfig: { resource: "half_heart", amount: 1 },
      statModifiers: [],
      synergyTags: [],
    },
    {
      schemaVersion: "1.1.0",
      id: "item_qi_armor",
      name: "护体罡气",
      element: "metal",
      cultivationCategory: "talisman",
      itemType: "pickup",
      category: "defense",
      rarity: "green",
      spriteId: "spr_item_qi_armor",
      shopPriceCoins: 25,
      pickupConfig: { resource: "armor", amount: 1 },
      statModifiers: [],
      synergyTags: [],
    },
    {
      schemaVersion: "1.1.0",
      id: "item_blank_talisman",
      name: "破阵符",
      element: "none",
      cultivationCategory: "talisman",
      itemType: "pickup",
      category: "consumable",
      rarity: "green",
      spriteId: "spr_item_blank_talisman",
      shopPriceCoins: 18,
      pickupConfig: { resource: "blank", amount: 1 },
      statModifiers: [],
      synergyTags: [],
    },
    {
      schemaVersion: "1.1.0",
      id: "item_jade_key",
      name: "秘境玉钥",
      element: "wood",
      cultivationCategory: "pickup",
      itemType: "pickup",
      category: "consumable",
      rarity: "green",
      spriteId: "spr_item_jade_key",
      shopPriceCoins: 25,
      pickupConfig: { resource: "key", amount: 1 },
      statModifiers: [],
      synergyTags: [],
    },
    {
      schemaVersion: "1.1.0",
      id: "item_spirit_stone",
      name: "下品灵石",
      element: "none",
      cultivationCategory: "pickup",
      itemType: "pickup",
      category: "consumable",
      rarity: "white",
      spriteId: "spr_item_spirit_stone",
      shopPriceCoins: 0,
      pickupConfig: { resource: "coin", amount: 1 },
      statModifiers: [],
      synergyTags: [],
    },
    {
      schemaVersion: "1.1.0",
      id: "item_ammo_pouch",
      name: "聚灵囊",
      element: "none",
      cultivationCategory: "pill",
      itemType: "pickup",
      category: "consumable",
      rarity: "green",
      spriteId: "spr_item_ammo_pouch",
      shopPriceCoins: 22,
      pickupConfig: { resource: "ammo_current", amount: 50 },
      statModifiers: [],
      synergyTags: [],
    },
  ];
}

function createFallbackBoss(): EnemyConfig {
  return {
    schemaVersion: "1.1.0",
    id: "boss_chisha_demon",
    name: "赤煞妖尊",
    element: "fire",
    elementalShield: {
      element: "fire",
      maxShieldHp: 120,
      counterBreakMultiplier: 2,
      regenDelayMs: 18000,
      staggerOnBreakMs: 1200,
    },
    role: "boss",
    isBoss: true,
    spriteId: "spr_boss_chisha_demon",
    hitbox: { widthPx: 36, heightPx: 38 },
    stats: {
      maxHp: 680,
      moveSpeedPxPerSec: 72,
      contactDamage: 1,
      knockbackResistance: 0.9,
      preferredRangePx: 150,
      aggroRangePx: 520,
    },
    telegraphMs: 750,
    attackPatterns: [
      {
        id: "crimson_ring_barrage",
        name: "赤炎周天环弹阵",
        patternType: "radial_ring",
        projectileId: "proj_enemy_boss_ember",
        telegraphMs: 700,
        telegraphStyle: "flash",
        bulletCount: 16,
        spreadDeg: 360,
        burstCount: 2,
        burstIntervalMs: 360,
        cooldownMs: 3600,
        recoveryWindowMs: 1100,
        weight: 1.2,
        minHpRatio: 0,
        maxHpRatio: 1,
      },
      {
        id: "blazing_dash_charge",
        name: "赤煞裂地冲杀",
        patternType: "dash_charge",
        projectileId: "proj_enemy_boss_ember",
        telegraphMs: 1000,
        telegraphStyle: "laser_line",
        bulletCount: 8,
        spreadDeg: 360,
        burstCount: 1,
        burstIntervalMs: 0,
        dashSpeedPxPerSec: 340,
        dashDurationMs: 550,
        cooldownMs: 4200,
        recoveryWindowMs: 1200,
        weight: 1.0,
        minHpRatio: 0,
        maxHpRatio: 1,
      },
      {
        id: "flame_wood_cross_volley",
        name: "炎木三连交叉扇",
        patternType: "fan_spread",
        projectileId: "proj_enemy_fire_pellet",
        telegraphMs: 650,
        telegraphStyle: "flash",
        bulletCount: 7,
        spreadDeg: 66,
        burstCount: 3,
        burstIntervalMs: 300,
        cooldownMs: 3800,
        recoveryWindowMs: 950,
        weight: 1.1,
        minHpRatio: 0,
        maxHpRatio: 1,
      },
      {
        id: "summon_wood_guards",
        name: "燃木唤傀护阵",
        patternType: "summon",
        projectileId: null,
        telegraphMs: 850,
        telegraphStyle: "ground_marker",
        bulletCount: 1,
        spreadDeg: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        cooldownMs: 16000,
        recoveryWindowMs: 1400,
        weight: 0.9,
        minHpRatio: 0,
        maxHpRatio: 0.5,
        summonEnemyId: "enemy_wood_puppet",
        summonCount: 2,
      },
    ],
    lootTable: {
      coinMin: 25,
      coinMax: 40,
      drops: [{ itemId: "item_spirit_heart_full", chance: 1, minCount: 1, maxCount: 1 }],
      flawlessBossDropItemId: "item_dao_fruit_floor1",
    },
  };
}

function makeSimpleFallbackRoom(
  id: string,
  name: string,
  roomType: RoomTemplateConfig["roomType"],
  props: RoomTemplateConfig["props"],
  waves: RoomTemplateConfig["waves"],
  secretDoors = false,
): RoomTemplateConfig {
  const wallCh = secretDoors ? "C" : ".";
  const grid = [
    `#####${wallCh}${wallCh}######`,
    "#...........#",
    "#...........#",
    "#...........#",
    `${wallCh}...........${wallCh}`,
    `${wallCh}...........${wallCh}`,
    "#...........#",
    "#...........#",
    "#...........#",
    "#...........#",
    `#####${wallCh}${wallCh}######`,
  ];
  return {
    schemaVersion: "1.1.0",
    id,
    name,
    roomType,
    tileSizePx: 24,
    widthTiles: 13,
    heightTiles: 11,
    doors: [
      { direction: "north", tileX: 5, tileY: 0, widthTiles: 2, canBeSecret: secretDoors },
      { direction: "south", tileX: 5, tileY: 10, widthTiles: 2, canBeSecret: secretDoors },
      { direction: "east", tileX: 12, tileY: 4, widthTiles: 2, canBeSecret: secretDoors },
      { direction: "west", tileX: 0, tileY: 4, widthTiles: 2, canBeSecret: secretDoors },
    ],
    grid,
    props,
    waves,
    difficultyTier: 1,
  };
}

export function createFallbackGameDataBundle(warnings: readonly string[] = []): GameDataBundle {
  const characters = new Map<string, CharacterConfig>([
    [
      SANDBOX_CHARACTER.id,
      {
        ...SANDBOX_CHARACTER,
        loadout: {
          ...SANDBOX_CHARACTER.loadout,
          activeItemIds: ["item_sword_ward"],
          passiveItemIds: ["item_metal_sword_heart"],
        },
      },
    ],
  ]);

  const weapons = new Map<string, WeaponConfig>(
    SANDBOX_WEAPONS.map((w) => [w.id, w]),
  );

  const projectiles = new Map<string, ProjectileConfig>(
    SANDBOX_PROJECTILES.map((p) => [p.id, p]),
  );
  if (!projectiles.has("proj_enemy_boss_ember")) {
    projectiles.set("proj_enemy_boss_ember", {
      schemaVersion: "1.1.0",
      id: "proj_enemy_boss_ember",
      faction: "enemy",
      element: "fire",
      applyElementStatus: { element: "fire", durationMs: 4000, stacks: 1 },
      spriteId: "spr_proj_enemy_boss_fire",
      speedPxPerSec: 175,
      radiusPx: 5.5,
      damage: 1,
      lifetimeMs: 4000,
      pierceCount: 0,
      bounceCount: 0,
      ignoresCover: false,
      tableDurabilityDamage: 2,
      coreColor: "#FFF3D6",
      outlineColor: "#FF2D20",
    });
  }
  if (!projectiles.has("proj_enemy_fire_pellet")) {
    const flame = projectiles.get("proj_enemy_flame_pellet")!;
    projectiles.set("proj_enemy_fire_pellet", {
      ...flame,
      id: "proj_enemy_fire_pellet",
      spriteId: "spr_proj_enemy_fire",
    });
  }
  if (!projectiles.has("proj_enemy_earth_lance")) {
    const sniper = projectiles.get("proj_enemy_earth_sniper")!;
    projectiles.set("proj_enemy_earth_lance", {
      ...sniper,
      id: "proj_enemy_earth_lance",
      spriteId: "spr_proj_enemy_earth",
    });
  }

  const enemies = new Map<string, EnemyConfig>(
    SANDBOX_ENEMIES.map((e) => [e.id, e]),
  );
  const boss = createFallbackBoss();
  enemies.set(boss.id, boss);

  const items = new Map<string, ItemConfig>(
    createFallbackItems().map((it) => [it.id, it]),
  );

  const rooms = new Map<string, RoomTemplateConfig>();
  rooms.set("room_start_01", makeSimpleFallbackRoom("room_start_01", "引灵台 · 入口传送阵", "start", [], []));
  rooms.set(
    "room_combat_stone_tables_01",
    makeSimpleFallbackRoom(
      "room_combat_stone_tables_01",
      "青石试炼密室",
      "combat",
      [
        { propType: "stone_table", tileX: 4, tileY: 4, widthTiles: 1, heightTiles: 1, orientation: "horizontal", durability: 8 },
        { propType: "alchemy_furnace", tileX: 6, tileY: 5, widthTiles: 1, heightTiles: 1, durability: 4 },
      ],
      [
        {
          waveIndex: 0,
          trigger: "on_enter",
          spawns: [
            { enemyId: "enemy_wood_puppet", tileX: 8, tileY: 3 },
            { enemyId: "enemy_flame_cultivator", tileX: 9, tileY: 7 },
          ],
        },
        {
          waveIndex: 1,
          trigger: "on_previous_clear",
          spawns: [{ enemyId: "enemy_earth_sniper_golem", tileX: 9, tileY: 5 }],
        },
      ],
    ),
  );
  rooms.set("room_combat_sandbox_01", SANDBOX_ROOM);
  rooms.set(
    "room_treasure_01",
    makeSimpleFallbackRoom(
      "room_treasure_01",
      "灵宝阁 · 藏宝密室",
      "treasure",
      [
        { propType: "chest_artifact", tileX: 4, tileY: 5, widthTiles: 1, heightTiles: 1, locked: true },
        { propType: "chest_treasure", tileX: 8, tileY: 5, widthTiles: 1, heightTiles: 1, locked: true },
      ],
      [],
    ),
  );
  rooms.set(
    "room_shop_01",
    makeSimpleFallbackRoom(
      "room_shop_01",
      "秘境坊市",
      "shop",
      [
        { propType: "shop_pedestal", tileX: 4, tileY: 4, widthTiles: 1, heightTiles: 1 },
        { propType: "shop_pedestal", tileX: 6, tileY: 4, widthTiles: 1, heightTiles: 1 },
        { propType: "shop_pedestal", tileX: 8, tileY: 4, widthTiles: 1, heightTiles: 1 },
      ],
      [],
    ),
  );
  rooms.set(
    "room_special_01",
    makeSimpleFallbackRoom(
      "room_special_01",
      "悟道古坛",
      "special",
      [{ propType: "dao_altar", tileX: 6, tileY: 5, widthTiles: 1, heightTiles: 1 }],
      [],
    ),
  );
  rooms.set(
    "room_secret_01",
    makeSimpleFallbackRoom(
      "room_secret_01",
      "灵脉隐秘洞府",
      "secret",
      [{ propType: "chest_treasure", tileX: 6, tileY: 5, widthTiles: 1, heightTiles: 1, locked: false }],
      [],
      true,
    ),
  );
  rooms.set(
    "room_boss_chisha_01",
    makeSimpleFallbackRoom(
      "room_boss_chisha_01",
      "赤煞镇殿",
      "boss",
      [{ propType: "exit_formation", tileX: 6, tileY: 2, widthTiles: 1, heightTiles: 1 }],
      [
        {
          waveIndex: 0,
          trigger: "on_enter",
          spawns: [{ enemyId: "boss_chisha_demon", tileX: 6, tileY: 5 }],
        },
      ],
    ),
  );

  for (const ch of P3_FALLBACK_CHARACTERS) {
    if (!characters.has(ch.id)) characters.set(ch.id, ch);
  }
  for (const wpn of P3_FALLBACK_WEAPONS) {
    if (!weapons.has(wpn.id)) weapons.set(wpn.id, wpn);
  }
  for (const wpn of V13_FALLBACK_GOD_WEAPONS) {
    if (!weapons.has(wpn.id)) weapons.set(wpn.id, wpn);
  }
  for (const proj of P3_FALLBACK_PROJECTILES) {
    if (!projectiles.has(proj.id)) projectiles.set(proj.id, proj);
  }
  for (const proj of V13_FALLBACK_GOD_PROJECTILES) {
    if (!projectiles.has(proj.id)) projectiles.set(proj.id, proj);
  }
  for (const enemy of P3_FALLBACK_ENEMIES) {
    if (!enemies.has(enemy.id)) enemies.set(enemy.id, enemy);
  }
  for (const bossCfg of V11_FALLBACK_BOSSES) {
    if (!enemies.has(bossCfg.id)) enemies.set(bossCfg.id, bossCfg);
  }
  for (const item of P3_FALLBACK_ITEMS) {
    if (!items.has(item.id)) items.set(item.id, item);
  }
  for (const item of V11_FALLBACK_ITEMS) {
    if (!items.has(item.id)) items.set(item.id, item);
  }

  const sprites = new Map<string, SpriteManifestConfig>(
    SANDBOX_SPRITE_MANIFESTS.map((s) => [s.id, s]),
  );

  return {
    source: "fallback",
    elementReactions: SANDBOX_ELEMENT_REACTIONS,
    synergies: P3_FALLBACK_SYNERGIES,
    metaUnlocks: P3_FALLBACK_META_UNLOCKS,
    floors: V11_FALLBACK_FLOORS,
    cultivationArts: V11_FALLBACK_CULTIVATION_ARTS,
    forgeAffixes: V11_S2_FALLBACK_FORGE_AFFIXES,
    towerAnomalies: V11_S2_FALLBACK_TOWER_ANOMALIES,
    encounters: V12_FALLBACK_ENCOUNTERS,
    achievements: V12_FALLBACK_ACHIEVEMENTS,
    pets: V13_FALLBACK_PETS,
    weaponFusions: V13_FALLBACK_WEAPON_FUSIONS,
    characters,
    weapons,
    projectiles,
    enemies,
    items,
    rooms,
    sprites,
    warnings: [...warnings],
  };
}

export function assembleGameDataBundle(
  entries: ReadonlyArray<{ relPath: string; data: unknown }>,
  source: "runtime" | "fs",
  initialWarnings: readonly string[] = [],
): GameDataBundle {
  const warnings: string[] = [...initialWarnings];
  const fallback = createFallbackGameDataBundle();

  let elementReactions: ElementReactionConfig | null = null;
  let synergies: SynergyConfig | null = null;
  let metaUnlocks: MetaUnlockConfig | null = null;
  let floors: FloorThemeConfig | null = null;
  let cultivationArts: CultivationArtConfig | null = null;
  let forgeAffixes: ForgeAffixRootConfig | null = null;
  let towerAnomalies: TowerAnomalyConfig | null = null;
  let encounters: EncounterEventConfig | null = null;
  let achievements: AchievementConfig | null = null;
  let pets: PetConfig | null = null;
  let weaponFusions: WeaponFusionConfig | null = null;
  const characters = new Map<string, CharacterConfig>();
  const weapons = new Map<string, WeaponConfig>();
  const projectiles = new Map<string, ProjectileConfig>();
  const enemies = new Map<string, EnemyConfig>();
  const items = new Map<string, ItemConfig>();
  const rooms = new Map<string, RoomTemplateConfig>();
  const sprites = new Map<string, SpriteManifestConfig>();

  let validCount = 0;

  for (const entry of entries) {
    const category = resolveDataCategory(entry.relPath);
    if (!category) {
      continue;
    }
    const err = validateRuntimeEntity(category, entry.data);
    if (err) {
      warnings.push(`[DataLoader] Invalid ${category} at "${entry.relPath}": ${err}`);
      continue;
    }
    validCount += 1;

    switch (category) {
      case "element-reaction":
        elementReactions = entry.data as ElementReactionConfig;
        break;
      case "synergy":
        synergies = entry.data as SynergyConfig;
        break;
      case "meta-unlock":
        metaUnlocks = entry.data as MetaUnlockConfig;
        break;
      case "floor-theme":
        floors = entry.data as FloorThemeConfig;
        break;
      case "cultivation-art":
        cultivationArts = entry.data as CultivationArtConfig;
        break;
      case "forge-affix":
        forgeAffixes = entry.data as ForgeAffixRootConfig;
        break;
      case "tower-anomaly":
        towerAnomalies = entry.data as TowerAnomalyConfig;
        break;
      case "encounter-event":
        encounters = entry.data as EncounterEventConfig;
        break;
      case "achievement":
        achievements = entry.data as AchievementConfig;
        break;
      case "pet":
        pets = entry.data as PetConfig;
        break;
      case "weapon-fusion":
        weaponFusions = entry.data as WeaponFusionConfig;
        break;
      case "character": {
        const cfg = entry.data as CharacterConfig;
        characters.set(cfg.id, cfg);
        break;
      }
      case "weapon": {
        const cfg = entry.data as WeaponConfig;
        weapons.set(cfg.id, cfg);
        break;
      }
      case "projectile": {
        const cfg = entry.data as ProjectileConfig;
        projectiles.set(cfg.id, cfg);
        break;
      }
      case "enemy": {
        const cfg = entry.data as EnemyConfig;
        enemies.set(cfg.id, cfg);
        break;
      }
      case "item": {
        const cfg = entry.data as ItemConfig;
        items.set(cfg.id, cfg);
        break;
      }
      case "room-template": {
        const cfg = entry.data as RoomTemplateConfig;
        rooms.set(cfg.id, cfg);
        break;
      }
      case "sprite-manifest": {
        const cfg = entry.data as SpriteManifestConfig;
        sprites.set(cfg.id, cfg);
        break;
      }
    }
  }

  if (validCount === 0) {
    warnings.push("[DataLoader] No valid runtime data files loaded; falling back to built-in defaults.");
    return createFallbackGameDataBundle(warnings);
  }

  // Merge missing core categories from fallback so partial corruption never crashes the game
  if (!elementReactions) {
    warnings.push("[DataLoader] Missing element-reactions.json; using fallback rules.");
    elementReactions = fallback.elementReactions;
  }
  if (characters.size === 0) {
    warnings.push("[DataLoader] Missing characters; using fallback character.");
    for (const [k, v] of fallback.characters) characters.set(k, v);
  }
  if (weapons.size === 0) {
    warnings.push("[DataLoader] Missing weapons; using fallback weapons.");
    for (const [k, v] of fallback.weapons) weapons.set(k, v);
  }
  if (projectiles.size === 0) {
    warnings.push("[DataLoader] Missing projectiles; using fallback projectiles.");
    for (const [k, v] of fallback.projectiles) projectiles.set(k, v);
  }
  if (enemies.size === 0) {
    warnings.push("[DataLoader] Missing enemies; using fallback enemies.");
    for (const [k, v] of fallback.enemies) enemies.set(k, v);
  }
  if (items.size === 0) {
    warnings.push("[DataLoader] Missing items; using fallback items.");
    for (const [k, v] of fallback.items) items.set(k, v);
  }
  if (rooms.size === 0) {
    warnings.push("[DataLoader] Missing rooms; using fallback rooms.");
    for (const [k, v] of fallback.rooms) rooms.set(k, v);
  }
  if (sprites.size === 0) {
    warnings.push("[DataLoader] Missing sprite manifests; using fallback manifests.");
    for (const [k, v] of fallback.sprites) sprites.set(k, v);
  }

  // Gracefully fall back ONLY for missing singleton v1.2/v1.3 configs; never pollute
  // real data/ entity collections with unused fallback entries when real data exists.
  if (!synergies) {
    synergies = P3_FALLBACK_SYNERGIES;
  }
  if (!metaUnlocks) {
    metaUnlocks = P3_FALLBACK_META_UNLOCKS;
  }
  if (!floors) {
    floors = V11_FALLBACK_FLOORS;
  }
  if (!cultivationArts) {
    cultivationArts = V11_FALLBACK_CULTIVATION_ARTS;
  }
  if (!forgeAffixes) {
    forgeAffixes = V11_S2_FALLBACK_FORGE_AFFIXES;
  }
  if (!towerAnomalies) {
    towerAnomalies = V11_S2_FALLBACK_TOWER_ANOMALIES;
  }
  if (!encounters) {
    encounters = V12_FALLBACK_ENCOUNTERS;
  }
  if (!achievements) {
    achievements = V12_FALLBACK_ACHIEVEMENTS;
  }
  if (!pets) {
    pets = V13_FALLBACK_PETS;
  }
  if (!weaponFusions) {
    weaponFusions = V13_FALLBACK_WEAPON_FUSIONS;
  }

  return {
    source,
    elementReactions,
    synergies,
    metaUnlocks,
    floors,
    cultivationArts,
    forgeAffixes,
    towerAnomalies,
    encounters,
    achievements,
    pets,
    weaponFusions,
    characters,
    weapons,
    projectiles,
    enemies,
    items,
    rooms,
    sprites,
    warnings,
  };
}

export function normalizeBaseUrl(baseUrl?: string): string {
  const raw = baseUrl ?? "/";
  return raw.endsWith("/") ? raw : `${raw}/`;
}

/**
 * Browser runtime async data loader.
 * Fetches `/data/manifest.json` (or falls back to DEFAULT_DATA_FILE_LIST), loads every JSON
 * under `${baseUrl}data/`, validates schema shape, and gracefully degrades to fallback data
 * if offline or running in a headless environment without fetch.
 */
export async function loadGameDataFromFetch(
  options?: RuntimeDataLoadOptions,
): Promise<GameDataBundle> {
  const fetchFn = options?.fetchFn ?? (typeof fetch === "function" ? fetch : undefined);
  if (!fetchFn) {
    return createFallbackGameDataBundle([
      "[DataLoader] fetch API unavailable in this environment; using fallback defaults.",
    ]);
  }

  const base = normalizeBaseUrl(options?.baseUrl);
  const warnings: string[] = [];

  let files: readonly string[] = options?.manifestFiles ?? [];
  if (files.length === 0) {
    try {
      const manifestResp = await fetchFn(`${base}data/manifest.json`);
      if (manifestResp.ok) {
        const parsed = (await manifestResp.json()) as { files?: unknown };
        if (Array.isArray(parsed.files)) {
          files = parsed.files.filter((f): f is string => typeof f === "string");
        }
      }
    } catch {
      // Fallback to known MVP file list below
    }
    if (files.length === 0) {
      files = DEFAULT_DATA_FILE_LIST;
    }
  }

  const entries: Array<{ relPath: string; data: unknown }> = [];
  await Promise.all(
    files.map(async (relPath) => {
      const cleanRel = relPath.replace(/^\/+/, "");
      const url = `${base}data/${cleanRel}`;
      try {
        const resp = await fetchFn(url);
        if (!resp.ok) {
          warnings.push(`[DataLoader] HTTP ${resp.status} loading "${url}"`);
          return;
        }
        const json = (await resp.json()) as unknown;
        entries.push({ relPath: cleanRel, data: json });
      } catch (err) {
        warnings.push(
          `[DataLoader] Failed fetching "${url}": ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }),
  );

  return assembleGameDataBundle(entries, "runtime", warnings);
}

/**
 * Pixel sprite sheet registry & safe asset path resolver for the ancient Xianxia HUD.
 *
 * Uses `import.meta.env.BASE_URL` safely (works under Vite dev/build and Node/Vitest)
 * and tracks image loading states so crisp pixel sheets render cleanly while graceful
 * CSS/glyph fallbacks stay visible whenever an image is pending or unavailable.
 */

import type {
  CodexEntrySnapshot,
  ForgeOptionKind,
  MetaUnlockCategory,
  PetStage,
  WuXingElement,
} from "./contract.js";

export interface SpriteSheetDescriptor {
  readonly relativePath: string;
  readonly cols: number;
  readonly rows: number;
  readonly frameWidthPx: number;
  readonly frameHeightPx: number;
}

export const UI_SPRITE_SHEETS = {
  hearts: {
    relativePath: "assets/sprites/ui/ui_hud_hearts.png",
    cols: 4,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  resources: {
    relativePath: "assets/sprites/ui/ui_hud_resources.png",
    cols: 3,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  wuxing: {
    relativePath: "assets/sprites/ui/ui_wuxing_emblems.png",
    cols: 5,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  minimap: {
    relativePath: "assets/sprites/ui/ui_minimap_icons.png",
    cols: 7,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  ornaments: {
    relativePath: "assets/sprites/ui/ui_ornaments.png",
    cols: 13,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  cultivationArts: {
    relativePath: "assets/sprites/ui/ui_cultivation_arts.png",
    cols: 15,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  forgeAndAnomalies: {
    relativePath: "assets/sprites/ui/ui_forge_and_anomalies.png",
    cols: 25,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spiritForgeProp: {
    relativePath: "assets/sprites/props/prop_spirit_forge.png",
    cols: 4,
    rows: 1,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  encounterAndDummyProp: {
    relativePath: "assets/sprites/props/prop_encounter_and_dummy.png",
    cols: 6,
    rows: 2,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  chaosRiftProp: {
    relativePath: "assets/sprites/props/prop_chaos_rift.png",
    cols: 4,
    rows: 1,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  daoFruitFloor4: {
    relativePath: "assets/sprites/items/item_dao_fruit_floor4.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  npcsAndAchievements: {
    relativePath: "assets/sprites/ui/ui_npcs_and_achievements.png",
    cols: 30,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
} as const satisfies Record<string, SpriteSheetDescriptor>;

export const NPC_ENCOUNTER_ACHIEVEMENT_COL_BY_ID: Readonly<Record<string, number>> = {
  npc_alchemist_su: 0,
  npc_blacksmith_xuan: 1,
  enc_ancient_soul_altar: 2,
  enc_spirit_fortune_wheel: 3,
  enc_rescue_alchemist: 4,
  enc_rescue_blacksmith: 5,
  enc_ancient_spring: 6,
  enc_abyss_pact: 7,
  ach_slay_demons_100: 8,
  ach_boss_slayer: 9,
  ach_flawless_boss: 10,
  ach_three_realms_ascension: 11,
  ach_endless_tower_6: 12,
  ach_daily_tribulation_clear: 13,
  ach_wuxing_reaction_master: 14,
  ach_generation_link_adept: 15,
  ach_shield_breaker: 16,
  ach_spirit_forge_artisan: 17,
  ach_encounter_seeker: 18,
  ach_sect_reunion: 19,
  ach_deity_transformation: 20,
  ach_synergy_resonance: 21,
  ach_codex_weapons: 22,
  ach_codex_bestiary: 23,
  ach_codex_grandmaster: 24,
  ach_training_dps_peak: 25,
  ach_true_ending_clear: 26,
  ach_chaos_boss_flawless: 27,
  ach_pet_saint_stage: 28,
  ach_god_weapon_fused: 29,
};

export const FORGE_AND_ANOMALY_ICON_COL_BY_ID: Readonly<Record<string, number>> = {
  orb_metal: 0,
  orb_wood: 1,
  orb_water: 2,
  orb_fire: 3,
  orb_earth: 4,
  forge_anvil: 5,
  forge_expand_ammo: 6,
  expand_ammo: 6,
  affix_keen_edge: 7,
  affix_rapid_chant: 8,
  affix_twin_stream: 9,
  affix_pierce_heaven: 10,
  affix_ricochet_rune: 11,
  affix_spirit_reservoir: 12,
  affix_element_resonance: 13,
  affix_shield_breaker: 14,
  affix_siphon_crit: 15,
  anom_crimson_skyfire: 16,
  anom_swift_barrage: 17,
  anom_spirit_surge: 18,
  anom_mimic_swarm: 19,
  anom_frost_seal: 20,
  anom_golden_rend: 21,
  anom_aftershock_ruin: 22,
  anom_twin_fiends: 23,
  anom_abyss_curse_tide: 24,
};

export const ELEMENT_TO_ORB_COL: Readonly<Record<WuXingElement, number | null>> = {
  metal: 0,
  wood: 1,
  water: 2,
  fire: 3,
  earth: 4,
  none: null,
};

export const CULTIVATION_ART_ICON_COL_BY_ID: Readonly<Record<string, number>> = {
  art_wanjian_guizong: 0,
  art_frost_mirage_step: 1,
  art_jiuxiao_thunder_seal: 2,
  art_wuxing_pojie: 3,
  art_lingxi_huiling: 4,
  art_huixuan_jianqi: 5,
  art_guanhong_pojia: 6,
  art_danlu_lianhuan: 7,
  art_shadi_ninggang: 8,
  art_jifeng_yujian: 9,
  art_suodi_chengcun: 10,
  art_qinglian_yangsheng: 11,
  art_wuxing_ganying: 12,
  art_taiyi_hunyuan: 13,
  art_liuyun_shanbi: 14,
};

const KNOWN_SPRITE_MANIFESTS: Readonly<Record<string, SpriteSheetDescriptor>> = {
  // Characters (24x24, 4x5 standard cultivator sheets)
  spr_char_metal_sword: {
    relativePath: "assets/sprites/characters/char_metal_sword.png",
    cols: 4,
    rows: 5,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_char_fire_talisman: {
    relativePath: "assets/sprites/characters/char_fire_talisman.png",
    cols: 4,
    rows: 5,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_char_wood_water_wanderer: {
    relativePath: "assets/sprites/characters/char_wood_water_wanderer.png",
    cols: 4,
    rows: 5,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_char_earth_golemancer: {
    relativePath: "assets/sprites/characters/char_earth_golemancer.png",
    cols: 4,
    rows: 5,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_pet_fire_crow: {
    relativePath: "assets/sprites/characters/pet_fire_crow.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  // 1.3.0 Five-Element Spirit Pets (96x72 = 4x3, rows 0..2 = Stage 1/2/3 evolution)
  spr_pet_metal_sword_spirit: {
    relativePath: "assets/sprites/pets/pet_metal_sword_spirit.png",
    cols: 4,
    rows: 3,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_pet_wood_vine_sprite: {
    relativePath: "assets/sprites/pets/pet_wood_vine_sprite.png",
    cols: 4,
    rows: 3,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_pet_water_frost_turtle: {
    relativePath: "assets/sprites/pets/pet_water_frost_turtle.png",
    cols: 4,
    rows: 3,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_pet_fire_spirit_crow: {
    relativePath: "assets/sprites/pets/pet_fire_spirit_crow.png",
    cols: 4,
    rows: 3,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_pet_earth_stone_golem: {
    relativePath: "assets/sprites/pets/pet_earth_stone_golem.png",
    cols: 4,
    rows: 3,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  // Weapons (MVP + P3-B standard 4x2 sheets)
  spr_wpn_qingfeng_sword: {
    relativePath: "assets/sprites/weapons/wpn_qingfeng_sword.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 28,
    frameHeightPx: 12,
  },
  spr_wpn_lihuo_fan: {
    relativePath: "assets/sprites/weapons/wpn_lihuo_fan.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 22,
    frameHeightPx: 16,
  },
  spr_wpn_guishui_staff: {
    relativePath: "assets/sprites/weapons/wpn_guishui_staff.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 30,
    frameHeightPx: 12,
  },
  spr_wpn_chiyan_talisman: {
    relativePath: "assets/sprites/weapons/wpn_chiyan_talisman.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 22,
    frameHeightPx: 16,
  },
  spr_wpn_cuishui_needle: {
    relativePath: "assets/sprites/weapons/wpn_cuishui_needle.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 26,
    frameHeightPx: 16,
  },
  spr_wpn_houtu_bell: {
    relativePath: "assets/sprites/weapons/wpn_houtu_bell.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 24,
    frameHeightPx: 16,
  },
  spr_wpn_yanlong_spear: {
    relativePath: "assets/sprites/weapons/wpn_yanlong_spear.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 32,
    frameHeightPx: 12,
  },
  spr_wpn_qingmu_vine_staff: {
    relativePath: "assets/sprites/weapons/wpn_qingmu_vine_staff.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 30,
    frameHeightPx: 12,
  },
  spr_wpn_taiji_disc: {
    relativePath: "assets/sprites/weapons/wpn_taiji_disc.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 22,
    frameHeightPx: 22,
  },
  // 1.3.0 Gold Dual-Element God Weapons (4x2 sheets)
  spr_wpn_god_taiyi_frost_sword: {
    relativePath: "assets/sprites/weapons/wpn_god_taiyi_frost_sword.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 32,
    frameHeightPx: 14,
  },
  spr_wpn_god_fenlin_flame_fan: {
    relativePath: "assets/sprites/weapons/wpn_god_fenlin_flame_fan.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 26,
    frameHeightPx: 18,
  },
  spr_wpn_god_molten_dragon_cannon: {
    relativePath: "assets/sprites/weapons/wpn_god_molten_dragon_cannon.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 32,
    frameHeightPx: 16,
  },
  spr_wpn_god_lingze_jade_needle: {
    relativePath: "assets/sprites/weapons/wpn_god_lingze_jade_needle.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 28,
    frameHeightPx: 18,
  },
  spr_wpn_god_wuxing_taiji_blade: {
    relativePath: "assets/sprites/weapons/wpn_god_wuxing_taiji_blade.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  // Items (MVP + P3-B 16x16 icons)
  spr_item_sword_ward: {
    relativePath: "assets/sprites/items/item_sword_ward.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_dao_fruit_floor1: {
    relativePath: "assets/sprites/items/item_dao_fruit_floor1.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_dao_fruit_floor2: {
    relativePath: "assets/sprites/items/item_dao_fruit_floor2.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_dao_fruit_floor3: {
    relativePath: "assets/sprites/items/item_dao_fruit_floor3.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_dao_fruit_floor4: {
    relativePath: "assets/sprites/items/item_dao_fruit_floor4.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_metal_sword_heart: {
    relativePath: "assets/sprites/items/item_metal_sword_heart.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_xuanbing_tassel: {
    relativePath: "assets/sprites/items/item_xuanbing_tassel.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_spirit_stone: {
    relativePath: "assets/sprites/items/item_spirit_stone.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_ammo_pouch: {
    relativePath: "assets/sprites/items/item_ammo_pouch.png",
    cols: 1,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_blank_talisman: {
    relativePath: "assets/sprites/items/item_blank_talisman.png",
    cols: 1,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_heart_full: {
    relativePath: "assets/sprites/items/item_heart_full.png",
    cols: 1,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_heart_half: {
    relativePath: "assets/sprites/items/item_heart_half.png",
    cols: 1,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_jade_key: {
    relativePath: "assets/sprites/items/item_jade_key.png",
    cols: 1,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_qi_armor: {
    relativePath: "assets/sprites/items/item_qi_armor.png",
    cols: 1,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_fire_crow_seal: {
    relativePath: "assets/sprites/items/item_fire_crow_seal.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_xumi_slow_array: {
    relativePath: "assets/sprites/items/item_xumi_slow_array.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_earth_bastion_seal: {
    relativePath: "assets/sprites/items/item_earth_bastion_seal.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_fire_talisman_core: {
    relativePath: "assets/sprites/items/item_fire_talisman_core.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_lotus_dual_root: {
    relativePath: "assets/sprites/items/item_lotus_dual_root.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_earth_golem_core: {
    relativePath: "assets/sprites/items/item_earth_golem_core.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_xuanji_lockpick: {
    relativePath: "assets/sprites/items/item_xuanji_lockpick.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_shatter_qi_mirror: {
    relativePath: "assets/sprites/items/item_shatter_qi_mirror.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_ricochet_jade_ring: {
    relativePath: "assets/sprites/items/item_ricochet_jade_ring.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_phantom_step_boots: {
    relativePath: "assets/sprites/items/item_phantom_step_boots.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_blood_demon_seal: {
    relativePath: "assets/sprites/items/item_blood_demon_seal.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_abyss_soul_lantern: {
    relativePath: "assets/sprites/items/item_abyss_soul_lantern.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_prop_spirit_forge: {
    relativePath: "assets/sprites/props/prop_spirit_forge.png",
    cols: 4,
    rows: 1,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_prop_encounter_and_dummy: {
    relativePath: "assets/sprites/props/prop_encounter_and_dummy.png",
    cols: 6,
    rows: 2,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_prop_chaos_rift: {
    relativePath: "assets/sprites/props/prop_chaos_rift.png",
    cols: 4,
    rows: 1,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_ui_npcs_and_achievements: {
    relativePath: "assets/sprites/ui/ui_npcs_and_achievements.png",
    cols: 30,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  // Enemies & Bosses (for Myriad Codex display)
  spr_enemy_wood_puppet: {
    relativePath: "assets/sprites/enemies/enemy_wood_puppet.png",
    cols: 4,
    rows: 4,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_enemy_flame_cultivator: {
    relativePath: "assets/sprites/enemies/enemy_flame_cultivator.png",
    cols: 4,
    rows: 4,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_enemy_earth_sniper_golem: {
    relativePath: "assets/sprites/enemies/enemy_earth_sniper_golem.png",
    cols: 4,
    rows: 4,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_enemy_charger_bomber: {
    relativePath: "assets/sprites/enemies/enemy_charger_bomber.png",
    cols: 4,
    rows: 4,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_enemy_formation_controller: {
    relativePath: "assets/sprites/enemies/enemy_formation_controller.png",
    cols: 4,
    rows: 4,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_enemy_spirit_summoner: {
    relativePath: "assets/sprites/enemies/enemy_spirit_summoner.png",
    cols: 4,
    rows: 4,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_enemy_chest_mimic: {
    relativePath: "assets/sprites/enemies/enemy_chest_mimic.png",
    cols: 4,
    rows: 5,
    frameWidthPx: 24,
    frameHeightPx: 24,
  },
  spr_boss_chisha_demon: {
    relativePath: "assets/sprites/enemies/boss_chisha_demon.png",
    cols: 4,
    rows: 4,
    frameWidthPx: 48,
    frameHeightPx: 48,
  },
  spr_boss_xuanming_flood_dragon: {
    relativePath: "assets/sprites/enemies/boss_xuanming_flood_dragon.png",
    cols: 4,
    rows: 4,
    frameWidthPx: 48,
    frameHeightPx: 48,
  },
  spr_boss_taixu_wuxing_lord: {
    relativePath: "assets/sprites/enemies/boss_taixu_wuxing_lord.png",
    cols: 4,
    rows: 4,
    frameWidthPx: 48,
    frameHeightPx: 48,
  },
  spr_boss_taichu_chaos_sovereign: {
    relativePath: "assets/sprites/enemies/boss_taichu_chaos_sovereign.png",
    cols: 4,
    rows: 4,
    frameWidthPx: 48,
    frameHeightPx: 48,
  },
};

export function resolveBaseUrl(): string {
  const rawBase =
    typeof import.meta.env === "object" &&
    import.meta.env !== null &&
    typeof import.meta.env.BASE_URL === "string" &&
    import.meta.env.BASE_URL.length > 0
      ? import.meta.env.BASE_URL
      : "/";
  return rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
}

export function resolveAssetUrl(relativePath: string): string {
  const cleanRel = relativePath.replace(/^\/+/, "");
  return `${resolveBaseUrl()}${cleanRel}`;
}

export function resolveSpriteDescriptor(
  spriteId: string,
  category: "weapon" | "item" | "character",
): SpriteSheetDescriptor | null {
  const exact = KNOWN_SPRITE_MANIFESTS[spriteId];
  if (exact) {
    return exact;
  }
  if (!spriteId || !/^[a-zA-Z0-9_-]+$/.test(spriteId)) {
    return null;
  }
  const stem = spriteId.replace(/^spr_/, "");
  if (category === "character") {
    return {
      relativePath: `assets/sprites/characters/${stem}.png`,
      cols: 4,
      rows: 5,
      frameWidthPx: 24,
      frameHeightPx: 24,
    };
  }
  if (category === "weapon") {
    return {
      relativePath: `assets/sprites/weapons/${stem}.png`,
      cols: 4,
      rows: 2,
      frameWidthPx: 28,
      frameHeightPx: 16,
    };
  }
  return {
    relativePath: `assets/sprites/items/${stem}.png`,
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  };
}

export function resolveMetaUnlockSprite(
  spriteId: string,
  category: MetaUnlockCategory,
): SpriteSheetDescriptor | null {
  if (category === "character") {
    return resolveSpriteDescriptor(spriteId, "character");
  }
  if (category === "weapon") {
    return resolveSpriteDescriptor(spriteId, "weapon");
  }
  return resolveSpriteDescriptor(spriteId, "item");
}

export interface SpriteSliceRef {
  readonly sheet: SpriteSheetDescriptor;
  readonly col: number;
  readonly row: number;
}

function hashArtIdToCol(artId: string, cols: number): number {
  let hash = 0;
  for (let i = 0; i < artId.length; i++) {
    hash = (hash * 31 + artId.charCodeAt(i)) >>> 0;
  }
  return cols > 0 ? hash % cols : 0;
}

/**
 * Resolves a cultivation art icon slice.
 * - Matches the shared 15-icon sheet `spr_ui_cultivation_arts` by exact `artId` column
 *   (falling back to deterministic column hash for synthetic/custom art IDs).
 * - Falls back to individual item sprite descriptors if an art references a custom spriteId.
 */
export function resolveCultivationArtIcon(
  artId: string,
  spriteId: string,
): SpriteSliceRef | null {
  const knownCol = CULTIVATION_ART_ICON_COL_BY_ID[artId];
  if (
    spriteId === "spr_ui_cultivation_arts" ||
    (knownCol !== undefined && (!spriteId || spriteId === "spr_ui_cultivation_arts"))
  ) {
    const sheet = UI_SPRITE_SHEETS.cultivationArts;
    const col = knownCol ?? hashArtIdToCol(artId, sheet.cols);
    return { sheet, col, row: 0 };
  }

  const individual = resolveSpriteDescriptor(spriteId, "item");
  if (individual) {
    return { sheet: individual, col: 0, row: 0 };
  }
  if (knownCol !== undefined) {
    return { sheet: UI_SPRITE_SHEETS.cultivationArts, col: knownCol, row: 0 };
  }
  return null;
}

/**
 * Resolves a Spirit Forge option icon slice from `spr_ui_forge_and_anomalies`
 * (or falls back to an individual item sprite manifest if a custom spriteId is provided).
 */
export function resolveForgeOptionIcon(
  optionId: string,
  kind: ForgeOptionKind,
  element: WuXingElement,
  spriteId: string,
): SpriteSliceRef | null {
  const sheet = UI_SPRITE_SHEETS.forgeAndAnomalies;
  const directCol = FORGE_AND_ANOMALY_ICON_COL_BY_ID[optionId];

  if (!spriteId || spriteId === "spr_ui_forge_and_anomalies") {
    if (directCol !== undefined) {
      return { sheet, col: directCol, row: 0 };
    }
    if (kind === "expand_ammo") {
      return { sheet, col: 6, row: 0 };
    }
    if (kind === "infuse_orb") {
      const orbCol = ELEMENT_TO_ORB_COL[element];
      return { sheet, col: orbCol ?? 5, row: 0 };
    }
    return { sheet, col: 5, row: 0 };
  }

  const individual = resolveSpriteDescriptor(spriteId, "item");
  if (individual) {
    return { sheet: individual, col: 0, row: 0 };
  }
  if (directCol !== undefined) {
    return { sheet, col: directCol, row: 0 };
  }
  return { sheet, col: kind === "expand_ammo" ? 6 : 5, row: 0 };
}

/**
 * Resolves a Tower Anomaly icon slice from `spr_ui_forge_and_anomalies`
 * (columns 16..24 for the 9 canonical anomalies, with deterministic fallback).
 */
export function resolveAnomalyIcon(
  anomalyId: string,
  spriteId: string,
): SpriteSliceRef | null {
  const sheet = UI_SPRITE_SHEETS.forgeAndAnomalies;
  const directCol = FORGE_AND_ANOMALY_ICON_COL_BY_ID[anomalyId];

  if (!spriteId || spriteId === "spr_ui_forge_and_anomalies") {
    if (directCol !== undefined) {
      return { sheet, col: directCol, row: 0 };
    }
    const offset = hashArtIdToCol(anomalyId, 9);
    return { sheet, col: 16 + offset, row: 0 };
  }

  const individual = resolveSpriteDescriptor(spriteId, "item");
  if (individual) {
    return { sheet: individual, col: 0, row: 0 };
  }
  if (directCol !== undefined) {
    return { sheet, col: directCol, row: 0 };
  }
  return { sheet, col: 16 + hashArtIdToCol(anomalyId, 9), row: 0 };
}

/**
 * Resolves a Sect NPC portrait or Encounter emblem from `spr_ui_npcs_and_achievements`
 * (or falls back to an individual sprite manifest if a custom spriteId is provided).
 */
export function resolveNpcOrEncounterIcon(
  entityId: string,
  spriteId: string,
): SpriteSliceRef | null {
  const sheet = UI_SPRITE_SHEETS.npcsAndAchievements;
  const directCol = NPC_ENCOUNTER_ACHIEVEMENT_COL_BY_ID[entityId];

  if (
    !spriteId ||
    spriteId === "spr_ui_npcs_and_achievements" ||
    spriteId === "spr_prop_encounter_and_dummy"
  ) {
    if (directCol !== undefined) {
      return { sheet, col: directCol, row: 0 };
    }
    if (spriteId === "spr_prop_encounter_and_dummy") {
      return { sheet: UI_SPRITE_SHEETS.encounterAndDummyProp, col: 0, row: 0 };
    }
    const offset = hashArtIdToCol(entityId, 6);
    return { sheet, col: 2 + offset, row: 0 };
  }

  const exact = KNOWN_SPRITE_MANIFESTS[spriteId];
  if (exact) {
    return { sheet: exact, col: 0, row: 0 };
  }
  if (directCol !== undefined) {
    return { sheet, col: directCol, row: 0 };
  }
  return { sheet: UI_SPRITE_SHEETS.encounterAndDummyProp, col: 0, row: 0 };
}

/**
 * Resolves an Achievement medal icon from `spr_ui_npcs_and_achievements`
 * (columns 8..25 for the 18 canonical achievements, with deterministic fallback).
 */
export function resolveAchievementIcon(
  achievementId: string,
  spriteId: string,
): SpriteSliceRef | null {
  const sheet = UI_SPRITE_SHEETS.npcsAndAchievements;
  const directCol = NPC_ENCOUNTER_ACHIEVEMENT_COL_BY_ID[achievementId];

  if (!spriteId || spriteId === "spr_ui_npcs_and_achievements") {
    if (directCol !== undefined) {
      return { sheet, col: directCol, row: 0 };
    }
    const offset = hashArtIdToCol(achievementId, 22);
    return { sheet, col: 8 + offset, row: 0 };
  }

  const exact = KNOWN_SPRITE_MANIFESTS[spriteId];
  if (exact) {
    return { sheet: exact, col: 0, row: 0 };
  }
  if (directCol !== undefined) {
    return { sheet, col: directCol, row: 0 };
  }
  return { sheet, col: 8 + hashArtIdToCol(achievementId, 22), row: 0 };
}

/**
 * Resolves a Five-Element Spirit Pet sprite slice for the requested evolution stage
 * (`1 = 幼灵 -> row 0`, `2 = 灵兽 -> row 1`, `3 = 圣兽 -> row 2`).
 */
export function resolvePetSprite(
  spriteId: string,
  stage: PetStage = 1,
): SpriteSliceRef | null {
  const targetRow = Math.max(0, Math.min(2, stage - 1));
  const exact = KNOWN_SPRITE_MANIFESTS[spriteId];
  if (exact) {
    return {
      sheet: exact,
      col: 0,
      row: Math.min(targetRow, Math.max(0, exact.rows - 1)),
    };
  }
  if (!spriteId || !/^[a-zA-Z0-9_-]+$/.test(spriteId)) {
    return null;
  }
  const stem = spriteId.replace(/^spr_/, "");
  return {
    sheet: {
      relativePath: `assets/sprites/pets/${stem}.png`,
      cols: 4,
      rows: 3,
      frameWidthPx: 24,
      frameHeightPx: 24,
    },
    col: 0,
    row: targetRow,
  };
}

/**
 * Resolves any Myriad Codex entry sprite across all 7 frozen categories
 * (`weapon`, `enemy`, `boss`, `synergy`, `art`, `anomaly`, `pet`).
 */
export function resolveCodexSprite(entry: CodexEntrySnapshot): SpriteSliceRef | null {
  if (entry.category === "art") {
    return resolveCultivationArtIcon(entry.id, entry.spriteId);
  }
  if (entry.category === "anomaly") {
    return resolveAnomalyIcon(entry.id, entry.spriteId);
  }
  if (entry.category === "pet") {
    const key = entry.spriteId || `spr_${entry.id}`;
    const petSlice = resolvePetSprite(key, 1);
    if (petSlice) {
      return petSlice;
    }
    const elCol = ELEMENT_TO_ORB_COL[entry.element];
    if (elCol !== null) {
      return { sheet: UI_SPRITE_SHEETS.wuxing, col: elCol, row: 0 };
    }
    return null;
  }
  if (entry.category === "weapon") {
    const desc = resolveSpriteDescriptor(entry.spriteId || `spr_${entry.id}`, "weapon");
    return desc ? { sheet: desc, col: 0, row: 0 } : null;
  }
  if (entry.category === "enemy" || entry.category === "boss") {
    const key = entry.spriteId || `spr_${entry.id}`;
    const exact = KNOWN_SPRITE_MANIFESTS[key];
    if (exact) {
      const idleRow = key === "spr_enemy_chest_mimic" ? 1 : 0;
      return { sheet: exact, col: 0, row: idleRow };
    }
    if (/^[a-zA-Z0-9_-]+$/.test(key)) {
      const stem = key.replace(/^spr_/, "");
      const isBoss = entry.category === "boss" || stem.startsWith("boss_");
      return {
        sheet: {
          relativePath: `assets/sprites/enemies/${stem}.png`,
          cols: 4,
          rows: 4,
          frameWidthPx: isBoss ? 48 : 24,
          frameHeightPx: isBoss ? 48 : 24,
        },
        col: 0,
        row: 0,
      };
    }
    return null;
  }
  // synergy: use exact sprite if known, else element emblem or ornament spark
  if (entry.spriteId) {
    const exact = KNOWN_SPRITE_MANIFESTS[entry.spriteId];
    if (exact) {
      return { sheet: exact, col: 0, row: 0 };
    }
    if (entry.spriteId === "spr_ui_wuxing_emblems") {
      const elCol = ELEMENT_TO_ORB_COL[entry.element];
      if (elCol !== null) {
        return { sheet: UI_SPRITE_SHEETS.wuxing, col: elCol, row: 0 };
      }
    }
    if (entry.spriteId === "spr_ui_forge_and_anomalies") {
      const orbCol = ELEMENT_TO_ORB_COL[entry.element];
      return { sheet: UI_SPRITE_SHEETS.forgeAndAnomalies, col: orbCol ?? 5, row: 0 };
    }
    const itemDesc = resolveSpriteDescriptor(entry.spriteId, "item");
    if (itemDesc) {
      return { sheet: itemDesc, col: 0, row: 0 };
    }
  }
  const elCol = ELEMENT_TO_ORB_COL[entry.element];
  if (elCol !== null) {
    return { sheet: UI_SPRITE_SHEETS.wuxing, col: elCol, row: 0 };
  }
  return { sheet: UI_SPRITE_SHEETS.ornaments, col: 3, row: 0 };
}

/**
 * Computes exact CSS `background-position` percentage for a column/row slice.
 * For `cols = 4`, columns 0..3 map to `0%, 33.3333%, 66.6667%, 100%`.
 */
export function computeSlicePositionPct(index: number, count: number): string {
  if (count <= 1 || index <= 0) {
    return "0%";
  }
  const clamped = Math.min(index, count - 1);
  return `${(clamped / (count - 1)) * 100}%`;
}

export function applySpriteSlice(
  el: HTMLElement,
  sheet: SpriteSheetDescriptor,
  col: number,
  row: number = 0,
): void {
  const url = resolveAssetUrl(sheet.relativePath);
  el.style.backgroundImage = `url("${url}")`;
  el.style.backgroundSize = `${sheet.cols * 100}% ${sheet.rows * 100}%`;
  el.style.backgroundPosition = `${computeSlicePositionPct(col, sheet.cols)} ${computeSlicePositionPct(row, sheet.rows)}`;
}

type LoadStatus = "loading" | "loaded" | "error";

interface LoadEntry {
  status: LoadStatus;
  listeners: Set<(loaded: boolean) => void>;
}

/**
 * Scoped image loader bound to a single HUD mount lifecycle.
 * Calling `dispose()` cancels all pending callbacks so unmounted DOM nodes are never touched.
 */
export class HudSpritePreloader {
  private readonly entries = new Map<string, LoadEntry>();
  private readonly activeImages = new Set<HTMLImageElement>();
  private disposed = false;

  public watch(relativePath: string, onResult: (loaded: boolean) => void): () => void {
    if (this.disposed) {
      return () => {};
    }

    const url = resolveAssetUrl(relativePath);
    const existing = this.entries.get(url);
    if (existing) {
      if (existing.status === "loaded") {
        onResult(true);
        return () => {};
      }
      if (existing.status === "error") {
        onResult(false);
        return () => {};
      }
      existing.listeners.add(onResult);
      return () => {
        existing.listeners.delete(onResult);
      };
    }

    if (typeof Image === "undefined") {
      onResult(false);
      return () => {};
    }

    const entry: LoadEntry = {
      status: "loading",
      listeners: new Set([onResult]),
    };
    this.entries.set(url, entry);

    const img = new Image();
    this.activeImages.add(img);

    const finish = (ok: boolean): void => {
      img.onload = null;
      img.onerror = null;
      this.activeImages.delete(img);
      if (this.disposed) {
        return;
      }
      entry.status = ok ? "loaded" : "error";
      const callbacks = Array.from(entry.listeners);
      entry.listeners.clear();
      for (const cb of callbacks) {
        cb(ok);
      }
    };

    img.onload = () => finish(img.naturalWidth > 0 && img.naturalHeight > 0);
    img.onerror = () => finish(false);
    img.src = url;

    if (img.complete) {
      finish(img.naturalWidth > 0 && img.naturalHeight > 0);
    }

    return () => {
      entry.listeners.delete(onResult);
    };
  }

  public dispose(): void {
    this.disposed = true;
    for (const img of this.activeImages) {
      img.onload = null;
      img.onerror = null;
    }
    this.activeImages.clear();
    for (const entry of this.entries.values()) {
      entry.listeners.clear();
    }
    this.entries.clear();
  }
}

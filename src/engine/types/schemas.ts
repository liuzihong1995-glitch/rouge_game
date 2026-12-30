export type SchemaVersion = "1.1.0";
export type SchemaVersionV12 = "1.2.0";
export type SchemaVersionV13 = "1.3.0";
export type SchemaVersionV14 = "1.4.0";
export type SchemaVersionV15 = "1.5.0";
export type SchemaVersionV16 = "1.6.0";

export type WuXingElement = "metal" | "wood" | "water" | "fire" | "earth";
export type ElementType = WuXingElement | "none";

export type Direction4 = "north" | "south" | "east" | "west";

export interface Vec2 {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Rarity = "white" | "green" | "blue" | "purple" | "gold";

export type PaletteLayer =
  | "background"
  | "actor"
  | "player_projectile"
  | "enemy_projectile"
  | "element_vfx"
  | "ui";

export type FallbackShape = "rect" | "circle" | "diamond" | "capsule" | "bar";

export type ElementReactionEffectType =
  | "dot_burn"
  | "slow_pierce"
  | "lava_zone"
  | "root_regen"
  | "knockback_armor"
  | "vapor_burst"
  | "temper_shatter";

export interface ElementReactionRule {
  id: string;
  name: string;
  description?: string;
  triggerElements: [WuXingElement, WuXingElement];
  effectType: ElementReactionEffectType;
  durationMs: number;
  damageMultiplier: number;
  areaRadiusPx: number;
  vfxSpriteId: string;
  tickIntervalMs?: number;
  slowMultiplier?: number;
  knockbackPxPerSec?: number;
  armorGrantAmount?: number;
  healHalfHearts?: number;
  internalCooldownMs?: number;
  hitstopMs?: number;
  color?: string;
}

export interface ElementReactionConfig {
  schemaVersion: SchemaVersion;
  id: string;
  counterMatrix: Record<WuXingElement, WuXingElement>;
  counterMultiplier: number;
  resistedMultiplier: number;
  shieldBreakBonus: number;
  defaultMarkDurationMs?: number;
  reactionInternalCooldownMs?: number;
  reactions: ElementReactionRule[];
}

export interface SpriteAnimationSpec {
  row: number;
  startCol: number;
  frameCount: number;
  fps: number;
  loop: boolean;
  flipX?: boolean;
}

export interface SpriteManifestConfig {
  schemaVersion: SchemaVersion;
  id: string;
  imagePath: string;
  gridSizePx: 24;
  frameWidthPx: number;
  frameHeightPx: number;
  anchor: Vec2;
  element?: ElementType;
  paletteLayer: PaletteLayer;
  fallback: {
    shape: FallbackShape;
    fillColor: string;
    outlineColor?: string;
    widthPx?: number;
    heightPx?: number;
  };
  animations: Record<string, SpriteAnimationSpec>;
}

export interface CharacterElementalBonuses {
  damageBonusByElement?: Partial<Record<WuXingElement, number>>;
  counterMultiplierBonus?: number;
  reactionDamageBonus?: number;
  shieldBreakBonus?: number;
}

export interface CharacterConfig {
  schemaVersion: SchemaVersion;
  id: string;
  name: string;
  sectTitle: string;
  spiritRoot: ElementType;
  secondarySpiritRoot?: ElementType;
  elementalBonuses: CharacterElementalBonuses;
  description?: string;
  spriteId: string;
  hitbox: {
    widthPx: number;
    heightPx: number;
    offsetX?: number;
    offsetY?: number;
  };
  weaponMountOffset: Vec2;
  stats: {
    maxHalfHearts: number;
    startingArmor: number;
    armorOnly?: boolean;
    moveSpeedPxPerSec: number;
    startingBlanks: number;
    minBlanksPerFloor: number;
    startingKeys: number;
    startingCoins: number;
    activeItemSlots: number;
  };
  dodgeRoll: {
    invulnerableMs: number;
    recoveryMs: number;
    cooldownMs: number;
    speedMultiplier: number;
    recoverySpeedMultiplier: number;
  };
  loadout: {
    primaryWeaponId: string;
    secondaryWeaponId?: string | null;
    activeItemIds: string[];
    passiveItemIds: string[];
  };
}

export type ArtifactForm =
  | "flying_sword"
  | "talisman"
  | "staff"
  | "fan"
  | "formation_disc"
  | "spirit_bow"
  | "bell";

export type WeaponArchetype =
  | "rapid"
  | "spread"
  | "precision"
  | "beam"
  | "gimmick";

export type WeaponFireMode = "semi" | "auto" | "burst" | "charge" | "beam";

export type WeaponReloadEffect =
  | "none"
  | "throw_artifact"
  | "clear_bullets"
  | "crit_followup";

export interface WeaponConfig {
  schemaVersion: SchemaVersion;
  id: string;
  name: string;
  description?: string;
  element: ElementType;
  secondaryElement?: ElementType | null;
  artifactForm: ArtifactForm;
  spriteId: string;
  rarity: Rarity;
  archetype: WeaponArchetype;
  fireMode: WeaponFireMode;
  gripAnchor: Vec2;
  muzzleOffset: Vec2;
  projectileId: string;
  infiniteAmmo: boolean;
  magazineSize: number;
  maxReserveAmmo: number;
  ammoPerShot?: number;
  reloadMs: number;
  fireIntervalMs: number;
  projectilesPerShot: number;
  spreadDeg: number;
  chargeMs?: number;
  recoil: {
    kickPx: number;
    knockbackPxPerSec?: number;
    spreadIncreaseDeg?: number;
  };
  screenShake: {
    intensityPx: number;
    durationMs: number;
  };
  hitstopMs?: number;
  shellCasing?: {
    enabled: boolean;
    color?: string;
  };
  muzzleFlash?: {
    spriteId?: string;
    durationMs: number;
    color?: string;
  };
  reloadEffect?: WeaponReloadEffect;
  synergyTags?: string[];
}

export type ProjectileFaction = "player" | "enemy" | "neutral";

export type StatusEffectType = "burn" | "freeze" | "poison" | "shock";

export interface ApplyElementStatusConfig {
  element: WuXingElement;
  durationMs: number;
  stacks: number;
}

export interface ProjectileConfig {
  schemaVersion: SchemaVersion;
  id: string;
  faction: ProjectileFaction;
  element: ElementType;
  applyElementStatus?: ApplyElementStatusConfig | null;
  spriteId?: string | null;
  speedPxPerSec: number;
  radiusPx: number;
  damage: number;
  lifetimeMs: number;
  pierceCount: number;
  bounceCount: number;
  homingStrengthDegPerSec?: number;
  knockbackPxPerSec?: number;
  ignoresCover?: boolean;
  tableDurabilityDamage?: number;
  canDetectSecretWall?: boolean;
  coreColor: string;
  outlineColor: string;
  statusEffect?: {
    type: StatusEffectType;
    durationMs: number;
    dps?: number;
    slowMultiplier?: number;
  };
}

export type EnemyRole =
  | "grunt"
  | "shotgunner"
  | "sniper"
  | "charger"
  | "controller"
  | "support"
  | "mimic"
  | "boss";

export type AttackPatternType =
  | "aimed_single"
  | "aimed_burst"
  | "fan_spread"
  | "radial_ring"
  | "spiral"
  | "sniper_laser"
  | "dash_charge"
  | "hazard_zone"
  | "summon";

export interface ElementalShieldConfig {
  element: WuXingElement;
  maxShieldHp: number;
  counterBreakMultiplier: number;
  regenDelayMs?: number;
  staggerOnBreakMs?: number;
}

export interface EnemyAttackPattern {
  id: string;
  name?: string;
  patternType: AttackPatternType;
  projectileId?: string | null;
  telegraphMs?: number;
  telegraphStyle?: "none" | "flash" | "laser_line" | "ground_marker";
  bulletCount?: number;
  spreadDeg?: number;
  burstCount?: number;
  burstIntervalMs?: number;
  dashSpeedPxPerSec?: number;
  dashDurationMs?: number;
  cooldownMs: number;
  recoveryWindowMs: number;
  weight?: number;
  minHpRatio?: number;
  maxHpRatio?: number;
  summonEnemyId?: string;
  summonCount?: number;
}

export interface EnemyConfig {
  schemaVersion: SchemaVersion;
  id: string;
  name: string;
  description?: string;
  element: ElementType;
  elementalShield?: ElementalShieldConfig | null;
  role: EnemyRole;
  isBoss: boolean;
  spriteId: string;
  hitbox: {
    widthPx: number;
    heightPx: number;
  };
  stats: {
    maxHp: number;
    moveSpeedPxPerSec: number;
    contactDamage: number;
    knockbackResistance: number;
    preferredRangePx?: number;
    aggroRangePx?: number;
  };
  telegraphMs: number;
  attackPatterns: EnemyAttackPattern[];
  deathProjectile?: {
    projectileId: string;
    bulletCount: number;
  };
  lootTable: {
    coinMin: number;
    coinMax: number;
    drops: Array<{
      itemId: string;
      chance: number;
      minCount?: number;
      maxCount?: number;
    }>;
    flawlessBossDropItemId?: string | null;
  };
}

export type CultivationCategory =
  | "talisman"
  | "pill"
  | "treasure"
  | "dao_fruit"
  | "pickup";

export interface ReactionModifierConfig {
  reactionId: string;
  damageMultiplierAdd?: number;
  areaRadiusBonusPx?: number;
  durationBonusMs?: number;
}

export interface ItemConfig {
  schemaVersion: SchemaVersion;
  id: string;
  name: string;
  description?: string;
  element: ElementType;
  cultivationCategory: CultivationCategory;
  itemType: "active" | "passive" | "pickup" | "relic";
  category:
    | "bullet_mod"
    | "dodge_mod"
    | "defense"
    | "economy_risk"
    | "consumable"
    | "stat_relic";
  rarity: Rarity;
  spriteId: string;
  shopPriceCoins?: number;
  curseDelta?: number;
  activeConfig?: {
    cooldownType: "damage" | "time" | "rooms" | "single_use";
    cooldownValue: number;
    effectType:
      | "sword_ward"
      | "refill_current_weapon_ammo"
      | "lockpick_chest"
      | "time_slow_field"
      | "trigger_blank"
      | "heal_player"
      | "custom";
    params?: Record<string, unknown>;
  };
  pickupConfig?: {
    resource:
      | "half_heart"
      | "armor"
      | "blank"
      | "key"
      | "coin"
      | "ammo_current"
      | "ammo_all";
    amount: number;
  };
  statModifiers: Array<{
    stat:
      | "maxHalfHearts"
      | "armor"
      | "moveSpeed"
      | "damageMultiplier"
      | "fireRateMultiplier"
      | "reloadTimeMultiplier"
      | "spreadMultiplier"
      | "dodgeInvulnerableMs"
      | "shopDiscountRatio"
      | "activeItemSlots"
      | "projectileBounce"
      | "projectilePierce"
      | "projectileSpeedMultiplier"
      | "counterMultiplierBonus"
      | "reactionDamageBonus";
    op: "add" | "multiply" | "set";
    value: number;
  }>;
  reactionModifiers?: ReactionModifierConfig[];
  synergyTags: string[];
}

export type RoomType =
  | "start"
  | "combat"
  | "treasure"
  | "shop"
  | "special"
  | "secret"
  | "boss";

export type RoomPropType =
  | "stone_table"
  | "talisman_screen"
  | "alchemy_furnace"
  | "spirit_oil"
  | "spirit_pool"
  | "poison_mist"
  | "abyss"
  | "spike_array"
  | "chest_artifact"
  | "chest_treasure"
  | "shop_pedestal"
  | "dao_altar"
  | "spirit_forge"
  | "encounter_shrine"
  | "pillar"
  | "rolling_boulder"
  | "exit_formation"
  | "chaos_rift";

export interface RoomPropPlacement {
  propType: RoomPropType;
  tileX: number;
  tileY: number;
  widthTiles?: number;
  heightTiles?: number;
  orientation?: "horizontal" | "vertical";
  durability?: number;
  flipClearRadiusPx?: number;
  locked?: boolean;
}

export interface RoomTemplateConfig {
  schemaVersion: SchemaVersion;
  id: string;
  name: string;
  roomType: RoomType;
  tileSizePx: 24;
  widthTiles: number;
  heightTiles: number;
  doors: Array<{
    direction: Direction4;
    tileX: number;
    tileY: number;
    widthTiles?: number;
    canBeSecret?: boolean;
  }>;
  grid: string[];
  props: RoomPropPlacement[];
  waves: Array<{
    waveIndex: number;
    trigger: "on_enter" | "on_previous_clear" | "on_boss_hp_threshold";
    spawns: Array<{
      enemyId: string;
      tileX: number;
      tileY: number;
      delayMs?: number;
    }>;
  }>;
  difficultyTier?: number;
  tags?: string[];
}

export interface SynergyEffectsConfig {
  damageMultiplier?: number;
  fireRateMultiplier?: number;
  reloadTimeMultiplier?: number;
  projectilePierceBonus?: number;
  projectileBounceBonus?: number;
  bonusElementMark?: WuXingElement | null;
  bonusElementMarkDurationMs?: number;
  activeCooldownReductionRatio?: number;
  reactionDamageBonus?: number;
  shieldBreakBonus?: number;
  blankRadiusBonusPx?: number;
  blankDamage?: number;
  extraBlankOnFloorStart?: number;
  dodgeCooldownReductionRatio?: number;
  armorOnRoomClearChance?: number;
  curseDelta?: number;
}

export interface SynergyRuleConfig {
  id: string;
  name: string;
  description: string;
  requiredWeaponIds?: string[];
  requiredItemIds?: string[];
  requiredTags?: string[];
  minMatchingTags?: number;
  elements: ElementType[];
  effects: SynergyEffectsConfig;
}

export interface SynergyConfig {
  schemaVersion: SchemaVersionV12;
  id?: "synergies";
  synergies: SynergyRuleConfig[];
}

export interface MetaBlessingEffectConfig {
  startingCoinsBonus?: number;
  startingKeysBonus?: number;
  maxHalfHeartsBonus?: number;
  startingArmorBonus?: number;
  shopDiscountBonus?: number;
  daoEssenceGainMultiplier?: number;
}

export interface MetaUnlockEntryConfig {
  id: string;
  name: string;
  description: string;
  category: "weapon" | "item" | "character" | "blessing";
  cost: number;
  targetId: string;
  spriteId: string;
  defaultUnlocked: boolean;
  blessingEffect?: MetaBlessingEffectConfig;
}

export interface MetaUnlockConfig {
  schemaVersion: SchemaVersionV12;
  id?: "meta-unlocks";
  startingDaoEssence: number;
  bossDropEssence: number;
  flawlessBossBonusEssence?: number;
  roomClearEssence?: number;
  unlocks: MetaUnlockEntryConfig[];
}

export interface FloorTilePalette {
  floor: string;
  floorAlt: string;
  wall: string;
  wallTop: string;
  wallBorder: string;
  pit?: string;
  accent?: string;
}

export interface FloorTileSpriteIds {
  floor: string;
  wall: string;
  hazards?: string;
}

export interface FloorEnemyPoolEntry {
  enemyId: string;
  weight: number;
  maxPerRoom?: number;
}

export interface FloorThemeEntryConfig {
  floorIndex: number;
  id: string;
  isSecretFloor?: boolean;
  unlockHint?: string;
  name: string;
  subtitle: string;
  themeElements: WuXingElement[];
  bossEnemyId: string;
  flawlessRewardItemId: string;
  tilePalette: FloorTilePalette;
  tileSpriteIds: FloorTileSpriteIds;
  enemyPool: FloorEnemyPoolEntry[];
  combatRoomCount: number;
  enemyHpMultiplier: number;
  enemyDamageMultiplier: number;
  shopHighRarityBonus: number;
  bossDropEssence: number;
  minBlanksPerFloor: number;
  roomTemplateTags?: string[];
}

export interface FloorThemeConfig {
  schemaVersion: SchemaVersionV13;
  id?: "floors";
  floors: FloorThemeEntryConfig[];
}

export type CultivationRealmId =
  | "qi_refining"
  | "foundation"
  | "golden_core"
  | "nascent_soul"
  | "deity_transformation";

export type CultivationArtEffectType =
  | "extra_projectiles"
  | "roll_frost_clone"
  | "blank_thunder_strike"
  | "counter_multiplier_bonus"
  | "crit_ammo_refund"
  | "projectile_bounce_bonus"
  | "projectile_pierce_bonus"
  | "furnace_chain_radius"
  | "kill_armor_chance"
  | "fire_rate_bonus"
  | "move_speed_bonus"
  | "max_hp_bonus"
  | "reaction_damage_bonus"
  | "damage_multiplier_bonus"
  | "dodge_cooldown_reduction";

export interface CultivationExpRulesConfig {
  normalKillExp?: number;
  eliteKillExp?: number;
  bossKillExp?: number;
  roomClearExp?: number;
}

export interface CultivationRealmConfig {
  id: CultivationRealmId;
  name: string;
  level: number;
  expRequired: number;
  bannerSubtitle?: string;
}

export interface CultivationArtEffectConfig {
  type: CultivationArtEffectType;
  value: number;
  elementFilter?: ElementType;
  radiusPx?: number;
  durationMs?: number;
  cooldownMs?: number;
}

export interface CultivationArtEntryConfig {
  id: string;
  name: string;
  description: string;
  rarity: Rarity;
  element: ElementType;
  minRealmLevel: number;
  maxStacks: number;
  weight?: number;
  tagLabel: string;
  spriteId: string;
  effects: CultivationArtEffectConfig[];
}

export interface CultivationArtConfig {
  schemaVersion: SchemaVersionV13;
  id?: "cultivation-arts";
  choicesPerBreakthrough?: number;
  expRules?: CultivationExpRulesConfig;
  realms: CultivationRealmConfig[];
  arts: CultivationArtEntryConfig[];
}

export type GenerationLinkId =
  | "gen_wood_to_fire"
  | "gen_fire_to_earth"
  | "gen_earth_to_metal"
  | "gen_metal_to_water"
  | "gen_water_to_wood";

export interface GenerationLinkEffectsConfig {
  damageMultiplier?: number;
  fireRateMultiplier?: number;
  moveSpeedMultiplier?: number;
  reloadTimeMultiplier?: number;
  pierceBonus?: number;
  bounceBonus?: number;
  extraProjectiles?: number;
  counterMultiplierBonus?: number;
  reactionDamageBonus?: number;
  noAmmoConsume?: boolean;
  instantArmorGrant?: number;
  instantHealHalfHearts?: number;
  instantMagRefillRatio?: number;
  bonusElementMark?: WuXingElement | null;
}

export interface GenerationLinkConfig {
  id: GenerationLinkId;
  name: string;
  fromElement: WuXingElement;
  toElement: WuXingElement;
  durationMs: number;
  summary: string;
  description?: string;
  color?: string;
  effects: GenerationLinkEffectsConfig;
}

export interface SpiritOrbConfig {
  id: string;
  name: string;
  description: string;
  element: WuXingElement;
  costCoins: number;
  spriteId: string;
  markDurationMs?: number;
  bonusDamageMultiplier?: number;
}

export interface ForgeAffixEffectsConfig {
  damageMultiplierBonus?: number;
  fireRateBonus?: number;
  reloadSpeedBonus?: number;
  magazineSizeBonus?: number;
  magazineSizeMultiplierBonus?: number;
  extraProjectiles?: number;
  projectilePierceBonus?: number;
  projectileBounceBonus?: number;
  projectileSpeedMultiplierBonus?: number;
  spreadReductionRatio?: number;
  counterMultiplierBonus?: number;
  reactionDamageBonus?: number;
  shieldBreakBonus?: number;
  critAmmoRefundChance?: number;
  reserveAmmoMultiplierBonus?: number;
}

export interface ForgeAffixConfig {
  id: string;
  name: string;
  description: string;
  element: ElementType;
  rarity?: Rarity;
  costCoins: number;
  maxStacks: number;
  weight?: number;
  spriteId: string;
  effects: ForgeAffixEffectsConfig;
}

export interface ForgeAffixRootConfig {
  schemaVersion: SchemaVersionV14;
  id?: "forge-affixes";
  generationCooldownMs: number;
  generationLinks: GenerationLinkConfig[];
  spiritOrbs: SpiritOrbConfig[];
  affixes: ForgeAffixConfig[];
  expandAmmoCostCoins: number;
  expandAmmoMultiplier: number;
  rerollCostCoins: number;
  rerollCostStepCoins?: number;
  maxAffixesPerWeapon?: number;
}

export type TowerAnomalySeverity = "mild" | "moderate" | "extreme";

export interface TowerEndlessScalingConfig {
  hpGrowthPerCycle?: number;
  damageGrowthPerCycle?: number;
  doubleBossStartFloor?: number;
  doubleBossIntervalFloors?: number;
  twoAnomalyMinFloor?: number;
}

export interface TowerAnomalyModifiersConfig {
  enemyHpMultiplier?: number;
  enemyDamageMultiplier?: number;
  enemyBulletSpeedMultiplier?: number;
  enemyMoveSpeedMultiplier?: number;
  playerDamageMultiplier?: number;
  playerElementDamageBonus?: number;
  playerMoveSpeedMultiplier?: number;
  reactionDamageBonus?: number;
  mimicChanceBonus?: number;
  doubleBossChance?: number;
  blankCooldownBonus?: number;
  coinDropMultiplier?: number;
  expGainMultiplier?: number;
  shopPriceMultiplier?: number;
  hazardDamageMultiplier?: number;
  curseDelta?: number;
}

export interface TowerAnomalyEntryConfig {
  id: string;
  name: string;
  description: string;
  element: ElementType;
  severity: TowerAnomalySeverity;
  minFloor: number;
  weight: number;
  spriteId: string;
  modifiers: TowerAnomalyModifiersConfig;
}

export interface TowerAnomalyConfig {
  schemaVersion: SchemaVersionV14;
  id?: "tower-anomalies";
  endlessScaling?: TowerEndlessScalingConfig;
  dailyAnomalyCount?: number;
  anomalies: TowerAnomalyEntryConfig[];
}

export type EncounterRiskTag = "safe" | "medium" | "high" | "rescue" | "leave";

export type EncounterOutcomeTier =
  | "great_fortune"
  | "minor_fortune"
  | "neutral"
  | "misfortune"
  | "rescue";

export interface HubNpcBlessingEffectsConfig {
  startingArmorBonus?: number;
  startingBlanksBonus?: number;
  startingCoinsBonus?: number;
  startingKeysBonus?: number;
  maxHalfHeartsBonus?: number;
  starterWeaponDamageBonus?: number;
  fireRateBonus?: number;
  shopDiscountBonus?: number;
}

export interface HubNpcConfig {
  npcId: string;
  npcName: string;
  title: string;
  description?: string;
  spriteId: string;
  blessingId: string;
  blessingName: string;
  blessingDescription: string;
  blessingEffects: HubNpcBlessingEffectsConfig;
}

export interface EncounterChoiceCostConfig {
  coins?: number;
  keys?: number;
  blanks?: number;
  hpHalfHearts?: number;
  maxHpHalfHearts?: number;
  armor?: number;
  curseGain?: number;
}

export interface EncounterOutcomeEffectsConfig {
  healHalfHearts?: number;
  fullHeal?: boolean;
  maxHpDeltaHalfHearts?: number;
  armorDelta?: number;
  coinsDelta?: number;
  keysDelta?: number;
  blanksDelta?: number;
  curseDelta?: number;
  cleanseAllCurse?: boolean;
  expDelta?: number;
  daoEssenceDelta?: number;
  damageMultiplierBonus?: number;
  grantRandomItemRarity?: Rarity;
  grantRandomWeaponRarity?: Rarity;
  grantSpecificItemId?: string;
  grantSpecificWeaponId?: string;
  rescueNpcId?: string;
  takeDamageHalfHearts?: number;
  spawnAmbushCount?: number;
}

export interface EncounterOutcomeConfig {
  id?: string;
  weight: number;
  tier?: EncounterOutcomeTier;
  resultText: string;
  effects: EncounterOutcomeEffectsConfig;
}

export interface EncounterChoiceConfig {
  id: string;
  label: string;
  costText?: string;
  rewardText?: string;
  riskTag?: EncounterRiskTag;
  cost: EncounterChoiceCostConfig;
  outcomes: EncounterOutcomeConfig[];
}

export interface EncounterEntryConfig {
  id: string;
  title: string;
  description: string;
  npcName: string | null;
  npcRescueId: string | null;
  spriteId: string;
  minFloor: number;
  weight: number;
  oncePerRun?: boolean;
  onlyIfNpcNotRescued?: boolean;
  choices: EncounterChoiceConfig[];
}

export interface EncounterEventConfig {
  schemaVersion: SchemaVersionV15;
  id?: "encounters";
  hubNpcs: HubNpcConfig[];
  encounters: EncounterEntryConfig[];
}

export type AchievementCategory =
  | "combat"
  | "wuxing"
  | "exploration"
  | "progression"
  | "challenge"
  | "collection";

export interface AchievementEntryConfig {
  id: string;
  name: string;
  description: string;
  category: AchievementCategory;
  rewardDaoEssence: number;
  metricKey: string;
  targetValue: number;
  spriteId: string;
  hidden: boolean;
  sortOrder?: number;
}

export interface AchievementConfig {
  schemaVersion: SchemaVersionV15;
  id?: "achievements";
  achievements: AchievementEntryConfig[];
}

export type PetAbilityType =
  | "sword_assist_crit"
  | "vine_slow_heal"
  | "orbit_shield_slow"
  | "homing_ember_scout"
  | "magnet_quake_knockback";

export interface PetStageConfig {
  stage: 1 | 2 | 3;
  name: string;
  cooldownMs: number;
  damageMultiplier: number;
  effectMultiplier: number;
  auraRadiusPx: number;
  baseDamage?: number;
  projectileCount?: number;
  slowMultiplier?: number;
  healChance?: number;
  supplyDropChance?: number;
  blockCooldownMs?: number;
  knockbackPxPerSec?: number;
  detectMimicRadiusPx?: number;
  magnetRadiusPx?: number;
  scaleMultiplier?: number;
  ultimateSummary?: string;
}

export interface PetSynergyBonusConfig {
  cooldownMultiplier?: number;
  damageMultiplier?: number;
  effectMultiplier?: number;
}

export interface PetEntryConfig {
  id: string;
  name: string;
  description?: string;
  element: WuXingElement;
  defaultUnlocked: boolean;
  costDaoEssence: number;
  spriteId: string;
  abilityType: PetAbilityType;
  abilitySummary: string;
  synergySummary?: string;
  followSpeedPxPerSec?: number;
  orbitRadiusPx?: number;
  stages: [PetStageConfig, PetStageConfig, PetStageConfig];
}

export interface PetConfig {
  schemaVersion: SchemaVersionV16;
  id?: "pets";
  stageExpThresholds: [number, number];
  synergyBonus?: PetSynergyBonusConfig;
  pets: PetEntryConfig[];
}

export interface WeaponFusionRecipeConfig {
  id: string;
  name?: string;
  resultWeaponId: string;
  ingredientWeaponIds: [string, string];
  primaryElement: WuXingElement;
  secondaryElement: WuXingElement;
  costCoins: number;
  description: string;
  preserveAffixes: boolean;
  spriteId?: string;
  reactionId?: string;
}

export interface WeaponFusionConfig {
  schemaVersion: SchemaVersionV16;
  id?: "weapon-fusions";
  recipes: WeaponFusionRecipeConfig[];
}

/**
 * Read-only HUD snapshot exported by the simulation for UI layers (or debug overlay).
 */
export interface ReadonlyHudSnapshot {
  readonly tick: number;
  readonly spiritRoot: ElementType;
  readonly halfHearts: number;
  readonly maxHalfHearts: number;
  readonly armor: number;
  readonly blanks: number;
  readonly activeWeaponSlot: number;
  readonly weapons: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly element: ElementType;
    readonly infiniteAmmo: boolean;
    readonly magazineAmmo: number;
    readonly magazineSize: number;
    readonly reserveAmmo: number;
    readonly maxReserveAmmo: number;
  }>;
  readonly isReloading: boolean;
  readonly reloadProgress: number;
  readonly dodgeState: "IDLE" | "ROLL_INVULNERABLE" | "ROLL_RECOVERY";
  readonly aliveEnemies: number;
  readonly activeProjectiles: number;
  readonly nearFlippableTable: boolean;
  readonly playerDead: boolean;
  readonly lastReactionLabel: string | null;
}

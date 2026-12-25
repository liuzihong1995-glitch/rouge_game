export type SchemaVersion = "1.0.0";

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
  | "ui";

export type FallbackShape = "rect" | "circle" | "diamond" | "capsule" | "bar";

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

export interface CharacterConfig {
  schemaVersion: SchemaVersion;
  id: string;
  name: string;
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

export type WeaponArchetype =
  | "rapid"
  | "spread"
  | "precision"
  | "beam_elemental"
  | "gimmick";

export type WeaponFireMode = "semi" | "auto" | "burst" | "charge" | "beam";

export type WeaponReloadEffect =
  | "none"
  | "throw_gun"
  | "clear_bullets"
  | "crit_followup";

export interface WeaponConfig {
  schemaVersion: SchemaVersion;
  id: string;
  name: string;
  description?: string;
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

export interface ProjectileConfig {
  schemaVersion: SchemaVersion;
  id: string;
  faction: ProjectileFaction;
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

export interface ItemConfig {
  schemaVersion: SchemaVersion;
  id: string;
  name: string;
  description?: string;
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
      | "projectileSpeedMultiplier";
    op: "add" | "multiply" | "set";
    value: number;
  }>;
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
  | "flippable_table"
  | "explosive_barrel"
  | "chest_weapon"
  | "chest_item"
  | "shop_pedestal"
  | "shrine"
  | "pillar"
  | "rolling_log"
  | "exit_portal";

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

/**
 * Read-only HUD snapshot exported by the simulation for UI layers (or debug overlay).
 */
export interface ReadonlyHudSnapshot {
  readonly tick: number;
  readonly halfHearts: number;
  readonly maxHalfHearts: number;
  readonly armor: number;
  readonly blanks: number;
  readonly activeWeaponSlot: number;
  readonly weapons: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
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
}

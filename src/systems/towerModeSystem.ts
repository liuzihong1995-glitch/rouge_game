import { createSeededRng } from "../engine/rng.js";
import type {
  ElementType,
  FloorThemeEntryConfig,
  TowerAnomalyConfig,
  TowerAnomalyEntryConfig,
  WuXingElement,
} from "../engine/types/schemas.js";
import type { RunMode, TowerAnomalySnapshot } from "../ui/contract.js";
import type { RngFn } from "./weaponSystem.js";

const DEFAULT_ENDLESS_SCALING = {
  hpGrowthPerCycle: 0.45,
  damageGrowthPerCycle: 0.25,
  doubleBossStartFloor: 4,
  doubleBossIntervalFloors: 3,
  twoAnomalyMinFloor: 3,
} as const;

export interface AggregatedTowerAnomalyModifiers {
  readonly enemyHpMultiplier: number;
  readonly enemyDamageMultiplier: number;
  readonly enemyBulletSpeedMultiplier: number;
  readonly enemyMoveSpeedMultiplier: number;
  readonly playerDamageMultiplier: number;
  readonly playerElementDamageBonusGlobal: number;
  readonly playerElementDamageBonusByElement: Readonly<Record<WuXingElement, number>>;
  readonly playerMoveSpeedMultiplier: number;
  readonly reactionDamageBonus: number;
  readonly mimicChanceBonus: number;
  readonly doubleBossChance: number;
  /** Positive adds post-use cooldown seconds; negative grants extra floor-start blanks. */
  readonly blankCooldownBonusSec: number;
  readonly coinDropMultiplier: number;
  readonly expGainMultiplier: number;
  readonly shopPriceMultiplier: number;
  readonly hazardDamageMultiplier: number;
  readonly curseDelta: number;
}

export const NEUTRAL_TOWER_ANOMALY_MODIFIERS: AggregatedTowerAnomalyModifiers = {
  enemyHpMultiplier: 1,
  enemyDamageMultiplier: 1,
  enemyBulletSpeedMultiplier: 1,
  enemyMoveSpeedMultiplier: 1,
  playerDamageMultiplier: 1,
  playerElementDamageBonusGlobal: 0,
  playerElementDamageBonusByElement: {
    metal: 0,
    wood: 0,
    water: 0,
    fire: 0,
    earth: 0,
  },
  playerMoveSpeedMultiplier: 1,
  reactionDamageBonus: 0,
  mimicChanceBonus: 0,
  doubleBossChance: 0,
  blankCooldownBonusSec: 0,
  coinDropMultiplier: 1,
  expGainMultiplier: 1,
  shopPriceMultiplier: 1,
  hazardDamageMultiplier: 1,
  curseDelta: 0,
};

export interface EndlessFloorScaling {
  readonly floorNumber: number;
  readonly themeFloorIndex: number;
  readonly cycleIndex: number;
  readonly hpCycleMultiplier: number;
  readonly damageCycleMultiplier: number;
  readonly isFixedDoubleBossFloor: boolean;
}

/**
 * Formats a Date into local timezone `YYYY-MM-DD` (docs/v1.1-s2-contract.md §3.2).
 */
export function formatLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Computes the frozen deterministic Daily Trial seed using standard FNV-1a 32-bit
 * over `rouge_daily_${dateKey}` (docs/v1.1-s2-contract.md §3.2).
 */
export function computeDailySeed(dateKey: string): number {
  const input = `rouge_daily_${dateKey}`;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash === 0 ? 1 : hash;
}

export function toTowerAnomalySnapshot(entry: TowerAnomalyEntryConfig): TowerAnomalySnapshot {
  return {
    id: entry.id,
    name: entry.name,
    description: entry.description,
    element: entry.element,
    severity: entry.severity,
    spriteId: entry.spriteId,
  };
}

/**
 * Resolves Endless Tower theme index wrapping (1->2->3->1->2->3...),
 * per-cycle HP/damage growth, and fixed Double-Boss floor schedule (floor 4, 7, 10...).
 */
export function resolveEndlessFloorScaling(
  floorNumber: number,
  totalThemeFloors: number,
  config: TowerAnomalyConfig,
): EndlessFloorScaling {
  const safeFloor = Math.max(1, Math.floor(floorNumber));
  const themeCount = Math.max(1, Math.floor(totalThemeFloors));
  const scaling = config.endlessScaling ?? {};
  const hpGrowth = Math.max(0, scaling.hpGrowthPerCycle ?? DEFAULT_ENDLESS_SCALING.hpGrowthPerCycle);
  const dmgGrowth = Math.max(
    0,
    scaling.damageGrowthPerCycle ?? DEFAULT_ENDLESS_SCALING.damageGrowthPerCycle,
  );
  const doubleBossStart = Math.max(
    2,
    Math.floor(scaling.doubleBossStartFloor ?? DEFAULT_ENDLESS_SCALING.doubleBossStartFloor),
  );
  const doubleBossInterval = Math.max(
    1,
    Math.floor(scaling.doubleBossIntervalFloors ?? DEFAULT_ENDLESS_SCALING.doubleBossIntervalFloors),
  );

  const themeFloorIndex = ((safeFloor - 1) % themeCount) + 1;
  const cycleIndex = Math.floor((safeFloor - 1) / themeCount);
  const isFixedDoubleBossFloor =
    safeFloor >= doubleBossStart && (safeFloor - doubleBossStart) % doubleBossInterval === 0;

  return {
    floorNumber: safeFloor,
    themeFloorIndex,
    cycleIndex,
    hpCycleMultiplier: 1 + cycleIndex * hpGrowth,
    damageCycleMultiplier: 1 + cycleIndex * dmgGrowth,
    isFixedDoubleBossFloor,
  };
}

/**
 * Deterministically samples `count` unique anomalies weighted by `weight`.
 */
export function sampleUniqueTowerAnomalies(
  config: TowerAnomalyConfig,
  params: {
    seed: number | string;
    count: number;
    maxMinFloor?: number;
  },
): TowerAnomalyEntryConfig[] {
  const rng = createSeededRng(params.seed);
  const maxFloor = params.maxMinFloor ?? Number.POSITIVE_INFINITY;
  const eligible = config.anomalies.filter((a) => a.minFloor <= maxFloor);
  const pool = eligible.length > 0 ? [...eligible] : [...config.anomalies];
  const targetCount = Math.min(Math.max(0, Math.floor(params.count)), pool.length);
  const picked: TowerAnomalyEntryConfig[] = [];

  for (let n = 0; n < targetCount && pool.length > 0; n++) {
    let totalWeight = 0;
    for (const a of pool) {
      totalWeight += Math.max(0.05, a.weight);
    }
    let roll = rng.next() * totalWeight;
    let chosenIdx = pool.length - 1;
    for (let i = 0; i < pool.length; i++) {
      roll -= Math.max(0.05, pool[i]!.weight);
      if (roll <= 0) {
        chosenIdx = i;
        break;
      }
    }
    const [chosen] = pool.splice(chosenIdx, 1);
    if (chosen) {
      picked.push(chosen);
    }
  }

  return picked;
}

/**
 * Resolves the active Tower Anomalies for a given mode, seed, and floor.
 * - `standard`: always `[]`
 * - `endless`: 1 anomaly on floors < `twoAnomalyMinFloor` (default 3), 2 anomalies from floor 3+
 * - `daily`: deterministic `dailyAnomalyCount` (default 2) derived purely from `dailySeed`
 */
export function resolveAnomaliesForFloor(params: {
  runMode: RunMode;
  floorNumber: number;
  runSeed: number;
  dailySeed: number;
  config: TowerAnomalyConfig;
}): TowerAnomalyEntryConfig[] {
  if (params.runMode === "standard") {
    return [];
  }
  if (params.runMode === "daily") {
    const count = Math.max(1, Math.min(3, params.config.dailyAnomalyCount ?? 2));
    return sampleUniqueTowerAnomalies(params.config, {
      seed: ((params.dailySeed ^ 0x517cc1b7) >>> 0) || 1,
      count,
      maxMinFloor: 3,
    });
  }

  // endless
  const twoMinFloor = Math.max(
    1,
    Math.floor(params.config.endlessScaling?.twoAnomalyMinFloor ?? DEFAULT_ENDLESS_SCALING.twoAnomalyMinFloor),
  );
  const count = params.floorNumber >= twoMinFloor ? 2 : 1;
  const floorSeed = ((params.runSeed ^ Math.imul(params.floorNumber, 0x85ebca6b)) >>> 0) || params.floorNumber;
  return sampleUniqueTowerAnomalies(params.config, {
    seed: floorSeed,
    count,
    maxMinFloor: params.floorNumber,
  });
}

/**
 * Aggregates all 16 modifier fields across active Tower Anomalies per docs/v1.1-s2-contract.md §3.3:
 * - Multipliers multiply and clamp `>= 0.25`
 * - Additive bonuses & curseDelta sum; probability bonuses clamp to `[0, 1]`
 * - `playerElementDamageBonus` scopes to `anomaly.element` (or global when `element === 'none'`)
 */
export function aggregateTowerAnomalyModifiers(
  anomalies: readonly TowerAnomalyEntryConfig[],
): AggregatedTowerAnomalyModifiers {
  if (anomalies.length === 0) {
    return NEUTRAL_TOWER_ANOMALY_MODIFIERS;
  }

  let enemyHpMultiplier = 1;
  let enemyDamageMultiplier = 1;
  let enemyBulletSpeedMultiplier = 1;
  let enemyMoveSpeedMultiplier = 1;
  let playerDamageMultiplier = 1;
  let playerElementDamageBonusGlobal = 0;
  const byElement: Record<WuXingElement, number> = {
    metal: 0,
    wood: 0,
    water: 0,
    fire: 0,
    earth: 0,
  };
  let playerMoveSpeedMultiplier = 1;
  let reactionDamageBonus = 0;
  let mimicChanceBonus = 0;
  let doubleBossChance = 0;
  let blankCooldownBonusSec = 0;
  let coinDropMultiplier = 1;
  let expGainMultiplier = 1;
  let shopPriceMultiplier = 1;
  let hazardDamageMultiplier = 1;
  let curseDelta = 0;

  for (const anom of anomalies) {
    const m = anom.modifiers;
    if (m.enemyHpMultiplier !== undefined) enemyHpMultiplier *= m.enemyHpMultiplier;
    if (m.enemyDamageMultiplier !== undefined) enemyDamageMultiplier *= m.enemyDamageMultiplier;
    if (m.enemyBulletSpeedMultiplier !== undefined) {
      enemyBulletSpeedMultiplier *= m.enemyBulletSpeedMultiplier;
    }
    if (m.enemyMoveSpeedMultiplier !== undefined) {
      enemyMoveSpeedMultiplier *= m.enemyMoveSpeedMultiplier;
    }
    if (m.playerDamageMultiplier !== undefined) playerDamageMultiplier *= m.playerDamageMultiplier;
    if (m.playerElementDamageBonus !== undefined) {
      if (anom.element === "none") {
        playerElementDamageBonusGlobal += m.playerElementDamageBonus;
      } else {
        byElement[anom.element] += m.playerElementDamageBonus;
      }
    }
    if (m.playerMoveSpeedMultiplier !== undefined) {
      playerMoveSpeedMultiplier *= m.playerMoveSpeedMultiplier;
    }
    if (m.reactionDamageBonus !== undefined) reactionDamageBonus += m.reactionDamageBonus;
    if (m.mimicChanceBonus !== undefined) mimicChanceBonus += m.mimicChanceBonus;
    if (m.doubleBossChance !== undefined) doubleBossChance += m.doubleBossChance;
    if (m.blankCooldownBonus !== undefined) blankCooldownBonusSec += m.blankCooldownBonus;
    if (m.coinDropMultiplier !== undefined) coinDropMultiplier *= m.coinDropMultiplier;
    if (m.expGainMultiplier !== undefined) expGainMultiplier *= m.expGainMultiplier;
    if (m.shopPriceMultiplier !== undefined) shopPriceMultiplier *= m.shopPriceMultiplier;
    if (m.hazardDamageMultiplier !== undefined) hazardDamageMultiplier *= m.hazardDamageMultiplier;
    if (m.curseDelta !== undefined) curseDelta += m.curseDelta;
  }

  return {
    enemyHpMultiplier: Math.max(0.25, enemyHpMultiplier),
    enemyDamageMultiplier: Math.max(0.25, enemyDamageMultiplier),
    enemyBulletSpeedMultiplier: Math.max(0.25, enemyBulletSpeedMultiplier),
    enemyMoveSpeedMultiplier: Math.max(0.25, enemyMoveSpeedMultiplier),
    playerDamageMultiplier: Math.max(0.25, playerDamageMultiplier),
    playerElementDamageBonusGlobal,
    playerElementDamageBonusByElement: byElement,
    playerMoveSpeedMultiplier: Math.max(0.25, playerMoveSpeedMultiplier),
    reactionDamageBonus,
    mimicChanceBonus: Math.min(1, Math.max(0, mimicChanceBonus)),
    doubleBossChance: Math.min(1, Math.max(0, doubleBossChance)),
    blankCooldownBonusSec,
    coinDropMultiplier: Math.max(0.25, coinDropMultiplier),
    expGainMultiplier: Math.max(0.25, expGainMultiplier),
    shopPriceMultiplier: Math.max(0.25, shopPriceMultiplier),
    hazardDamageMultiplier: Math.max(0.25, hazardDamageMultiplier),
    curseDelta,
  };
}

/**
 * Resolves player element damage bonus from active anomalies considering BOTH primary element
 * and optional Spirit-Forge infused secondary element (docs/v1.1-s2-contract.md §3.3).
 */
export function resolveAnomalyPlayerElementDamageBonus(
  mods: AggregatedTowerAnomalyModifiers,
  primaryElement: ElementType,
  infusedElement?: WuXingElement | null,
): number {
  let bonus = mods.playerElementDamageBonusGlobal;
  if (primaryElement !== "none") {
    bonus += mods.playerElementDamageBonusByElement[primaryElement];
  }
  if (infusedElement && infusedElement !== primaryElement) {
    bonus += mods.playerElementDamageBonusByElement[infusedElement];
  }
  return bonus;
}

/**
 * Determines whether the current Boss encounter should spawn Double Bosses (双 Boss 同堂).
 */
export function shouldSpawnDoubleBoss(params: {
  runMode: RunMode;
  floorNumber: number;
  totalThemeFloors: number;
  config: TowerAnomalyConfig;
  anomalyModifiers: AggregatedTowerAnomalyModifiers;
  rng: RngFn;
}): boolean {
  if (params.runMode === "standard") {
    return false;
  }
  if (params.runMode === "endless") {
    const scaling = resolveEndlessFloorScaling(
      params.floorNumber,
      params.totalThemeFloors,
      params.config,
    );
    if (scaling.isFixedDoubleBossFloor) {
      return true;
    }
  }
  if (params.anomalyModifiers.doubleBossChance > 0) {
    return params.rng() < params.anomalyModifiers.doubleBossChance;
  }
  return false;
}

/**
 * Selects a distinct secondary co-Boss ID from other floor themes (falls back to primary if only 1 exists).
 */
export function pickSecondaryCoBossId(
  primaryBossId: string,
  floors: readonly FloorThemeEntryConfig[],
  rng: RngFn,
): string {
  const standardFloors = floors.filter((f) => !f.isSecretFloor);
  const candidateFloors = standardFloors.length > 0 ? standardFloors : floors;
  const others: string[] = [];
  for (const f of candidateFloors) {
    if (f.bossEnemyId !== primaryBossId && !others.includes(f.bossEnemyId)) {
      others.push(f.bossEnemyId);
    }
  }
  if (others.length === 0) {
    return primaryBossId;
  }
  const idx = Math.min(others.length - 1, Math.floor(rng() * others.length));
  return others[idx]!;
}

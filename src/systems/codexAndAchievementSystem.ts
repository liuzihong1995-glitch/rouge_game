import type { GameDataBundle } from "../engine/dataLoader.js";
import type {
  AchievementConfig,
  AchievementEntryConfig,
} from "../engine/types/schemas.js";
import {
  V12_S2_FALLBACK_ACHIEVEMENTS,
  V12_S2_FALLBACK_BOSS,
} from "../engine/v12FallbackData.js";
import {
  V13_FALLBACK_ACHIEVEMENTS,
  V13_FALLBACK_GOD_WEAPONS,
} from "../engine/v13FallbackData.js";
import type {
  AchievementSnapshot,
  CodexCategory,
  CodexEntrySnapshot,
} from "../ui/contract.js";

/**
 * Frozen backward-compatible Codex persistence shape under `rouge_game_meta_v1.codex`.
 */
export interface MetaCodexSaveV1 {
  weapon?: Record<string, number>;
  enemy?: Record<string, number>;
  boss?: Record<string, number>;
  synergy?: Record<string, number>;
  art?: Record<string, number>;
  anomaly?: Record<string, number>;
  pet?: Record<string, number>;
}

const CODEX_CATEGORIES: readonly CodexCategory[] = [
  "weapon",
  "enemy",
  "boss",
  "synergy",
  "art",
  "anomaly",
  "pet",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function createEmptyCodexSave(): MetaCodexSaveV1 {
  return {
    weapon: {},
    enemy: {},
    boss: {},
    synergy: {},
    art: {},
    anomaly: {},
    pet: {},
  };
}

export function normalizeCodexSave(raw: unknown): MetaCodexSaveV1 {
  const result = createEmptyCodexSave();
  if (!isRecord(raw)) {
    return result;
  }
  for (const cat of CODEX_CATEGORIES) {
    const bucket = raw[cat];
    if (!isRecord(bucket)) continue;
    const clean: Record<string, number> = {};
    for (const [key, val] of Object.entries(bucket)) {
      if (typeof val === "number" && Number.isFinite(val) && val > 0) {
        clean[key] = Math.floor(val);
      }
    }
    result[cat] = clean;
  }
  return result;
}

export function cloneCodexSave(codex: MetaCodexSaveV1): MetaCodexSaveV1 {
  return {
    weapon: { ...(codex.weapon ?? {}) },
    enemy: { ...(codex.enemy ?? {}) },
    boss: { ...(codex.boss ?? {}) },
    synergy: { ...(codex.synergy ?? {}) },
    art: { ...(codex.art ?? {}) },
    anomaly: { ...(codex.anomaly ?? {}) },
    pet: { ...(codex.pet ?? {}) },
  };
}

export function recordCodexDiscoveryInPlace(
  codex: MetaCodexSaveV1,
  category: CodexCategory,
  entityId: string,
  increment = 1,
): { newlyDiscovered: boolean; count: number } {
  if (!entityId || increment <= 0) {
    return { newlyDiscovered: false, count: 0 };
  }
  let bucket = codex[category];
  if (!bucket) {
    bucket = {};
    codex[category] = bucket;
  }
  const prev = bucket[entityId] ?? 0;
  const next = prev + Math.max(1, Math.floor(increment));
  bucket[entityId] = next;
  return {
    newlyDiscovered: prev === 0,
    count: next,
  };
}

export interface ComputedCodexMetrics {
  readonly weaponsDiscovered: number;
  readonly enemiesDiscovered: number;
  readonly totalDiscovered: number;
}

export function computeCodexMetrics(codex: MetaCodexSaveV1): ComputedCodexMetrics {
  const countPositive = (rec?: Record<string, number>): number => {
    if (!rec) return 0;
    let total = 0;
    for (const val of Object.values(rec)) {
      if (val > 0) total += 1;
    }
    return total;
  };

  const weapons = countPositive(codex.weapon);
  const enemies = countPositive(codex.enemy);
  const bosses = countPositive(codex.boss);
  const synergies = countPositive(codex.synergy);
  const arts = countPositive(codex.art);
  const anomalies = countPositive(codex.anomaly);
  const pets = countPositive(codex.pet);

  return {
    weaponsDiscovered: weapons,
    enemiesDiscovered: enemies + bosses,
    totalDiscovered: weapons + enemies + bosses + synergies + arts + anomalies + pets,
  };
}

export function buildCodexEntriesSnapshot(
  bundle: GameDataBundle,
  codex: MetaCodexSaveV1,
): CodexEntrySnapshot[] {
  const entries: CodexEntrySnapshot[] = [];

  const seenWeaponIds = new Set<string>();
  for (const wpn of bundle.weapons.values()) {
    seenWeaponIds.add(wpn.id);
    const count = codex.weapon?.[wpn.id] ?? 0;
    entries.push({
      id: wpn.id,
      category: "weapon",
      name: wpn.name,
      element: wpn.element,
      spriteId: wpn.spriteId,
      discovered: count > 0,
      summary: wpn.description ?? `${wpn.artifactForm} · 弹匣 ${wpn.magazineSize}`,
      count,
    });
  }
  for (const godWpn of V13_FALLBACK_GOD_WEAPONS) {
    if (seenWeaponIds.has(godWpn.id)) continue;
    const count = codex.weapon?.[godWpn.id] ?? 0;
    if (count > 0) {
      entries.push({
        id: godWpn.id,
        category: "weapon",
        name: godWpn.name,
        element: godWpn.element,
        spriteId: godWpn.spriteId,
        discovered: true,
        summary: godWpn.description ?? `${godWpn.artifactForm} · 仙品双元素神兵`,
        count,
      });
    }
  }

  for (const enemy of bundle.enemies.values()) {
    if (enemy.isBoss) continue;
    const count = codex.enemy?.[enemy.id] ?? 0;
    entries.push({
      id: enemy.id,
      category: "enemy",
      name: enemy.name,
      element: enemy.element,
      spriteId: enemy.spriteId,
      discovered: count > 0,
      summary: enemy.description ?? `妖傀 · 生命 ${enemy.stats.maxHp}`,
      count,
    });
  }

  let sawChaosBoss = false;
  for (const enemy of bundle.enemies.values()) {
    if (!enemy.isBoss) continue;
    if (enemy.id === V12_S2_FALLBACK_BOSS.id) {
      sawChaosBoss = true;
    }
    const count = codex.boss?.[enemy.id] ?? 0;
    entries.push({
      id: enemy.id,
      category: "boss",
      name: enemy.name,
      element: enemy.element,
      spriteId: enemy.spriteId,
      discovered: count > 0,
      summary: enemy.description ?? `镇殿妖尊 · 生命 ${enemy.stats.maxHp}`,
      count,
    });
  }
  if (!sawChaosBoss && (codex.boss?.[V12_S2_FALLBACK_BOSS.id] ?? 0) > 0) {
    const count = codex.boss?.[V12_S2_FALLBACK_BOSS.id] ?? 0;
    entries.push({
      id: V12_S2_FALLBACK_BOSS.id,
      category: "boss",
      name: V12_S2_FALLBACK_BOSS.name,
      element: V12_S2_FALLBACK_BOSS.element,
      spriteId: V12_S2_FALLBACK_BOSS.spriteId,
      discovered: true,
      summary: V12_S2_FALLBACK_BOSS.description ?? `镇殿妖尊 · 生命 ${V12_S2_FALLBACK_BOSS.stats.maxHp}`,
      count,
    });
  }

  for (const syn of bundle.synergies.synergies) {
    const count = codex.synergy?.[syn.id] ?? 0;
    entries.push({
      id: syn.id,
      category: "synergy",
      name: syn.name,
      element: syn.elements[0] ?? "none",
      spriteId: "spr_item_xuanbing_tassel",
      discovered: count > 0,
      summary: syn.description,
      count,
    });
  }

  for (const art of bundle.cultivationArts.arts) {
    const count = codex.art?.[art.id] ?? 0;
    entries.push({
      id: art.id,
      category: "art",
      name: art.name,
      element: art.element,
      spriteId: art.spriteId,
      discovered: count > 0,
      summary: art.description,
      count,
    });
  }

  for (const anom of bundle.towerAnomalies.anomalies) {
    const count = codex.anomaly?.[anom.id] ?? 0;
    entries.push({
      id: anom.id,
      category: "anomaly",
      name: anom.name,
      element: anom.element,
      spriteId: anom.spriteId,
      discovered: count > 0,
      summary: anom.description,
      count,
    });
  }

  for (const pet of bundle.pets.pets) {
    const count = codex.pet?.[pet.id] ?? 0;
    entries.push({
      id: pet.id,
      category: "pet",
      name: pet.name,
      element: pet.element,
      spriteId: pet.spriteId,
      discovered: count > 0,
      summary: pet.description ?? pet.abilitySummary,
      count,
    });
  }

  return entries;
}

/**
 * Ensures the 2 frozen Sprint 2 ultimate hidden achievements (`true_endings_cleared` / `chaos_boss_flawless`)
 * are resolvable on demand even before real `data/achievements.json` includes them, without mutating
 * the loaded `GameDataBundle.achievements` object. Once real data contains them, real entries are used untouched.
 */
export function resolveEffectiveAchievementsConfig(
  config: AchievementConfig,
): AchievementConfig {
  const existingMetrics = new Set(config.achievements.map((a) => a.metricKey));
  const existingIds = new Set(config.achievements.map((a) => a.id));
  const onDemandFallbacks = [
    ...V12_S2_FALLBACK_ACHIEVEMENTS,
    ...V13_FALLBACK_ACHIEVEMENTS,
  ];
  const missing = onDemandFallbacks.filter(
    (fallbackAch) =>
      !existingIds.has(fallbackAch.id) && !existingMetrics.has(fallbackAch.metricKey),
  );
  if (missing.length === 0) {
    return config;
  }
  return {
    ...config,
    achievements: [...config.achievements, ...missing],
  };
}

export function buildAchievementSnapshots(
  config: AchievementConfig,
  progressMap: Readonly<Record<string, number>>,
  claimedIds: readonly string[],
): AchievementSnapshot[] {
  const claimedSet = new Set(claimedIds);
  const sorted = [...config.achievements].sort(
    (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999),
  );

  return sorted.map((ach) => {
    const rawProgress = Math.max(0, Math.floor(progressMap[ach.metricKey] ?? 0));
    const unlocked = rawProgress >= ach.targetValue;
    const claimed = claimedSet.has(ach.id);
    const hideDetails = ach.hidden && !unlocked;
    return {
      id: ach.id,
      name: hideDetails ? "???" : ach.name,
      description: hideDetails ? "隐藏修仙成就 · 达成后揭晓" : ach.description,
      category: ach.category,
      rewardDaoEssence: ach.rewardDaoEssence,
      progress: Math.min(rawProgress, ach.targetValue),
      target: ach.targetValue,
      unlocked,
      claimed,
      spriteId: ach.spriteId,
    };
  });
}

export function countUnclaimedAchievements(
  snapshots: ReadonlyArray<AchievementSnapshot>,
): number {
  let count = 0;
  for (const a of snapshots) {
    if (a.unlocked && !a.claimed) {
      count += 1;
    }
  }
  return count;
}

export function findNewlyUnlockedAchievements(
  config: AchievementConfig,
  metricKey: string,
  prevValue: number,
  nextValue: number,
): AchievementEntryConfig[] {
  if (nextValue <= prevValue) {
    return [];
  }
  const newly: AchievementEntryConfig[] = [];
  for (const ach of config.achievements) {
    if (
      ach.metricKey === metricKey &&
      prevValue < ach.targetValue &&
      nextValue >= ach.targetValue
    ) {
      newly.push(ach);
    }
  }
  return newly;
}

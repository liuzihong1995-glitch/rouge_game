import { META_STORAGE_KEY, type StorageLike } from "./audio.js";
import type { GameDataBundle } from "./dataLoader.js";
import type {
  AchievementConfig,
  AchievementEntryConfig,
  CharacterConfig,
  EncounterEventConfig,
  HubNpcConfig,
  MetaUnlockConfig,
  MetaUnlockEntryConfig,
  PetConfig,
  PetEntryConfig,
} from "./types/schemas.js";
import {
  V12_FALLBACK_ACHIEVEMENTS,
  V12_FALLBACK_ENCOUNTERS,
} from "./v12FallbackData.js";
import { V13_FALLBACK_PETS } from "./v13FallbackData.js";
import {
  buildAchievementSnapshots,
  buildCodexEntriesSnapshot,
  cloneCodexSave,
  computeCodexMetrics,
  countUnclaimedAchievements,
  createEmptyCodexSave,
  findNewlyUnlockedAchievements,
  normalizeCodexSave,
  recordCodexDiscoveryInPlace,
  resolveEffectiveAchievementsConfig,
  type MetaCodexSaveV1,
} from "../systems/codexAndAchievementSystem.js";
import type {
  AchievementSnapshot,
  CodexCategory,
  DailyRecordSnapshot,
  HubCharacterOption,
  HubNpcBlessingSnapshot,
  HubPetOption,
  HubStateSnapshot,
  MetaUnlockCategory,
  MetaUnlockOption,
  RunMode,
  TowerAnomalySnapshot,
} from "../ui/contract.js";

export type { MetaCodexSaveV1 };

/**
 * Frozen `localStorage` schema for `rouge_game_meta_v1` (docs/p3-contract.md §5.1 + docs/v1.1-s2-contract.md §3.4 + docs/v1.2-s1-contract.md §5).
 */
export interface MetaSaveDataV1 {
  version: 1;
  daoEssence: number;
  unlockedIds: string[];
  selectedCharacterId: string;
  totalRuns: number;
  bestFloor: number;
  audioMuted: boolean;
  autoAimEnabled: boolean;
  endlessBestFloor?: number;
  dailyRecords?: DailyRecordSnapshot[];
  // v1.2.0 Sprint 1 backward-compatible optional persistence extensions
  rescuedNpcIds?: string[];
  selectedNpcBlessingId?: string | null;
  codex?: MetaCodexSaveV1;
  achievementProgress?: Record<string, number>;
  claimedAchievementIds?: string[];
  // v1.2.0 Sprint 2 backward-compatible optional persistence extension (True Ending clear count)
  trueEndingClearedCount?: number;
  // v1.3.0 backward-compatible optional persistence extensions (WuXing Spirit Pets)
  unlockedPetIds?: string[];
  selectedPetId?: string | null;
}

export interface PetUnlockResult {
  readonly ok: boolean;
  readonly reason?: "not_found" | "already_unlocked" | "insufficient_essence";
  readonly pet?: PetEntryConfig;
  readonly remainingEssence: number;
  readonly unlockedAchievements: AchievementEntryConfig[];
}

export interface AchievementClaimResult {
  readonly ok: boolean;
  readonly reason?: "not_found" | "not_unlocked" | "already_claimed";
  readonly rewardDaoEssence: number;
  readonly remainingEssence: number;
  readonly achievement?: AchievementEntryConfig;
}

export interface HubSnapshotBuildOptions {
  readonly selectedRunMode?: RunMode;
  readonly dailyDateKey?: string;
  readonly dailySeed?: number;
  readonly dailyAnomalies?: ReadonlyArray<TowerAnomalySnapshot>;
}

export interface AggregatedMetaBlessing {
  startingCoinsBonus: number;
  startingKeysBonus: number;
  maxHalfHeartsBonus: number;
  startingArmorBonus: number;
  shopDiscountBonus: number;
  daoEssenceGainMultiplier: number;
}

export interface MetaPurchaseResult {
  readonly ok: boolean;
  readonly reason?: "not_found" | "already_unlocked" | "insufficient_essence";
  readonly unlock?: MetaUnlockEntryConfig;
  readonly remainingEssence: number;
}

export interface RunSettlementInput {
  readonly floor: number;
  readonly roomsCleared: number;
  readonly bossDefeated: boolean;
  readonly flawlessBoss: boolean;
  readonly curseLevel?: number;
  readonly bossDropEssenceOverride?: number;
}

const PREFERRED_CHARACTER_ORDER: readonly string[] = [
  "char_metal_sword",
  "char_fire_talisman",
  "char_wood_water_wanderer",
  "char_earth_golemancer",
];

function getDefaultStorage(): StorageLike | null {
  try {
    if (
      typeof globalThis !== "undefined" &&
      "localStorage" in globalThis &&
      globalThis.localStorage
    ) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Manages Sect Hub meta-progression, permanent Dao Essence rewards, unlock purchases,
 * character selection, and fault-tolerant persistence under frozen key `rouge_game_meta_v1`.
 */
export class MetaProgressionManager {
  public readonly config: MetaUnlockConfig;
  private encountersConfig: EncounterEventConfig;
  private achievementsConfig: AchievementConfig;
  private petsConfig: PetConfig;
  private readonly storage: StorageLike | null;
  private state: MetaSaveDataV1;

  constructor(options: {
    config: MetaUnlockConfig;
    encountersConfig?: EncounterEventConfig;
    achievementsConfig?: AchievementConfig;
    petsConfig?: PetConfig;
    storage?: StorageLike | null;
  }) {
    this.config = options.config;
    this.encountersConfig = options.encountersConfig ?? V12_FALLBACK_ENCOUNTERS;
    this.achievementsConfig = options.achievementsConfig ?? V12_FALLBACK_ACHIEVEMENTS;
    this.petsConfig = options.petsConfig ?? V13_FALLBACK_PETS;
    this.storage = options.storage === undefined ? getDefaultStorage() : options.storage;
    this.state = this.loadFromStorage();
  }

  public setV12Configs(
    encountersConfig: EncounterEventConfig,
    achievementsConfig: AchievementConfig,
  ): void {
    this.encountersConfig = encountersConfig;
    this.achievementsConfig = achievementsConfig;
  }

  public setV13Configs(petsConfig: PetConfig): void {
    this.petsConfig = petsConfig;
    const defaultUnlocked = this.getDefaultUnlockedPetIds(petsConfig);
    const unlockedSet = new Set<string>([...defaultUnlocked, ...(this.state.unlockedPetIds ?? [])]);
    this.state.unlockedPetIds = [...unlockedSet];
  }

  public getSaveData(): Readonly<MetaSaveDataV1> {
    return {
      ...this.state,
      unlockedIds: [...this.state.unlockedIds],
      endlessBestFloor: this.state.endlessBestFloor ?? 0,
      dailyRecords: [...(this.state.dailyRecords ?? [])],
      rescuedNpcIds: [...(this.state.rescuedNpcIds ?? [])],
      selectedNpcBlessingId: this.state.selectedNpcBlessingId ?? null,
      codex: cloneCodexSave(this.state.codex ?? createEmptyCodexSave()),
      achievementProgress: { ...(this.state.achievementProgress ?? {}) },
      claimedAchievementIds: [...(this.state.claimedAchievementIds ?? [])],
      trueEndingClearedCount: this.state.trueEndingClearedCount ?? 0,
      unlockedPetIds: [...(this.state.unlockedPetIds ?? this.getDefaultUnlockedPetIds())],
      selectedPetId:
        this.state.selectedPetId === undefined
          ? this.getDefaultSelectedPetId()
          : this.state.selectedPetId,
    };
  }

  public get daoEssence(): number {
    return this.state.daoEssence;
  }

  public get selectedCharacterId(): string {
    return this.state.selectedCharacterId;
  }

  public get totalRuns(): number {
    return this.state.totalRuns;
  }

  public get bestFloor(): number {
    return this.state.bestFloor;
  }

  public get endlessBestFloor(): number {
    return this.state.endlessBestFloor ?? 0;
  }

  public get dailyRecords(): ReadonlyArray<DailyRecordSnapshot> {
    return [...(this.state.dailyRecords ?? [])];
  }

  public get audioMuted(): boolean {
    return this.state.audioMuted;
  }

  public get autoAimEnabled(): boolean {
    return this.state.autoAimEnabled;
  }

  public get rescuedNpcIds(): ReadonlyArray<string> {
    return [...(this.state.rescuedNpcIds ?? [])];
  }

  public get selectedNpcBlessingId(): string | null {
    return this.state.selectedNpcBlessingId ?? null;
  }

  public get codex(): MetaCodexSaveV1 {
    return cloneCodexSave(this.state.codex ?? createEmptyCodexSave());
  }

  public get achievementProgress(): Readonly<Record<string, number>> {
    return { ...(this.state.achievementProgress ?? {}) };
  }

  public get claimedAchievementIds(): ReadonlyArray<string> {
    return [...(this.state.claimedAchievementIds ?? [])];
  }

  public get trueEndingClearedCount(): number {
    return this.state.trueEndingClearedCount ?? 0;
  }

  public get unlockedPetIds(): ReadonlyArray<string> {
    return [...(this.state.unlockedPetIds ?? this.getDefaultUnlockedPetIds())];
  }

  public get selectedPetId(): string | null {
    return this.state.selectedPetId === undefined
      ? this.getDefaultSelectedPetId()
      : this.state.selectedPetId;
  }

  public isPetUnlocked(petId: string, petsConfig: PetConfig = this.petsConfig): boolean {
    const pet = petsConfig.pets.find((p) => p.id === petId);
    if (pet?.defaultUnlocked) {
      return true;
    }
    return (this.state.unlockedPetIds ?? this.getDefaultUnlockedPetIds()).includes(petId);
  }

  public unlockPet(
    petId: string,
    petsConfig: PetConfig = this.petsConfig,
    achievementsConfig: AchievementConfig = this.achievementsConfig,
  ): PetUnlockResult {
    const pet = petsConfig.pets.find((p) => p.id === petId);
    if (!pet) {
      return {
        ok: false,
        reason: "not_found",
        remainingEssence: this.state.daoEssence,
        unlockedAchievements: [],
      };
    }

    if (this.isPetUnlocked(pet.id, petsConfig)) {
      return {
        ok: false,
        reason: "already_unlocked",
        pet,
        remainingEssence: this.state.daoEssence,
        unlockedAchievements: [],
      };
    }

    if (this.state.daoEssence < pet.costDaoEssence) {
      return {
        ok: false,
        reason: "insufficient_essence",
        pet,
        remainingEssence: this.state.daoEssence,
        unlockedAchievements: [],
      };
    }

    this.state.daoEssence -= pet.costDaoEssence;
    const unlockedSet = new Set<string>([
      ...this.getDefaultUnlockedPetIds(petsConfig),
      ...(this.state.unlockedPetIds ?? []),
      pet.id,
    ]);
    this.state.unlockedPetIds = [...unlockedSet];
    const codexRes = this.recordCodexDiscovery("pet", pet.id, 1, achievementsConfig);
    this.saveToStorage();

    return {
      ok: true,
      pet,
      remainingEssence: this.state.daoEssence,
      unlockedAchievements: codexRes.unlockedAchievements,
    };
  }

  public selectPet(petId: string | null, petsConfig: PetConfig = this.petsConfig): boolean {
    if (petId === null) {
      this.state.selectedPetId = null;
      this.saveToStorage();
      return true;
    }
    const pet = petsConfig.pets.find((p) => p.id === petId);
    if (!pet || !this.isPetUnlocked(pet.id, petsConfig)) {
      return false;
    }
    this.state.selectedPetId = pet.id;
    this.saveToStorage();
    return true;
  }

  public buildHubPetSnapshots(petsConfig: PetConfig = this.petsConfig): HubPetOption[] {
    const selectedId = this.selectedPetId;
    return petsConfig.pets.map((pet) => {
      const unlocked = this.isPetUnlocked(pet.id, petsConfig);
      return {
        id: pet.id,
        name: pet.name,
        element: pet.element,
        spriteId: pet.spriteId,
        costDaoEssence: pet.costDaoEssence,
        unlocked,
        selected: unlocked && selectedId === pet.id,
        canAfford: !unlocked && this.state.daoEssence >= pet.costDaoEssence,
        abilitySummary: pet.abilitySummary,
        stageNames: [pet.stages[0].name, pet.stages[1].name, pet.stages[2].name] as const,
      };
    });
  }

  public recordTrueEndingClear(): number {
    const next = Math.max(0, Math.floor(this.state.trueEndingClearedCount ?? 0)) + 1;
    this.state.trueEndingClearedCount = next;
    this.saveToStorage();
    return next;
  }

  public isNpcRescued(npcId: string): boolean {
    return (this.state.rescuedNpcIds ?? []).includes(npcId);
  }

  public rescueNpc(
    npcId: string,
    achievementsConfig: AchievementConfig = this.achievementsConfig,
  ): { rescuedNow: boolean; unlockedAchievements: AchievementEntryConfig[] } {
    if (!npcId) {
      return { rescuedNow: false, unlockedAchievements: [] };
    }
    const list = this.state.rescuedNpcIds ?? [];
    if (list.includes(npcId)) {
      return { rescuedNow: false, unlockedAchievements: [] };
    }
    list.push(npcId);
    this.state.rescuedNpcIds = list;
    const unlockedAchievements = this.setMaxAchievementMetric(
      "npcs_rescued_count",
      list.length,
      achievementsConfig,
    );
    this.saveToStorage();
    return { rescuedNow: true, unlockedAchievements };
  }

  public selectNpcBlessing(
    blessingId: string | null,
    hubNpcs: readonly HubNpcConfig[] = this.encountersConfig.hubNpcs,
  ): boolean {
    if (blessingId === null) {
      this.state.selectedNpcBlessingId = null;
      this.saveToStorage();
      return true;
    }
    const npc = hubNpcs.find((n) => n.blessingId === blessingId);
    if (!npc || !this.isNpcRescued(npc.npcId)) {
      return false;
    }
    this.state.selectedNpcBlessingId =
      this.state.selectedNpcBlessingId === blessingId ? null : blessingId;
    this.saveToStorage();
    return true;
  }

  public getSelectedNpcBlessing(
    hubNpcs: readonly HubNpcConfig[] = this.encountersConfig.hubNpcs,
  ): HubNpcConfig | null {
    const selectedId = this.state.selectedNpcBlessingId;
    if (!selectedId) {
      return null;
    }
    const npc = hubNpcs.find((n) => n.blessingId === selectedId);
    if (!npc || !this.isNpcRescued(npc.npcId)) {
      return null;
    }
    return npc;
  }

  public buildHubNpcSnapshots(
    hubNpcs: readonly HubNpcConfig[] = this.encountersConfig.hubNpcs,
  ): HubNpcBlessingSnapshot[] {
    const rescuedSet = new Set(this.state.rescuedNpcIds ?? []);
    const selectedId = this.state.selectedNpcBlessingId ?? null;
    return hubNpcs.map((npc) => {
      const rescued = rescuedSet.has(npc.npcId);
      return {
        npcId: npc.npcId,
        npcName: npc.npcName,
        title: npc.title,
        spriteId: npc.spriteId,
        rescued,
        blessingId: npc.blessingId,
        blessingName: npc.blessingName,
        blessingDescription: npc.blessingDescription,
        selected: rescued && selectedId === npc.blessingId,
      };
    });
  }

  public recordCodexDiscovery(
    category: CodexCategory,
    entityId: string,
    increment = 1,
    achievementsConfig: AchievementConfig = this.achievementsConfig,
  ): { newlyDiscovered: boolean; unlockedAchievements: AchievementEntryConfig[] } {
    if (!this.state.codex) {
      this.state.codex = createEmptyCodexSave();
    }
    const res = recordCodexDiscoveryInPlace(this.state.codex, category, entityId, increment);
    const metrics = computeCodexMetrics(this.state.codex);
    const unlockedAchievements: AchievementEntryConfig[] = [
      ...this.setMaxAchievementMetric(
        "codex_weapons_discovered",
        metrics.weaponsDiscovered,
        achievementsConfig,
        false,
      ),
      ...this.setMaxAchievementMetric(
        "codex_enemies_discovered",
        metrics.enemiesDiscovered,
        achievementsConfig,
        false,
      ),
      ...this.setMaxAchievementMetric(
        "codex_total_discovered",
        metrics.totalDiscovered,
        achievementsConfig,
        false,
      ),
    ];
    this.saveToStorage();
    return {
      newlyDiscovered: res.newlyDiscovered,
      unlockedAchievements,
    };
  }

  public incrementAchievementMetric(
    metricKey: string,
    delta = 1,
    achievementsConfig: AchievementConfig = this.achievementsConfig,
  ): AchievementEntryConfig[] {
    const inc = Math.max(0, Math.floor(delta));
    if (!metricKey || inc <= 0) {
      return [];
    }
    if (!this.state.achievementProgress) {
      this.state.achievementProgress = {};
    }
    const effectiveConfig = resolveEffectiveAchievementsConfig(achievementsConfig);
    const prev = Math.max(0, Math.floor(this.state.achievementProgress[metricKey] ?? 0));
    const next = prev + inc;
    this.state.achievementProgress[metricKey] = next;
    const newly = findNewlyUnlockedAchievements(effectiveConfig, metricKey, prev, next);
    this.saveToStorage();
    return newly;
  }

  public setMaxAchievementMetric(
    metricKey: string,
    value: number,
    achievementsConfig: AchievementConfig = this.achievementsConfig,
    persist = true,
  ): AchievementEntryConfig[] {
    const normalized = Math.max(0, Math.floor(value));
    if (!metricKey || !Number.isFinite(normalized)) {
      return [];
    }
    if (!this.state.achievementProgress) {
      this.state.achievementProgress = {};
    }
    const effectiveConfig = resolveEffectiveAchievementsConfig(achievementsConfig);
    const prev = Math.max(0, Math.floor(this.state.achievementProgress[metricKey] ?? 0));
    if (normalized <= prev) {
      return [];
    }
    this.state.achievementProgress[metricKey] = normalized;
    const newly = findNewlyUnlockedAchievements(effectiveConfig, metricKey, prev, normalized);
    if (persist) {
      this.saveToStorage();
    }
    return newly;
  }

  public getAchievementSnapshots(
    achievementsConfig: AchievementConfig = this.achievementsConfig,
  ): AchievementSnapshot[] {
    const effectiveConfig = resolveEffectiveAchievementsConfig(achievementsConfig);
    return buildAchievementSnapshots(
      effectiveConfig,
      this.state.achievementProgress ?? {},
      this.state.claimedAchievementIds ?? [],
    );
  }

  public claimAchievement(
    achievementId: string,
    achievementsConfig: AchievementConfig = this.achievementsConfig,
  ): AchievementClaimResult {
    const effectiveConfig = resolveEffectiveAchievementsConfig(achievementsConfig);
    const entry = effectiveConfig.achievements.find((a) => a.id === achievementId);
    if (!entry) {
      return {
        ok: false,
        reason: "not_found",
        rewardDaoEssence: 0,
        remainingEssence: this.state.daoEssence,
      };
    }

    const claimed = this.state.claimedAchievementIds ?? [];
    if (claimed.includes(entry.id)) {
      return {
        ok: false,
        reason: "already_claimed",
        rewardDaoEssence: 0,
        remainingEssence: this.state.daoEssence,
        achievement: entry,
      };
    }

    const currentProgress = Math.max(
      0,
      Math.floor(this.state.achievementProgress?.[entry.metricKey] ?? 0),
    );
    if (currentProgress < entry.targetValue) {
      return {
        ok: false,
        reason: "not_unlocked",
        rewardDaoEssence: 0,
        remainingEssence: this.state.daoEssence,
        achievement: entry,
      };
    }

    claimed.push(entry.id);
    this.state.claimedAchievementIds = claimed;
    this.state.daoEssence += entry.rewardDaoEssence;
    this.saveToStorage();
    return {
      ok: true,
      rewardDaoEssence: entry.rewardDaoEssence,
      remainingEssence: this.state.daoEssence,
      achievement: entry,
    };
  }

  public isUnlockOwned(unlockId: string): boolean {
    return this.state.unlockedIds.includes(unlockId);
  }

  /**
   * Returns true if a character/weapon/item/blessing targetId is available to use/roll.
   * Any entity NOT listed in `metaUnlocks` (or listed with `defaultUnlocked: true`) is available by default;
   * entities gated by a `defaultUnlocked: false` entry require purchasing that unlock first.
   */
  public isTargetUnlocked(category: MetaUnlockCategory, targetId: string): boolean {
    const gatingEntries = this.config.unlocks.filter(
      (u) => u.category === category && u.targetId === targetId,
    );
    if (gatingEntries.length === 0) {
      return true;
    }
    return gatingEntries.some((u) => u.defaultUnlocked || this.state.unlockedIds.includes(u.id));
  }

  public getUnlockedTargetIds(category: MetaUnlockCategory): Set<string> {
    const result = new Set<string>();
    for (const u of this.config.unlocks) {
      if (u.category === category && (u.defaultUnlocked || this.state.unlockedIds.includes(u.id))) {
        result.add(u.targetId);
      }
    }
    return result;
  }

  public getActiveBlessings(): AggregatedMetaBlessing {
    const acc: AggregatedMetaBlessing = {
      startingCoinsBonus: 0,
      startingKeysBonus: 0,
      maxHalfHeartsBonus: 0,
      startingArmorBonus: 0,
      shopDiscountBonus: 0,
      daoEssenceGainMultiplier: 1,
    };

    for (const u of this.config.unlocks) {
      if (u.category !== "blessing" || !u.blessingEffect) continue;
      if (!u.defaultUnlocked && !this.state.unlockedIds.includes(u.id)) continue;

      const b = u.blessingEffect;
      acc.startingCoinsBonus += Math.max(0, Math.floor(b.startingCoinsBonus ?? 0));
      acc.startingKeysBonus += Math.max(0, Math.floor(b.startingKeysBonus ?? 0));
      acc.maxHalfHeartsBonus += Math.max(0, Math.floor(b.maxHalfHeartsBonus ?? 0));
      acc.startingArmorBonus += Math.max(0, Math.floor(b.startingArmorBonus ?? 0));
      acc.shopDiscountBonus = Math.min(0.5, acc.shopDiscountBonus + Math.max(0, b.shopDiscountBonus ?? 0));
      if (typeof b.daoEssenceGainMultiplier === "number" && b.daoEssenceGainMultiplier > 1) {
        acc.daoEssenceGainMultiplier *= b.daoEssenceGainMultiplier;
      }
    }

    return acc;
  }

  public addDaoEssence(amount: number): number {
    const delta = Math.max(0, Math.floor(amount));
    if (delta > 0) {
      this.state.daoEssence += delta;
      this.saveToStorage();
    }
    return this.state.daoEssence;
  }

  public selectCharacter(characterId: string, bundle?: GameDataBundle): boolean {
    if (bundle && !bundle.characters.has(characterId)) {
      return false;
    }
    if (!this.isTargetUnlocked("character", characterId)) {
      return false;
    }
    this.state.selectedCharacterId = characterId;
    this.saveToStorage();
    return true;
  }

  public purchaseUnlock(unlockId: string): MetaPurchaseResult {
    const entry = this.config.unlocks.find((u) => u.id === unlockId);
    if (!entry) {
      return {
        ok: false,
        reason: "not_found",
        remainingEssence: this.state.daoEssence,
      };
    }

    if (entry.defaultUnlocked || this.state.unlockedIds.includes(entry.id)) {
      return {
        ok: false,
        reason: "already_unlocked",
        unlock: entry,
        remainingEssence: this.state.daoEssence,
      };
    }

    if (this.state.daoEssence < entry.cost) {
      return {
        ok: false,
        reason: "insufficient_essence",
        unlock: entry,
        remainingEssence: this.state.daoEssence,
      };
    }

    this.state.daoEssence -= entry.cost;
    this.state.unlockedIds.push(entry.id);
    this.saveToStorage();

    return {
      ok: true,
      unlock: entry,
      remainingEssence: this.state.daoEssence,
    };
  }

  public recordRunStart(): void {
    this.state.totalRuns += 1;
    this.saveToStorage();
  }

  public recordFloorReached(floor: number): number {
    const normalized = Math.max(0, Math.floor(floor));
    if (normalized > this.state.bestFloor) {
      this.state.bestFloor = normalized;
      this.saveToStorage();
    }
    return this.state.bestFloor;
  }

  public recordEndlessFloorReached(floor: number): number {
    const normalized = Math.max(0, Math.floor(floor));
    let dirty = false;
    if (normalized > (this.state.endlessBestFloor ?? 0)) {
      this.state.endlessBestFloor = normalized;
      dirty = true;
    }
    if (normalized > this.state.bestFloor) {
      this.state.bestFloor = normalized;
      dirty = true;
    }
    if (dirty) {
      this.saveToStorage();
    }
    return this.state.endlessBestFloor ?? 0;
  }

  /**
   * Records a Daily Trial run result into `rouge_game_meta_v1.dailyRecords[]`.
   * Per docs/v1.1-s2-contract.md §3.4:
   * - Keeps the best record per `dateKey` (`cleared` > higher `floorReached` > shorter `elapsedSec` > higher `enemiesDefeated`)
   * - Retains at most 30 records sorted by `dateKey` descending.
   */
  public recordDailyRunResult(record: DailyRecordSnapshot): ReadonlyArray<DailyRecordSnapshot> {
    const normalized: DailyRecordSnapshot = {
      dateKey: record.dateKey,
      characterId: record.characterId,
      floorReached: Math.max(1, Math.floor(record.floorReached)),
      enemiesDefeated: Math.max(0, Math.floor(record.enemiesDefeated)),
      elapsedSec: Math.max(0, Math.round(record.elapsedSec * 10) / 10),
      cleared: Boolean(record.cleared),
    };

    const existingList = [...(this.state.dailyRecords ?? [])];
    const idx = existingList.findIndex((r) => r.dateKey === normalized.dateKey);
    if (idx === -1) {
      existingList.push(normalized);
    } else {
      const prev = existingList[idx]!;
      const isBetter =
        (normalized.cleared && !prev.cleared) ||
        (normalized.cleared === prev.cleared && normalized.floorReached > prev.floorReached) ||
        (normalized.cleared === prev.cleared &&
          normalized.floorReached === prev.floorReached &&
          normalized.elapsedSec < prev.elapsedSec) ||
        (normalized.cleared === prev.cleared &&
          normalized.floorReached === prev.floorReached &&
          normalized.elapsedSec === prev.elapsedSec &&
          normalized.enemiesDefeated > prev.enemiesDefeated);
      if (isBetter) {
        existingList[idx] = normalized;
      }
    }

    existingList.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    this.state.dailyRecords = existingList.slice(0, 30);
    this.saveToStorage();
    return [...this.state.dailyRecords];
  }

  public settleRunRewards(input: RunSettlementInput): number {
    const roomEssence = Math.max(0, this.config.roomClearEssence ?? 2) * Math.max(0, input.roomsCleared);
    const bossBase =
      input.bossDropEssenceOverride !== undefined
        ? Math.max(1, Math.floor(input.bossDropEssenceOverride))
        : Math.max(1, this.config.bossDropEssence);
    const bossEssence = input.bossDefeated ? bossBase : 0;
    const flawlessBonus =
      input.bossDefeated && input.flawlessBoss
        ? Math.max(0, this.config.flawlessBossBonusEssence ?? 15)
        : 0;

    const baseTotal = roomEssence + bossEssence + flawlessBonus;
    const blessings = this.getActiveBlessings();
    const curseMult = 1 + Math.min(0.5, Math.max(0, input.curseLevel ?? 0) * 0.1);
    const earned = Math.round(baseTotal * blessings.daoEssenceGainMultiplier * curseMult);

    if (earned > 0) {
      this.state.daoEssence += earned;
    }

    const reachedFloor = input.bossDefeated ? Math.max(1, input.floor) : Math.max(0, input.floor);
    if (reachedFloor > this.state.bestFloor) {
      this.state.bestFloor = reachedFloor;
    }

    this.saveToStorage();
    return earned;
  }

  public setAudioMuted(muted: boolean): void {
    this.state.audioMuted = Boolean(muted);
    this.saveToStorage();
  }

  public setAutoAimEnabled(enabled: boolean): void {
    this.state.autoAimEnabled = Boolean(enabled);
    this.saveToStorage();
  }

  public buildHubSnapshot(
    bundle: GameDataBundle,
    options?: HubSnapshotBuildOptions,
  ): HubStateSnapshot {
    const orderedChars: CharacterConfig[] = [];
    const seen = new Set<string>();
    for (const id of PREFERRED_CHARACTER_ORDER) {
      const cfg = bundle.characters.get(id);
      if (cfg) {
        orderedChars.push(cfg);
        seen.add(id);
      }
    }
    for (const cfg of bundle.characters.values()) {
      if (!seen.has(cfg.id)) {
        orderedChars.push(cfg);
      }
    }

    const characters: HubCharacterOption[] = orderedChars.map((ch) => {
      const primaryWpn = bundle.weapons.get(ch.loadout.primaryWeaponId);
      const activeId = ch.loadout.activeItemIds[0];
      const activeItem = activeId ? bundle.items.get(activeId) : undefined;
      const passiveNames = ch.loadout.passiveItemIds
        .map((pid) => bundle.items.get(pid)?.name)
        .filter((n): n is string => Boolean(n));

      return {
        id: ch.id,
        name: ch.name,
        sectTitle: ch.sectTitle,
        spiritRoot: ch.spiritRoot,
        spriteId: ch.spriteId,
        starterWeaponName: primaryWpn?.name ?? ch.loadout.primaryWeaponId,
        activeItemName: activeItem?.name ?? "无",
        passiveSummary:
          passiveNames.length > 0
            ? passiveNames.join(" / ")
            : (ch.description ?? ch.sectTitle),
        maxHp: ch.stats.armorOnly ? 0 : ch.stats.maxHalfHearts,
        startingArmor: ch.stats.startingArmor,
        unlocked: this.isTargetUnlocked("character", ch.id),
      };
    });

    const metaUnlocks: MetaUnlockOption[] = this.config.unlocks.map((entry) => {
      const unlocked = entry.defaultUnlocked || this.state.unlockedIds.includes(entry.id);
      return {
        id: entry.id,
        name: entry.name,
        description: entry.description,
        cost: entry.cost,
        category: entry.category,
        spriteId: entry.spriteId,
        unlocked,
        canAfford: !unlocked && this.state.daoEssence >= entry.cost,
      };
    });

    // Ensure selectedCharacterId points to an unlocked existing character
    let selectedId = this.state.selectedCharacterId;
    const selOpt = characters.find((c) => c.id === selectedId);
    if (!selOpt || !selOpt.unlocked) {
      selectedId = characters.find((c) => c.unlocked)?.id ?? characters[0]?.id ?? "char_metal_sword";
      this.state.selectedCharacterId = selectedId;
    }

    const hubNpcs = this.buildHubNpcSnapshots(bundle.encounters.hubNpcs);
    const pets = this.buildHubPetSnapshots(bundle.pets);
    let selectedPetId = this.selectedPetId;
    if (selectedPetId !== null) {
      const selPet = pets.find((p) => p.id === selectedPetId);
      if (!selPet || !selPet.unlocked) {
        selectedPetId = pets.find((p) => p.unlocked)?.id ?? null;
        this.state.selectedPetId = selectedPetId;
      }
    }
    const codexEntries = buildCodexEntriesSnapshot(
      bundle,
      this.state.codex ?? createEmptyCodexSave(),
    );
    const achievements = buildAchievementSnapshots(
      resolveEffectiveAchievementsConfig(bundle.achievements),
      this.state.achievementProgress ?? {},
      this.state.claimedAchievementIds ?? [],
    );
    const unclaimedAchievementCount = countUnclaimedAchievements(achievements);

    return {
      characters,
      selectedCharacterId: selectedId,
      daoEssence: this.state.daoEssence,
      metaUnlocks,
      totalRuns: this.state.totalRuns,
      bestFloor: this.state.bestFloor,
      selectedRunMode: options?.selectedRunMode ?? "standard",
      dailyDateKey: options?.dailyDateKey,
      dailySeed: options?.dailySeed,
      dailyAnomalies: options?.dailyAnomalies,
      endlessBestFloor: this.state.endlessBestFloor ?? 0,
      dailyRecords: [...(this.state.dailyRecords ?? [])],
      hubNpcs,
      codexEntries,
      achievements,
      unclaimedAchievementCount,
      trueEndingClearedCount: this.state.trueEndingClearedCount ?? 0,
      pets,
      selectedPetId,
    };
  }

  private getDefaultUnlockedIds(): string[] {
    return this.config.unlocks.filter((u) => u.defaultUnlocked).map((u) => u.id);
  }

  private getDefaultUnlockedPetIds(petsConfig: PetConfig = this.petsConfig): string[] {
    const ids = petsConfig.pets.filter((p) => p.defaultUnlocked).map((p) => p.id);
    if (!ids.includes("pet_metal_sword_spirit")) {
      ids.unshift("pet_metal_sword_spirit");
    }
    return ids;
  }

  private getDefaultSelectedPetId(petsConfig: PetConfig = this.petsConfig): string | null {
    const defaults = this.getDefaultUnlockedPetIds(petsConfig);
    return defaults[0] ?? "pet_metal_sword_spirit";
  }

  private createDefaultSave(): MetaSaveDataV1 {
    return {
      version: 1,
      daoEssence: Math.max(0, Math.floor(this.config.startingDaoEssence ?? 0)),
      unlockedIds: this.getDefaultUnlockedIds(),
      selectedCharacterId: "char_metal_sword",
      totalRuns: 0,
      bestFloor: 0,
      audioMuted: false,
      autoAimEnabled: true,
      endlessBestFloor: 0,
      dailyRecords: [],
      rescuedNpcIds: [],
      selectedNpcBlessingId: null,
      codex: createEmptyCodexSave(),
      achievementProgress: {},
      claimedAchievementIds: [],
      trueEndingClearedCount: 0,
      unlockedPetIds: this.getDefaultUnlockedPetIds(),
      selectedPetId: this.getDefaultSelectedPetId(),
    };
  }

  private loadFromStorage(): MetaSaveDataV1 {
    const defaults = this.createDefaultSave();
    if (!this.storage) {
      return defaults;
    }

    try {
      const raw = this.storage.getItem(META_STORAGE_KEY);
      if (!raw) {
        return defaults;
      }
      const parsed: unknown = JSON.parse(raw);
      if (!isRecord(parsed)) {
        return defaults;
      }

      const unlockedSet = new Set<string>(defaults.unlockedIds);
      if (Array.isArray(parsed.unlockedIds)) {
        for (const item of parsed.unlockedIds) {
          if (typeof item === "string" && item.length > 0) {
            unlockedSet.add(item);
          }
        }
      }

      const daoEssence =
        typeof parsed.daoEssence === "number" && Number.isFinite(parsed.daoEssence) && parsed.daoEssence >= 0
          ? Math.floor(parsed.daoEssence)
          : defaults.daoEssence;
      const selectedCharacterId =
        typeof parsed.selectedCharacterId === "string" && parsed.selectedCharacterId.length > 0
          ? parsed.selectedCharacterId
          : defaults.selectedCharacterId;
      const totalRuns =
        typeof parsed.totalRuns === "number" && Number.isFinite(parsed.totalRuns) && parsed.totalRuns >= 0
          ? Math.floor(parsed.totalRuns)
          : defaults.totalRuns;
      const bestFloor =
        typeof parsed.bestFloor === "number" && Number.isFinite(parsed.bestFloor) && parsed.bestFloor >= 0
          ? Math.floor(parsed.bestFloor)
          : defaults.bestFloor;
      const audioMuted =
        typeof parsed.audioMuted === "boolean" ? parsed.audioMuted : defaults.audioMuted;
      const autoAimEnabled =
        typeof parsed.autoAimEnabled === "boolean" ? parsed.autoAimEnabled : defaults.autoAimEnabled;
      const endlessBestFloor =
        typeof parsed.endlessBestFloor === "number" &&
        Number.isFinite(parsed.endlessBestFloor) &&
        parsed.endlessBestFloor >= 0
          ? Math.floor(parsed.endlessBestFloor)
          : 0;
      const dailyRecords: DailyRecordSnapshot[] = [];
      if (Array.isArray(parsed.dailyRecords)) {
        for (const item of parsed.dailyRecords) {
          if (!isRecord(item)) continue;
          if (
            typeof item.dateKey === "string" &&
            typeof item.characterId === "string" &&
            typeof item.floorReached === "number" &&
            typeof item.enemiesDefeated === "number" &&
            typeof item.elapsedSec === "number" &&
            typeof item.cleared === "boolean"
          ) {
            dailyRecords.push({
              dateKey: item.dateKey,
              characterId: item.characterId,
              floorReached: Math.max(1, Math.floor(item.floorReached)),
              enemiesDefeated: Math.max(0, Math.floor(item.enemiesDefeated)),
              elapsedSec: Math.max(0, item.elapsedSec),
              cleared: item.cleared,
            });
          }
        }
        dailyRecords.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      }

      const rescuedNpcSet = new Set<string>();
      if (Array.isArray(parsed.rescuedNpcIds)) {
        for (const item of parsed.rescuedNpcIds) {
          if (typeof item === "string" && item.length > 0) {
            rescuedNpcSet.add(item);
          }
        }
      }
      const selectedNpcBlessingId =
        typeof parsed.selectedNpcBlessingId === "string" && parsed.selectedNpcBlessingId.length > 0
          ? parsed.selectedNpcBlessingId
          : null;
      const codex = normalizeCodexSave(parsed.codex);
      const achievementProgress: Record<string, number> = {};
      if (isRecord(parsed.achievementProgress)) {
        for (const [k, v] of Object.entries(parsed.achievementProgress)) {
          if (typeof v === "number" && Number.isFinite(v) && v >= 0) {
            achievementProgress[k] = Math.floor(v);
          }
        }
      }
      const claimedSet = new Set<string>();
      if (Array.isArray(parsed.claimedAchievementIds)) {
        for (const item of parsed.claimedAchievementIds) {
          if (typeof item === "string" && item.length > 0) {
            claimedSet.add(item);
          }
        }
      }
      const trueEndingClearedCount =
        typeof parsed.trueEndingClearedCount === "number" &&
        Number.isFinite(parsed.trueEndingClearedCount) &&
        parsed.trueEndingClearedCount >= 0
          ? Math.floor(parsed.trueEndingClearedCount)
          : 0;

      const unlockedPetSet = new Set<string>(defaults.unlockedPetIds ?? ["pet_metal_sword_spirit"]);
      if (Array.isArray(parsed.unlockedPetIds)) {
        for (const item of parsed.unlockedPetIds) {
          if (typeof item === "string" && item.length > 0) {
            unlockedPetSet.add(item);
          }
        }
      }

      let selectedPetId: string | null = defaults.selectedPetId ?? "pet_metal_sword_spirit";
      if (parsed.selectedPetId === null) {
        selectedPetId = null;
      } else if (typeof parsed.selectedPetId === "string" && parsed.selectedPetId.length > 0) {
        selectedPetId = unlockedPetSet.has(parsed.selectedPetId)
          ? parsed.selectedPetId
          : (defaults.selectedPetId ?? "pet_metal_sword_spirit");
      }

      return {
        version: 1,
        daoEssence,
        unlockedIds: [...unlockedSet],
        selectedCharacterId,
        totalRuns,
        bestFloor,
        audioMuted,
        autoAimEnabled,
        endlessBestFloor,
        dailyRecords: dailyRecords.slice(0, 30),
        rescuedNpcIds: [...rescuedNpcSet],
        selectedNpcBlessingId,
        codex,
        achievementProgress,
        claimedAchievementIds: [...claimedSet],
        trueEndingClearedCount,
        unlockedPetIds: [...unlockedPetSet],
        selectedPetId,
      };
    } catch {
      return defaults;
    }
  }

  private saveToStorage(): boolean {
    if (!this.storage) {
      return false;
    }
    try {
      // Preserve any unknown fields already stored by other modules while syncing canonical v1 keys
      let existingObj: Record<string, unknown> = {};
      try {
        const raw = this.storage.getItem(META_STORAGE_KEY);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (isRecord(parsed)) {
            existingObj = parsed;
          }
        }
      } catch {
        existingObj = {};
      }

      const payload: Record<string, unknown> = {
        ...existingObj,
        version: 1,
        daoEssence: this.state.daoEssence,
        unlockedIds: [...this.state.unlockedIds],
        selectedCharacterId: this.state.selectedCharacterId,
        totalRuns: this.state.totalRuns,
        bestFloor: this.state.bestFloor,
        audioMuted: this.state.audioMuted,
        autoAimEnabled: this.state.autoAimEnabled,
        endlessBestFloor: this.state.endlessBestFloor ?? 0,
        dailyRecords: [...(this.state.dailyRecords ?? [])],
        rescuedNpcIds: [...(this.state.rescuedNpcIds ?? [])],
        selectedNpcBlessingId: this.state.selectedNpcBlessingId ?? null,
        codex: cloneCodexSave(this.state.codex ?? createEmptyCodexSave()),
        achievementProgress: { ...(this.state.achievementProgress ?? {}) },
        claimedAchievementIds: [...(this.state.claimedAchievementIds ?? [])],
        trueEndingClearedCount: this.state.trueEndingClearedCount ?? 0,
        unlockedPetIds: [...(this.state.unlockedPetIds ?? this.getDefaultUnlockedPetIds())],
        selectedPetId:
          this.state.selectedPetId === undefined
            ? this.getDefaultSelectedPetId()
            : this.state.selectedPetId,
      };
      this.storage.setItem(META_STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }
}

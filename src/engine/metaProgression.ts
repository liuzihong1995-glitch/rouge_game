import { META_STORAGE_KEY, type StorageLike } from "./audio.js";
import type { GameDataBundle } from "./dataLoader.js";
import type {
  CharacterConfig,
  MetaUnlockConfig,
  MetaUnlockEntryConfig,
} from "./types/schemas.js";
import type {
  HubCharacterOption,
  HubStateSnapshot,
  MetaUnlockCategory,
  MetaUnlockOption,
} from "../ui/contract.js";

/**
 * Frozen `localStorage` schema for `rouge_game_meta_v1` (docs/p3-contract.md §5.1).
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
  private readonly storage: StorageLike | null;
  private state: MetaSaveDataV1;

  constructor(options: { config: MetaUnlockConfig; storage?: StorageLike | null }) {
    this.config = options.config;
    this.storage = options.storage === undefined ? getDefaultStorage() : options.storage;
    this.state = this.loadFromStorage();
  }

  public getSaveData(): Readonly<MetaSaveDataV1> {
    return {
      ...this.state,
      unlockedIds: [...this.state.unlockedIds],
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

  public get audioMuted(): boolean {
    return this.state.audioMuted;
  }

  public get autoAimEnabled(): boolean {
    return this.state.autoAimEnabled;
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

  public buildHubSnapshot(bundle: GameDataBundle): HubStateSnapshot {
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

    return {
      characters,
      selectedCharacterId: selectedId,
      daoEssence: this.state.daoEssence,
      metaUnlocks,
      totalRuns: this.state.totalRuns,
      bestFloor: this.state.bestFloor,
    };
  }

  private getDefaultUnlockedIds(): string[] {
    return this.config.unlocks.filter((u) => u.defaultUnlocked).map((u) => u.id);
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

      return {
        version: 1,
        daoEssence,
        unlockedIds: [...unlockedSet],
        selectedCharacterId,
        totalRuns,
        bestFloor,
        audioMuted,
        autoAimEnabled,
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
      };
      this.storage.setItem(META_STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }
}

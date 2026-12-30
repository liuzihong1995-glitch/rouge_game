import type { SimulationAudioEvent, StorageLike } from "../engine/audio.js";
import { PALETTE, TILE_SIZE, WUXING_PALETTE } from "../engine/constants.js";
import type { GameDataBundle } from "../engine/dataLoader.js";
import type { InputSnapshot } from "../engine/input.js";
import { MetaProgressionManager } from "../engine/metaProgression.js";
import type { CameraTransform, IRenderer } from "../engine/renderer/IRenderer.js";
import { createSeededRng, type SeededRng } from "../engine/rng.js";
import {
  V11_FALLBACK_BOSS_BY_ID,
  V11_FALLBACK_ITEM_BY_ID,
} from "../engine/v11FallbackData.js";
import {
  V12_S2_FALLBACK_BOSS_BY_ID,
  V12_S2_FALLBACK_BOSS_ROOM,
  V12_S2_FALLBACK_ITEM_BY_ID,
  V12_S2_FALLBACK_SECRET_FLOOR,
} from "../engine/v12FallbackData.js";
import {
  V13_FALLBACK_GOD_PROJECTILE_BY_ID,
  V13_FALLBACK_GOD_WEAPON_BY_ID,
} from "../engine/v13FallbackData.js";
import type {
  AchievementEntryConfig,
  CharacterConfig,
  CharacterElementalBonuses,
  Direction4,
  ElementType,
  EnemyConfig,
  FloorThemeEntryConfig,
  ItemConfig,
  ProjectileConfig,
  Rarity,
  ReactionModifierConfig,
  Rect,
  RoomTemplateConfig,
  TowerAnomalyEntryConfig,
  Vec2,
  WeaponConfig,
  WuXingElement,
} from "../engine/types/schemas.js";
import { ActiveItemSystem } from "../systems/activeItemSystem.js";
import { BlankSystem } from "../systems/blankSystem.js";
import {
  CultivationSystem,
  resolveElementScopedBonus,
} from "../systems/cultivationSystem.js";
import { DamagePipeline } from "../systems/damagePipeline.js";
import { DodgeRollMachine } from "../systems/dodgeRoll.js";
import {
  ElementReactionEngine,
  type ActiveHazardZone,
  type TriggeredReactionOutput,
} from "../systems/elementReactionSystem.js";
import { EnemySystem, isChaosSovereignBoss, type EnemyEntity } from "../systems/enemySystem.js";
import {
  EncounterSystem,
  type ActiveEncounterSession,
  type EncounterPlayerState,
  type EncounterShrineRuntime,
} from "../systems/encounterSystem.js";
import {
  GenerationCycleEngine,
  SpiritForgeSystem,
  isPureWuXingElement,
  type SpiritForgeStationRuntime,
} from "../systems/forgeAndGenerationSystem.js";
import { GameFeelSystem } from "../systems/gameFeel.js";
import { PetSystem } from "../systems/petSystem.js";
import { ProjectilePool } from "../systems/projectilePool.js";
import { SynergyEngine } from "../systems/synergySystem.js";
import {
  TableSystem,
  circleIntersectsRect,
  getTableRect,
  type FlippableTable,
} from "../systems/tableSystem.js";
import { TerrainSystem } from "../systems/terrainSystem.js";
import {
  TrainingDpsTracker,
  createTrainingArenaRoomTemplate,
  createTrainingDummyEnemyConfig,
} from "../systems/trainingDummySystem.js";
import {
  NEUTRAL_TOWER_ANOMALY_MODIFIERS,
  aggregateTowerAnomalyModifiers,
  computeDailySeed,
  formatLocalDateKey,
  pickSecondaryCoBossId,
  resolveAnomaliesForFloor,
  resolveAnomalyPlayerElementDamageBonus,
  resolveEndlessFloorScaling,
  shouldSpawnDoubleBoss,
  toTowerAnomalySnapshot,
  type AggregatedTowerAnomalyModifiers,
} from "../systems/towerModeSystem.js";
import { computeWeaponTransform } from "../systems/weaponMath.js";
import { WeaponSystem, type WeaponStatModifiers } from "../systems/weaponSystem.js";
import type {
  BossHudSnapshot,
  CodexCategory,
  GamePhase,
  HudStateSnapshot,
  InteractableHintSnapshot,
  MinimapRoomSnapshot,
  ReactionBadgeSnapshot,
  RunMode,
  TowerAnomalySnapshot,
  TrainingWeaponOption,
  WeaponSlotSnapshot,
} from "../ui/contract.js";
import {
  generateFloorLayout,
  oppositeDirection,
  type GeneratedFloorLayout,
  type GeneratedRoomNode,
} from "./floorGenerator.js";
import { RoomWorld, type RoomDoorRuntime } from "./room.js";
import {
  formatShieldBreakBanner,
  type ElementReactionEventRecord,
  type PlayerRuntimeState,
} from "./sandboxSimulation.js";

export interface FloorSimulationOptions {
  seed?: number | string;
  characterId?: string;
  floorNumber?: number;
  runMode?: RunMode;
  dailyDateKey?: string;
  debugForgeInStartRoom?: boolean;
  debugEncounterInStartRoom?: boolean;
  debugEncounterId?: string;
  /** Optional v1.3.0 companion pet override (e.g. `?pet=pet_water_frost_turtle` or `null` for no pet). */
  petId?: string | null;
  /** Optional v1.3.0 initial companion pet EXP (e.g. `?petExp=500`). */
  startPetExp?: number;
  overrideAnomalies?: readonly TowerAnomalyEntryConfig[];
  viewportWidthPx?: number;
  viewportHeightPx?: number;
  startingWeaponIds?: readonly string[];
  projectilePoolCapacity?: number;
  debugOverlayEnabled?: boolean;
  isTouchLayout?: boolean;
  autoAimEnabled?: boolean;
  audioMuted?: boolean;
  startInHub?: boolean;
  metaManager?: MetaProgressionManager;
  storage?: StorageLike | null;
  onAudioEvent?: (event: SimulationAudioEvent) => void;
}

export interface AlchemyFurnaceRuntime {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
  durability: number;
  readonly maxDurability: number;
  destroyed: boolean;
  hitFlashMs: number;
}

export interface SpiritChestRuntime {
  readonly id: string;
  readonly propType: "chest_artifact" | "chest_treasure";
  readonly x: number;
  readonly y: number;
  locked: boolean;
  opened: boolean;
  jammed: boolean;
}

export interface XumiSlowFieldRuntime {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
  remainingMs: number;
  readonly durationMs: number;
  readonly enemySlowMultiplier: number;
  readonly bulletSlowMultiplier: number;
}

export interface FireCrowRuntime {
  x: number;
  y: number;
  orbitAngleRad: number;
  warnedMimicId: string | null;
}

export interface SimulationHazardZone extends ActiveHazardZone {
  faction?: "player" | "enemy";
  snareSlowMultiplier?: number;
}

export interface FrostCloneRuntime {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
  readonly damage: number;
  remainingMs: number;
  readonly totalMs: number;
}

export interface PendingThunderStrikeRuntime {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
  readonly damage: number;
  readonly element: WuXingElement;
  remainingMs: number;
  readonly totalMs: number;
}

export interface LightningBoltVfxRuntime {
  readonly x: number;
  readonly y: number;
  readonly color: string;
  remainingMs: number;
  readonly totalMs: number;
}

export type ResolvedInteractableTarget =
  | { readonly kind: "table"; readonly table: FlippableTable; readonly hint: InteractableHintSnapshot }
  | { readonly kind: "mimic"; readonly enemy: EnemyEntity; readonly hint: InteractableHintSnapshot }
  | { readonly kind: "chest"; readonly chest: SpiritChestRuntime; readonly hint: InteractableHintSnapshot }
  | {
      readonly kind: "shop_item";
      readonly offer: ShopOfferRuntime;
      readonly finalPrice: number;
      readonly hint: InteractableHintSnapshot;
    }
  | { readonly kind: "shrine"; readonly altar: DaoAltarRuntime; readonly hint: InteractableHintSnapshot }
  | { readonly kind: "forge"; readonly forge: SpiritForgeStationRuntime; readonly hint: InteractableHintSnapshot }
  | { readonly kind: "encounter"; readonly shrine: EncounterShrineRuntime; readonly hint: InteractableHintSnapshot }
  | { readonly kind: "exit"; readonly exit: ExitFormationRuntime; readonly hint: InteractableHintSnapshot }
  | { readonly kind: "chaos_rift"; readonly rift: ChaosRiftRuntime; readonly hint: InteractableHintSnapshot };

export interface ShopOfferRuntime {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly itemId: string | null;
  readonly weaponId: string | null;
  readonly name: string;
  readonly spriteId: string;
  readonly priceCoins: number;
  sold: boolean;
}

export interface DaoAltarRuntime {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  used: boolean;
}

export interface PillarRuntime {
  readonly x: number;
  readonly y: number;
  readonly widthPx: number;
  readonly heightPx: number;
}

export interface ExitFormationRuntime {
  readonly x: number;
  readonly y: number;
  active: boolean;
}

export interface ChaosRiftRuntime {
  readonly x: number;
  readonly y: number;
  active: boolean;
}

export interface DroppedPickupRuntime {
  readonly id: string;
  x: number;
  y: number;
  readonly itemId: string | null;
  readonly weaponId: string | null;
  readonly spriteId: string;
  readonly name: string;
  readonly amount: number;
  pickupDelayMs: number;
}

export interface PendingEnemySpawn {
  enemyId: string;
  x: number;
  y: number;
  delayMs: number;
  hpFactorOverride?: number;
}

export interface RoomRuntimeState {
  readonly node: GeneratedRoomNode;
  readonly world: RoomWorld;
  readonly tableSystem: TableSystem;
  readonly terrainSystem: TerrainSystem;
  readonly furnaces: AlchemyFurnaceRuntime[];
  readonly chests: SpiritChestRuntime[];
  readonly shopOffers: ShopOfferRuntime[];
  readonly altars: DaoAltarRuntime[];
  readonly forges: SpiritForgeStationRuntime[];
  readonly encounters: EncounterShrineRuntime[];
  readonly pillars: PillarRuntime[];
  exitFormation: ExitFormationRuntime | null;
  chaosRift: ChaosRiftRuntime | null;
  readonly pickups: DroppedPickupRuntime[];
  readonly mimicAmbushSpawns: Array<{ x: number; y: number; spawned: boolean }>;
  visited: boolean;
  cleared: boolean;
  nextWaveCursor: number;
  readonly pendingSpawns: PendingEnemySpawn[];
  bossDamageTaken: number;
}

export interface AggregatedPlayerModifiers {
  damageMultiplier: number;
  fireRateMultiplier: number;
  reloadTimeMultiplier: number;
  spreadMultiplier: number;
  moveSpeedMultiplier: number;
  projectileSpeedMultiplier: number;
  shopDiscountRatio: number;
  counterMultiplierBonus: number;
  reactionDamageBonus: number;
  projectilePierceBonus: number;
  projectileBounceBonus: number;
  homingStrengthDegPerSec: number;
  dodgeInvulnerableBonusMs: number;
  extraActiveItemSlots: number;
}

interface ActiveReactionBadgeRuntime {
  id: string;
  name: string;
  remainingMs: number;
  durationMs: number;
}

const DEFAULT_VIEWPORT_W = 576;
const DEFAULT_VIEWPORT_H = 384;

function toChineseFloorNumeral(floor: number): string {
  const map: Record<number, string> = { 1: "一", 2: "二", 3: "三", 4: "四", 5: "五" };
  return map[floor] ?? String(floor);
}

/**
 * Full deterministic Floor 1 Roguelite Simulation (ENG-03 + ENG-04):
 * - Loaded from real `data/` via `GameDataBundle`
 * - Procedural connected 7-type floor with seed reproducibility
 * - Multi-wave combat lock/unlock, 3 regular WuXing enemies, Floor 1 Boss「赤煞妖尊」
 * - Flippable stone tables, explosive alchemy furnaces, secret cracked walls, chests, shop, dao altar
 * - Active Sword Ward (`item_sword_ward`), passive/relic modifiers (`item_dao_fruit_floor1`)
 * - Read-only `HudStateSnapshot` matching frozen `src/ui/contract.ts`
 */
export class FloorRunSimulation {
  public readonly bundle: GameDataBundle;
  public readonly metaManager: MetaProgressionManager;
  public characterConfig: CharacterConfig;

  public layout!: GeneratedFloorLayout;
  public rooms!: Map<string, RoomRuntimeState>;
  public currentRoomId!: string;
  public player!: PlayerRuntimeState;
  public dodgeRoll!: DodgeRollMachine;
  public weaponSystem!: WeaponSystem;
  public blankSystem!: BlankSystem;
  public activeItemSystem!: ActiveItemSystem;
  public enemySystem!: EnemySystem;
  public projectilePool!: ProjectilePool;
  public gameFeel!: GameFeelSystem;
  public damagePipeline!: DamagePipeline;
  public elementEngine!: ElementReactionEngine;
  public synergyEngine!: SynergyEngine;
  public cultivationSystem!: CultivationSystem;
  public generationEngine!: GenerationCycleEngine;
  public spiritForgeSystem!: SpiritForgeSystem;
  public encounterSystem!: EncounterSystem;
  public trainingDpsTracker!: TrainingDpsTracker;
  public petSystem!: PetSystem;

  public readonly activeHazardZones: SimulationHazardZone[] = [];
  public readonly slowFields: XumiSlowFieldRuntime[] = [];
  public readonly frostClones: FrostCloneRuntime[] = [];
  public readonly pendingThunderStrikes: PendingThunderStrikeRuntime[] = [];
  public readonly activeLightningVfx: LightningBoltVfxRuntime[] = [];
  public readonly reactionEvents: ElementReactionEventRecord[] = [];
  public readonly ownedPassiveItems: ItemConfig[] = [];
  public readonly reactionModifiers: ReactionModifierConfig[] = [];
  public fireCrow: FireCrowRuntime | null = null;

  public floorNumber: number;
  private readonly standardFloorCount: number;
  public currentFloorTheme!: FloorThemeEntryConfig;
  public isSecretFloor = false;
  public secretFloorEntered = false;
  public trueEnding = false;
  public carriedNpcBlessingId: string | null = null;
  public runMode: RunMode;
  public dailyDateKey: string;
  public dailySeed: number;
  public activeAnomalies: TowerAnomalyEntryConfig[] = [];
  public anomalyModifiers: AggregatedTowerAnomalyModifiers = NEUTRAL_TOWER_ANOMALY_MODIFIERS;
  public activeForgeStation: SpiritForgeStationRuntime | null = null;
  public activeEncounterSession: ActiveEncounterSession | null = null;
  public trainingDummy: EnemyEntity | null = null;
  public gamepadConnected = false;
  public blankCooldownRemainingMs = 0;
  public isCurrentFloorDoubleBoss = false;
  public keys = 0;
  public coins = 0;
  public curseLevel = 0;
  public lastSettledDaoEssence = 0;
  public gamePhase: GamePhase = "playing";
  public debugOverlayEnabled: boolean;
  public roomsCleared = 0;
  public enemiesDefeated = 0;
  public elapsedSec = 0;
  public flawlessBoss = false;
  public bossDefeated = false;
  public isTouchLayout = false;
  public autoAimEnabled = false;
  public audioMuted = false;

  private rng!: SeededRng;
  private runSeed: number | string;
  private readonly initialFloorNumber: number;
  private readonly debugForgeInStartRoom: boolean;
  private readonly debugEncounterInStartRoom: boolean;
  private readonly debugEncounterId?: string;
  private readonly petIdOverride?: string | null;
  private readonly startPetExp: number;
  private lastCombatRunMode: "standard" | "endless" | "daily" = "standard";
  private readonly activatedSynergyIdsThisRun = new Set<string>();
  private readonly recordedDefeatedBossFloors = new Set<number>();
  private readonly overrideAnomalies?: readonly TowerAnomalyEntryConfig[];
  private readonly viewportW: number;
  private readonly viewportH: number;
  private readonly startingWeaponIds?: readonly string[];
  private readonly projectilePoolCapacity: number;
  private readonly onAudioEvent?: (event: SimulationAudioEvent) => void;
  private readonly pendingAudioEvents: SimulationAudioEvent[] = [];

  private tickCounter = 0;
  private nextEntityUid = 1;
  private nextZoneId = 1;
  private aimWorldPos: Vec2 = { x: 240, y: 180 };
  private playerAnimTimeMs = 0;
  private playerIsMoving = false;
  private doorTransitionCooldownMs = 0;
  private spikeCycleMs = 0;
  private frostCloneCooldownMs = 0;
  private critAmmoRefundCooldownMs = 0;
  private killArmorCooldownMs = 0;
  private bannerText: string | null = null;
  private bannerRemainingMs = 0;
  private readonly activeReactionBadges: ActiveReactionBadgeRuntime[] = [];
  private modifiers!: AggregatedPlayerModifiers;
  private weaponDropQueue: string[] = [];
  private treasureDropQueue: string[] = [];
  private baseCurseLevel = 0;
  private settledRoomsCleared = 0;
  private readonly settledBossFloors = new Set<number>();
  private dailyRecordSettled = false;

  constructor(bundle: GameDataBundle, options?: FloorSimulationOptions) {
    this.bundle = bundle;
    this.runMode = options?.runMode ?? "standard";
    if (this.runMode !== "training") {
      this.lastCombatRunMode = this.runMode;
    }
    this.dailyDateKey = options?.dailyDateKey ?? formatLocalDateKey();
    this.dailySeed = computeDailySeed(this.dailyDateKey);
    this.runSeed =
      this.runMode === "daily" ? this.dailySeed : (options?.seed ?? 1001);
    const nonSecretFloors = bundle.floors.floors.filter((f) => !f.isSecretFloor);
    this.standardFloorCount = Math.max(
      1,
      nonSecretFloors.length > 0 ? nonSecretFloors.length : bundle.floors.floors.length,
    );
    const requestedFloor = Math.max(1, Math.floor(options?.floorNumber ?? 1));
    const maxNonEndlessFloor = Math.max(this.standardFloorCount, 4);
    this.initialFloorNumber =
      this.runMode === "endless"
        ? requestedFloor
        : Math.min(maxNonEndlessFloor, requestedFloor);
    this.floorNumber = this.initialFloorNumber;
    this.debugForgeInStartRoom = Boolean(options?.debugForgeInStartRoom);
    this.debugEncounterInStartRoom = Boolean(options?.debugEncounterInStartRoom);
    this.debugEncounterId = options?.debugEncounterId;
    this.petIdOverride = options?.petId;
    this.startPetExp = Math.max(0, Math.floor(options?.startPetExp ?? 0));
    this.overrideAnomalies = options?.overrideAnomalies;
    this.viewportW = options?.viewportWidthPx ?? DEFAULT_VIEWPORT_W;
    this.viewportH = options?.viewportHeightPx ?? DEFAULT_VIEWPORT_H;
    this.startingWeaponIds = options?.startingWeaponIds;
    this.projectilePoolCapacity = options?.projectilePoolCapacity ?? 512;
    this.debugOverlayEnabled = options?.debugOverlayEnabled ?? false;
    this.isTouchLayout = options?.isTouchLayout ?? false;
    this.autoAimEnabled = options?.autoAimEnabled ?? this.isTouchLayout;
    this.audioMuted = options?.audioMuted ?? false;
    this.onAudioEvent = options?.onAudioEvent;

    this.metaManager =
      options?.metaManager ??
      new MetaProgressionManager({
        config: bundle.metaUnlocks,
        encountersConfig: bundle.encounters,
        achievementsConfig: bundle.achievements,
        petsConfig: bundle.pets,
        storage: options?.storage === undefined ? null : options.storage,
      });
    this.metaManager.setV12Configs(bundle.encounters, bundle.achievements);
    this.metaManager.setV13Configs(bundle.pets);

    const preferredCharId =
      options?.characterId ??
      (options?.startInHub ? this.metaManager.selectedCharacterId : "char_metal_sword");
    const resolvedChar =
      bundle.characters.get(preferredCharId) ?? [...bundle.characters.values()][0];
    if (!resolvedChar) {
      throw new Error("GameDataBundle contains no character configuration");
    }
    this.characterConfig = resolvedChar;

    this.initializeRun(this.runSeed, { enterHub: Boolean(options?.startInHub) });
  }

  public get totalFloors(): number {
    if (this.runMode === "endless") {
      return 0;
    }
    return this.isSecretFloor ? this.floorNumber : this.standardFloorCount;
  }

  public get chaosRiftAvailable(): boolean {
    return Boolean(this.currentRoom?.chaosRift?.active);
  }

  /**
   * Evaluates whether the current run satisfies any frozen Secret Floor 4 resonance condition
   * (`docs/v1.2-s2-contract.md` §1.1):
   * 1. Owns any flawless Dao Fruit (`item_dao_fruit_floor1/2/3`) or cleared Floor 3 Boss flawlessly
   * 2. Activated >= 1 weapon/item synergy during this run
   * 3. Carried a rescued Sect NPC pre-run blessing
   */
  public hasSecretFloorResonance(): boolean {
    if (this.runMode !== "standard" && this.runMode !== "daily") {
      return false;
    }
    const ownsDaoFruit = this.ownedPassiveItems.some(
      (it) =>
        it.id === "item_dao_fruit_floor1" ||
        it.id === "item_dao_fruit_floor2" ||
        it.id === "item_dao_fruit_floor3",
    );
    const flawlessFloor3 =
      !this.isSecretFloor &&
      this.floorNumber === this.standardFloorCount &&
      this.bossDefeated &&
      this.flawlessBoss;
    const hasSynergy =
      this.synergyEngine.toBadges().length >= 1 || this.activatedSynergyIdsThisRun.size >= 1;
    const hasNpcBlessing = this.carriedNpcBlessingId !== null;
    return ownsDaoFruit || flawlessFloor3 || hasSynergy || hasNpcBlessing;
  }

  public get seed(): number {
    return this.layout.seed;
  }

  public get tick(): number {
    return this.tickCounter;
  }

  public get currentRoom(): RoomRuntimeState {
    return this.rooms.get(this.currentRoomId)!;
  }

  public get room(): RoomWorld {
    return this.currentRoom.world;
  }

  public get tableSystem(): TableSystem {
    return this.currentRoom.tableSystem;
  }

  public get terrainSystem(): TerrainSystem {
    return this.currentRoom.terrainSystem;
  }

  public get hasFireCrow(): boolean {
    return (
      this.characterConfig.id === "char_fire_talisman" ||
      this.ownedPassiveItems.some(
        (it) =>
          it.id === "item_fire_crow_familiar" ||
          it.synergyTags.includes("familiar_fire_crow") ||
          it.synergyTags.includes("fire_crow"),
      ) ||
      this.activeItemSystem.allEquippedItems.some(
        (it) => it.id === "item_fire_crow_seal" || it.synergyTags.includes("fire_crow"),
      )
    );
  }

  public get spikesExtended(): boolean {
    return this.spikeCycleMs % 2700 >= 1600;
  }

  public get currentBannerText(): string | null {
    return this.bannerText;
  }

  public selectHubCharacter(characterId: string): boolean {
    const cfg = this.bundle.characters.get(characterId);
    if (!cfg) {
      return false;
    }
    if (!this.metaManager.selectCharacter(characterId, this.bundle)) {
      this.setBanner(`「${cfg.name}」尚未解锁，请先在道源阁消耗道源解锁`, 2200);
      return false;
    }
    this.characterConfig = cfg;
    this.emitAudioEvent({ type: "ui_click" });
    this.setBanner(`已选定修士：${cfg.name}（${cfg.sectTitle}）`, 1800);
    return true;
  }

  public purchaseMetaUnlock(unlockId: string): boolean {
    const res = this.metaManager.purchaseUnlock(unlockId);
    if (!res.ok) {
      if (res.reason === "insufficient_essence") {
        this.setBanner("道源不足，击败妖傀与镇殿妖尊可获道源", 2000);
      } else if (res.reason === "already_unlocked") {
        this.setBanner("该词条已解锁", 1600);
      }
      return false;
    }
    this.emitAudioEvent({ type: "chest_open" });
    this.setBanner(`宗门解锁成功：「${res.unlock?.name ?? unlockId}」`, 2200);
    return true;
  }

  public selectRunMode(mode: RunMode): boolean {
    if (mode === "training") {
      return this.startTrainingRange();
    }
    if (mode !== "standard" && mode !== "endless" && mode !== "daily") {
      return false;
    }
    this.runMode = mode;
    this.lastCombatRunMode = mode;
    this.dailySeed = computeDailySeed(this.dailyDateKey);
    this.emitAudioEvent({ type: "ui_click" });
    const modeLabel =
      mode === "endless"
        ? "无尽镇魔塔 · 无限循环与双尊试炼"
        : mode === "daily"
          ? `每日天劫试炼 · ${this.dailyDateKey}`
          : "三界秘境 · 标准三重飞升";
    this.setBanner(`已切换出征模式：${modeLabel}`, 2000);
    return true;
  }

  public setGamepadConnected(connected: boolean): void {
    this.gamepadConnected = Boolean(connected);
  }

  public selectNpcBlessing(blessingId: string | null): boolean {
    const ok = this.metaManager.selectNpcBlessing(blessingId, this.bundle.encounters.hubNpcs);
    if (!ok) {
      this.setBanner("尚未解救该宗门修士，请于秘境奇遇中解救入驻", 2200);
      return false;
    }
    const active = this.metaManager.getSelectedNpcBlessing(this.bundle.encounters.hubNpcs);
    this.emitAudioEvent({ type: "ui_click" });
    if (active) {
      this.setBanner(`已启用局前免费赐福：【${active.blessingName}】(${active.npcName})`, 2200);
    } else {
      this.setBanner("已取消局前 NPC 赐福", 1800);
    }
    return true;
  }

  public unlockHubPet(petId: string): boolean {
    const res = this.metaManager.unlockPet(petId, this.bundle.pets, this.bundle.achievements);
    if (!res.ok) {
      if (res.reason === "insufficient_essence") {
        this.setBanner("道源不足，击败妖傀与镇殿妖尊可获永久道源", 2000);
      } else if (res.reason === "already_unlocked") {
        this.setBanner("该五行灵宠已领养解锁", 1600);
      }
      return false;
    }
    this.emitAudioEvent({ type: "chest_open" });
    this.setBanner(`灵宠领养成功！「${res.pet?.name ?? petId}」已入洞府灵兽阁`, 2400);
    this.handleUnlockedAchievements(res.unlockedAchievements);
    return true;
  }

  public selectHubPet(petId: string | null): boolean {
    const ok = this.metaManager.selectPet(petId, this.bundle.pets);
    if (!ok) {
      const target = this.bundle.pets.pets.find((p) => p.id === petId);
      this.setBanner(
        `「${target?.name ?? petId ?? "灵宠"}」尚未领养，请先消耗道源解锁`,
        2200,
      );
      return false;
    }
    this.emitAudioEvent({ type: "ui_click" });
    if (petId === null) {
      this.setBanner("已取消随行灵宠", 1800);
    } else {
      const target = this.bundle.pets.pets.find((p) => p.id === petId);
      this.setBanner(`已选定随行灵宠：「${target?.name ?? petId}」`, 2000);
    }
    return true;
  }

  public claimAchievement(achievementId: string): boolean {
    const res = this.metaManager.claimAchievement(achievementId, this.bundle.achievements);
    if (!res.ok) {
      if (res.reason === "already_claimed") {
        this.setBanner("该成就道源奖励已领取", 1800);
      } else if (res.reason === "not_unlocked") {
        this.setBanner("该修仙成就尚未达成", 1800);
      }
      return false;
    }
    this.emitAudioEvent({ type: "chest_open" });
    this.setBanner(
      `领取成就【${res.achievement?.name ?? achievementId}】永久道源 +${res.rewardDaoEssence}`,
      2600,
    );
    return true;
  }

  /**
   * Starts the independent safe Sect Training Range (`RunMode = 'training'`) with the immortal
   * WuXing Star Dummy, 3-second sliding-window DPS tracker, and infinite-reserve weapon switching.
   */
  public startTrainingRange(): boolean {
    const selectedId = this.metaManager.selectedCharacterId;
    const cfg = this.bundle.characters.get(selectedId);
    if (cfg && this.metaManager.isTargetUnlocked("character", cfg.id)) {
      this.characterConfig = cfg;
    }
    if (this.runMode !== "training") {
      this.lastCombatRunMode = this.runMode;
    }
    this.runMode = "training";
    this.initializeRun(this.runSeed, { enterHub: false });
    this.setBanner("宗门演武场 · 五行星辰木桩已就位（无限备弹 · 实时测 DPS）", 2600);
    return true;
  }

  public resetTrainingDps(): boolean {
    if (this.runMode !== "training") {
      return false;
    }
    this.trainingDpsTracker.reset();
    this.setBanner("演武秒伤统计已重置", 1400);
    return true;
  }

  public cycleTrainingDummyElement(): ElementType | null {
    if (this.runMode !== "training") {
      return null;
    }
    const nextElem = this.trainingDpsTracker.cycleDummyElement();
    if (this.trainingDummy) {
      this.trainingDummy.configureTrainingElement(nextElem);
      const ringColor =
        nextElem !== "none" ? WUXING_PALETTE[nextElem].mark : "#CBD5E1";
      this.gameFeel.spawnShockwave(
        this.trainingDummy.x,
        this.trainingDummy.y,
        36,
        ringColor,
        220,
      );
    }
    const label = nextElem === "none" ? "无属性" : `${WUXING_PALETTE[nextElem].label}行（含可再生护盾）`;
    this.setBanner(`木桩五行已切换为：【${label}】`, 1800);
    return nextElem;
  }

  public equipTrainingWeapon(weaponId: string): boolean {
    if (this.runMode !== "training") {
      return false;
    }
    const wpn = this.bundle.weapons.get(weaponId);
    if (!wpn || !this.metaManager.isTargetUnlocked("weapon", wpn.id)) {
      return false;
    }
    const prevElem = this.weaponSystem.activeSlot.config.element;
    const prevId = this.weaponSystem.activeSlot.config.id;
    const switched = this.weaponSystem.equipOrSwitchWeapon(wpn);
    if (switched || prevId !== wpn.id) {
      const nextElem = this.weaponSystem.activeSlot.config.element;
      this.recordCodexAndNotify("weapon", wpn.id);
      this.syncPetSynergy();
      if (!this.tryTriggerGenerationOnSwitch(prevElem, nextElem)) {
        this.emitAudioEvent({ type: "ui_click" });
      }
      this.setBanner(`演武换装法器：「${wpn.name}」（无限备弹）`, 1800);
      return true;
    }
    return false;
  }

  private buildTrainingWeaponOptions(): TrainingWeaponOption[] {
    const activeId = this.weaponSystem.activeSlot.config.id;
    const options: TrainingWeaponOption[] = [];
    for (const wpn of this.bundle.weapons.values()) {
      if (!this.metaManager.isTargetUnlocked("weapon", wpn.id)) {
        continue;
      }
      options.push({
        id: wpn.id,
        name: wpn.name,
        element: wpn.element,
        active: wpn.id === activeId,
      });
    }
    return options;
  }

  private handleUnlockedAchievements(unlocked: readonly AchievementEntryConfig[]): void {
    if (unlocked.length === 0) {
      return;
    }
    for (const ach of unlocked) {
      this.emitAudioEvent({ type: "achievement_unlock", achievementId: ach.id });
    }
    const latest = unlocked[unlocked.length - 1]!;
    const achBanner = `成就达成【${latest.name}】· 大厅可领道源 +${latest.rewardDaoEssence}`;
    if (
      this.bannerText &&
      this.bannerRemainingMs > 1200 &&
      !this.bannerText.includes("成就达成")
    ) {
      this.setBanner(
        `${this.bannerText} ｜ ${achBanner}`,
        Math.max(3200, this.bannerRemainingMs),
      );
    } else {
      this.setBanner(achBanner, 3200);
    }
  }

  private recordCodexAndNotify(
    category: CodexCategory,
    entityId: string,
    increment = 1,
  ): void {
    const res = this.metaManager.recordCodexDiscovery(
      category,
      entityId,
      increment,
      this.bundle.achievements,
    );
    this.handleUnlockedAchievements(res.unlockedAchievements);
  }

  private incrementAchievementAndNotify(metricKey: string, delta = 1): void {
    const newly = this.metaManager.incrementAchievementMetric(
      metricKey,
      delta,
      this.bundle.achievements,
    );
    this.handleUnlockedAchievements(newly);
  }

  private setMaxAchievementAndNotify(metricKey: string, value: number): void {
    const newly = this.metaManager.setMaxAchievementMetric(
      metricKey,
      value,
      this.bundle.achievements,
    );
    this.handleUnlockedAchievements(newly);
  }

  private recordTrainingDamage(enemy: EnemyEntity, damage: number): void {
    if (this.runMode !== "training" || !enemy.isImmortal || damage <= 0) {
      return;
    }
    this.trainingDpsTracker.recordDamage(damage);
    const peakInt = Math.round(this.trainingDpsTracker.peakDps);
    if (peakInt > 0) {
      this.setMaxAchievementAndNotify("training_peak_dps", peakInt);
    }
  }

  public getDailyAnomaliesPreview(): TowerAnomalySnapshot[] {
    if (this.overrideAnomalies && this.runMode === "daily") {
      return this.overrideAnomalies.map(toTowerAnomalySnapshot);
    }
    return resolveAnomaliesForFloor({
      runMode: "daily",
      floorNumber: 1,
      runSeed: this.dailySeed,
      dailySeed: this.dailySeed,
      config: this.bundle.towerAnomalies,
    }).map(toTowerAnomalySnapshot);
  }

  public startRunFromHub(newSeed?: number | string): boolean {
    const selectedId = this.metaManager.selectedCharacterId;
    const cfg = this.bundle.characters.get(selectedId);
    if (!cfg || !this.metaManager.isTargetUnlocked("character", cfg.id)) {
      return false;
    }
    this.characterConfig = cfg;
    if (this.runMode === "daily") {
      this.dailySeed = computeDailySeed(this.dailyDateKey);
      this.runSeed = this.dailySeed;
    } else if (newSeed !== undefined) {
      this.runSeed = newSeed;
    }
    this.metaManager.recordRunStart();
    this.initializeRun(this.runSeed, { enterHub: false });
    return true;
  }

  public returnToHub(): number {
    const wasTraining = this.runMode === "training";
    const earned = wasTraining ? 0 : this.settleCurrentRunRewards();
    if (!wasTraining && this.runMode === "endless") {
      this.metaManager.recordEndlessFloorReached(this.floorNumber);
    }
    if (wasTraining) {
      this.runMode = this.lastCombatRunMode;
    }
    this.projectilePool.clearAll();
    this.enemySystem.clear();
    this.trainingDummy = null;
    this.activeHazardZones.length = 0;
    this.slowFields.length = 0;
    this.frostClones.length = 0;
    this.pendingThunderStrikes.length = 0;
    this.activeLightningVfx.length = 0;
    this.gameFeel.clear();
    this.dodgeRoll.reset();
    this.activeReactionBadges.length = 0;
    this.activeForgeStation = null;
    this.activeEncounterSession = null;
    this.gamePhase = "hub";
    this.emitAudioEvent({ type: "ui_click" });
    if (earned > 0) {
      this.setBanner(`回归宗门洞府 · 结算道源 +${earned}`, 2600);
    } else {
      this.setBanner("回归宗门洞府", 1800);
    }
    return earned;
  }

  public settleCurrentRunRewards(): number {
    if (this.runMode === "training") {
      return 0;
    }
    const unsettledRooms = Math.max(0, this.roomsCleared - this.settledRoomsCleared);
    const hasUnsettledBoss = this.bossDefeated && !this.settledBossFloors.has(this.floorNumber);
    if (unsettledRooms === 0 && !hasUnsettledBoss) {
      this.metaManager.recordFloorReached(this.floorNumber);
      return 0;
    }

    this.settledRoomsCleared = this.roomsCleared;
    if (hasUnsettledBoss) {
      this.settledBossFloors.add(this.floorNumber);
    }

    const earned = this.metaManager.settleRunRewards({
      floor: this.floorNumber,
      roomsCleared: unsettledRooms,
      bossDefeated: hasUnsettledBoss,
      flawlessBoss: hasUnsettledBoss && this.flawlessBoss,
      curseLevel: this.curseLevel,
      bossDropEssenceOverride: hasUnsettledBoss ? this.currentFloorTheme.bossDropEssence : undefined,
    });
    this.lastSettledDaoEssence += earned;
    return earned;
  }

  /**
   * Grants in-run cultivation EXP, automatically pausing into `gamePhase = 'breakthrough'`
   * when the next realm threshold is reached.
   */
  public grantCultivationExp(amount: number): boolean {
    if (amount <= 0 || this.player.dead) {
      return false;
    }
    const scaledExp = Math.max(1, Math.round(amount * this.anomalyModifiers.expGainMultiplier));
    const res = this.cultivationSystem.addExp(scaledExp);
    const petEvolved = this.grantPetExp(scaledExp, res.enteredBreakthrough);
    if (res.enteredBreakthrough && res.breakthrough) {
      this.gamePhase = "breakthrough";
      this.player.recoilVx = 0;
      this.player.recoilVy = 0;
      this.setBanner(
        `灵气盈满 · 突破至【${res.breakthrough.targetRealmName}】！请选择本命心法`,
        3200,
      );
      return true;
    }
    if (res.autoPromotedRealms.length > 0 && !petEvolved) {
      const top = res.autoPromotedRealms[res.autoPromotedRealms.length - 1]!;
      this.emitAudioEvent({ type: "breakthrough" });
      this.setBanner(`境界圆满突破至【${top.name}】！`, 2600);
    }
    return false;
  }

  /**
   * Grants EXP directly to the active companion pet (shared with combat/room-clear EXP or `?petExp=`),
   * triggering Stage 2 (灵兽) and Stage 3 (圣兽) evolution banners, SFX, VFX, and `pet_evolutions` achievement.
   */
  public grantPetExp(amount: number, suppressBanner = false): boolean {
    if (amount <= 0 || !this.petSystem?.activePet) {
      return false;
    }
    const pet = this.petSystem.activePet;
    const res = this.petSystem.addExp(amount);
    if (res.evolvedStages.length === 0) {
      return false;
    }

    this.emitAudioEvent({
      type: "pet_evolve",
      petId: pet.id,
      stage: res.newStage,
    });
    const elemPal = WUXING_PALETTE[pet.element];
    this.gameFeel.spawnShockwave(this.petSystem.x, this.petSystem.y, 44 + res.newStage * 12, "#F5D042", 340);
    this.gameFeel.spawnShockwave(this.petSystem.x, this.petSystem.y, 28 + res.newStage * 10, elemPal.outline, 260);
    this.gameFeel.spawnFloatingText({
      x: this.petSystem.x,
      y: this.petSystem.y - 14,
      text: `${res.newStageName ?? pet.name} 进化!`,
      kind: "crit",
      color: "#F5D042",
      durationMs: 1100,
      rng: () => this.rng.next(),
    });

    if (res.reachedSaintStage) {
      this.incrementAchievementAndNotify("pet_evolutions", 1);
    }

    if (!suppressBanner) {
      if (res.reachedSaintStage) {
        this.setBanner(
          `灵宠登圣！【${pet.name}】进化至三阶圣兽「${res.newStageName ?? pet.name}」！`,
          3400,
        );
      } else {
        this.setBanner(
          `灵宠进化！【${pet.name}】晋升二阶灵兽「${res.newStageName ?? pet.name}」！`,
          2800,
        );
      }
    }
    return true;
  }

  private syncPetSynergy(): boolean {
    if (!this.petSystem) {
      return false;
    }
    return this.petSystem.updateSynergy({
      spiritRoot: this.characterConfig.spiritRoot,
      secondarySpiritRoot: this.characterConfig.secondarySpiritRoot,
      activeWeaponElement: this.weaponSystem.activeSlot.config.element,
    });
  }

  /**
   * Handles player selection of a breakthrough cultivation art (via UI click or keys 1/2/3).
   * Immediately applies art effects, plays breakthrough SFX, and either queues the next
   * overflow breakthrough or resumes `'playing'`.
   */
  public selectBreakthroughArt(artId: string): boolean {
    if (this.gamePhase !== "breakthrough") {
      return false;
    }
    const res = this.cultivationSystem.selectArt(artId);
    if (!res.ok || !res.selectedArt || !res.promotedRealm) {
      return false;
    }

    this.applyImmediateCultivationHpBonus(res.immediateMaxHpBonus);
    this.syncCultivationDerivedSystems();
    this.recordCodexAndNotify("art", res.selectedArt.id);
    this.setMaxAchievementAndNotify("max_realm_reached_level", res.promotedRealm.level);

    this.emitAudioEvent({ type: "breakthrough" });
    this.gameFeel.spawnShockwave(this.player.x, this.player.y, 88, "#F5D042", 320);
    this.gameFeel.spawnShockwave(this.player.x, this.player.y, 56, "#38BDF8", 240);

    if (res.hasMoreBreakthroughs && res.nextBreakthrough) {
      this.gamePhase = "breakthrough";
      this.setBanner(
        `领悟「${res.selectedArt.name}」· 连续突破至【${res.nextBreakthrough.targetRealmName}】！`,
        3000,
      );
    } else {
      this.gamePhase = "playing";
      this.setBanner(
        `破境成功【${res.promotedRealm.name}】！领悟心法「${res.selectedArt.name}」`,
        2800,
      );
    }

    return true;
  }

  /**
   * Directly grants a cultivation art stack (useful for deterministic unit tests & debug).
   */
  public grantCultivationArtDirectly(artId: string): boolean {
    const res = this.cultivationSystem.grantArtDirectly(artId);
    if (!res.ok) {
      return false;
    }
    this.applyImmediateCultivationHpBonus(res.immediateMaxHpBonus);
    this.syncCultivationDerivedSystems();
    this.recordCodexAndNotify("art", artId);
    return true;
  }

  /**
   * Advances seamlessly to the next floor while preserving 100% of player stats, weapons,
   * forge infusions/affixes/ammo caps, items, synergies, curse, cultivation progress & acquired arts,
   * and refilling Blanks up to the new floor's `minBlanksPerFloor`.
   */
  public advanceToNextFloor(): boolean {
    if (this.runMode !== "endless" && (this.isSecretFloor || this.floorNumber >= this.standardFloorCount)) {
      return false;
    }
    return this.transitionToFloor(this.floorNumber + 1, false);
  }

  /**
   * Transitions seamlessly through the purple-gold Chaos Rift (`chaos_rift`) into
   * Secret Floor 4「太初混沌渊」(`floor_4_taichu_chaos`) while preserving the complete run build.
   */
  public enterSecretFloor4(): boolean {
    if (this.runMode !== "standard" && this.runMode !== "daily") {
      return false;
    }
    return this.transitionToFloor(4, true);
  }

  /**
   * Debug/test helper to jump directly to a specific floor while inheriting run state.
   */
  public jumpToFloor(targetFloor: number): boolean {
    const requested = Math.max(1, Math.floor(targetFloor));
    if (this.runMode === "endless") {
      return this.transitionToFloor(requested, false);
    }
    if (requested >= 4) {
      return this.transitionToFloor(4, true);
    }
    const clamped = Math.min(this.standardFloorCount, requested);
    return this.transitionToFloor(clamped, false);
  }

  private getRoomTemplatesForCurrentFloor(): ReadonlyMap<string, RoomTemplateConfig> {
    if (!this.isSecretFloor || this.bundle.rooms.has(V12_S2_FALLBACK_BOSS_ROOM.id)) {
      return this.bundle.rooms;
    }
    const augmented = new Map<string, RoomTemplateConfig>(this.bundle.rooms);
    augmented.set(V12_S2_FALLBACK_BOSS_ROOM.id, V12_S2_FALLBACK_BOSS_ROOM);
    return augmented;
  }

  private transitionToFloor(targetFloor: number, secretFloor = false): boolean {
    this.floorNumber = targetFloor;
    this.isSecretFloor = secretFloor && this.runMode !== "endless";
    if (this.isSecretFloor) {
      this.secretFloorEntered = true;
    }
    this.currentFloorTheme = this.resolveFloorTheme(this.floorNumber, this.isSecretFloor);
    this.refreshFloorAnomalies();
    if (this.runMode === "endless") {
      this.metaManager.recordEndlessFloorReached(this.floorNumber);
      this.setMaxAchievementAndNotify("endless_best_floor", this.floorNumber);
    } else {
      this.metaManager.recordFloorReached(this.floorNumber);
    }

    this.projectilePool.clearAll();
    this.enemySystem.clear();
    this.activeHazardZones.length = 0;
    this.slowFields.length = 0;
    this.frostClones.length = 0;
    this.pendingThunderStrikes.length = 0;
    this.activeLightningVfx.length = 0;
    this.gameFeel.clear();
    this.dodgeRoll.reset();
    this.activeReactionBadges.length = 0;
    this.activeForgeStation = null;
    this.activeEncounterSession = null;
    this.blankCooldownRemainingMs = 0;
    this.isCurrentFloorDoubleBoss = false;

    // Reset per-floor boss tracking (each floor tracks flawless independently)
    this.bossDefeated = false;
    this.flawlessBoss = false;

    // Replenish Blanks up to floor minimum + synergy floor-start bonus + anomaly negative cooldown bonus
    const anomalyExtraBlanks =
      this.anomalyModifiers.blankCooldownBonusSec < 0
        ? Math.max(1, Math.round(-this.anomalyModifiers.blankCooldownBonusSec))
        : 0;
    const floorMinBlanks =
      Math.max(
        this.characterConfig.stats.minBlanksPerFloor,
        this.currentFloorTheme.minBlanksPerFloor,
      ) +
      this.synergyEngine.effects.extraBlankOnFloorStart +
      anomalyExtraBlanks;
    this.blankSystem.refillForNewFloor(floorMinBlanks);

    // Build deterministic layout for the new floor
    const derivedSeed = ((this.layout.seed ^ Math.imul(this.floorNumber, 0x9e3779b1)) >>> 0) || this.floorNumber;
    this.layout = generateFloorLayout(derivedSeed, this.getRoomTemplatesForCurrentFloor(), {
      floorNumber: this.floorNumber,
      combatRoomCount: this.currentFloorTheme.combatRoomCount,
      roomTemplateTags: this.currentFloorTheme.roomTemplateTags,
    });
    this.rooms = new Map<string, RoomRuntimeState>();
    for (const node of this.layout.rooms.values()) {
      this.rooms.set(node.id, this.buildRoomRuntimeState(node));
    }

    this.gamePhase = "playing";
    this.enterRoom(this.layout.startRoomId);
    this.emitAudioEvent({ type: "floor_transition", floorNumber: this.floorNumber });
    const anomalySuffix =
      this.activeAnomalies.length > 0
        ? ` · 异象【${this.activeAnomalies.map((a) => a.name).join(" / ")}】`
        : "";
    const floorPrefix = this.isSecretFloor
      ? `隐藏第${toChineseFloorNumeral(this.floorNumber)}重`
      : `第${toChineseFloorNumeral(this.floorNumber)}重`;
    this.setBanner(
      `${floorPrefix} · ${this.currentFloorTheme.name}${anomalySuffix}`,
      3400,
    );
    return true;
  }

  private refreshFloorAnomalies(): void {
    if (this.overrideAnomalies) {
      this.activeAnomalies = [...this.overrideAnomalies];
    } else {
      const numericSeed = this.rng ? this.rng.seed : computeDailySeed(this.dailyDateKey);
      this.activeAnomalies = resolveAnomaliesForFloor({
        runMode: this.runMode,
        floorNumber: this.floorNumber,
        runSeed: numericSeed,
        dailySeed: this.dailySeed,
        config: this.bundle.towerAnomalies,
      });
    }
    this.anomalyModifiers = aggregateTowerAnomalyModifiers(this.activeAnomalies);
    for (const anom of this.activeAnomalies) {
      this.recordCodexAndNotify("anomaly", anom.id);
    }
    this.recomputeCurseLevel();
  }

  private recordModeRunEnd(cleared: boolean): void {
    if (this.runMode === "endless") {
      this.metaManager.recordEndlessFloorReached(this.floorNumber);
      return;
    }
    if (this.runMode === "daily" && !this.dailyRecordSettled) {
      this.dailyRecordSettled = true;
      this.metaManager.recordDailyRunResult({
        dateKey: this.dailyDateKey,
        characterId: this.characterConfig.id,
        floorReached: this.floorNumber,
        enemiesDefeated: this.enemiesDefeated,
        elapsedSec: Math.round(this.elapsedSec * 10) / 10,
        cleared,
      });
    }
  }

  private applyImmediateCultivationHpBonus(halfHeartDelta: number): void {
    if (halfHeartDelta <= 0) {
      return;
    }
    if (this.characterConfig.stats.armorOnly) {
      this.player.armor += Math.max(1, Math.ceil(halfHeartDelta / 2));
      return;
    }
    this.player.maxHalfHearts = Math.max(2, this.player.maxHalfHearts + halfHeartDelta);
    this.player.halfHearts = Math.min(
      this.player.maxHalfHearts,
      this.player.halfHearts + halfHeartDelta,
    );
  }

  private syncCultivationDerivedSystems(): void {
    const synDodgeRed = this.synergyEngine?.effects.dodgeCooldownReductionRatio ?? 0;
    const cultDodgeRed = this.cultivationSystem?.effects.dodgeCooldownReduction ?? 0;
    this.dodgeRoll.setCooldownReductionRatio(Math.min(0.6, synDodgeRed + cultDodgeRed));
    this.dodgeRoll.setRecoveryReductionRatio(Math.min(0.6, cultDodgeRed));
  }

  private getStandardFloors(): FloorThemeEntryConfig[] {
    const sorted = [...this.bundle.floors.floors].sort((a, b) => a.floorIndex - b.floorIndex);
    const nonSecret = sorted.filter((f) => !f.isSecretFloor);
    return nonSecret.length > 0 ? nonSecret : sorted;
  }

  private resolveSecretFloorTheme(): FloorThemeEntryConfig {
    const found = this.bundle.floors.floors.find(
      (f) => f.isSecretFloor === true || f.floorIndex === 4 || f.id === "floor_4_taichu_chaos",
    );
    return found ?? V12_S2_FALLBACK_SECRET_FLOOR;
  }

  private resolveFloorTheme(floorIndex: number, secret = false): FloorThemeEntryConfig {
    if (secret && this.runMode !== "endless") {
      return this.resolveSecretFloorTheme();
    }
    const standardFloors = this.getStandardFloors();
    const themeIdx =
      this.runMode === "endless"
        ? resolveEndlessFloorScaling(floorIndex, standardFloors.length, this.bundle.towerAnomalies).themeFloorIndex
        : Math.max(1, Math.min(standardFloors.length, floorIndex));
    const exact = standardFloors.find((f) => f.floorIndex === themeIdx);
    if (exact) {
      return exact;
    }
    const clampedIdx = Math.max(0, Math.min(standardFloors.length - 1, themeIdx - 1));
    return standardFloors[clampedIdx]!;
  }

  private resolveEnemyConfig(enemyId: string): EnemyConfig | undefined {
    return (
      this.bundle.enemies.get(enemyId) ??
      V11_FALLBACK_BOSS_BY_ID.get(enemyId) ??
      V12_S2_FALLBACK_BOSS_BY_ID.get(enemyId)
    );
  }

  private resolveItemConfig(itemId: string): ItemConfig | undefined {
    return (
      this.bundle.items.get(itemId) ??
      V11_FALLBACK_ITEM_BY_ID.get(itemId) ??
      V12_S2_FALLBACK_ITEM_BY_ID.get(itemId)
    );
  }

  private resolveWeaponConfig(weaponId: string): WeaponConfig | undefined {
    return this.bundle.weapons.get(weaponId) ?? V13_FALLBACK_GOD_WEAPON_BY_ID.get(weaponId);
  }

  private resolveProjectileConfig(projectileId: string): ProjectileConfig | undefined {
    return (
      this.bundle.projectiles.get(projectileId) ??
      V13_FALLBACK_GOD_PROJECTILE_BY_ID.get(projectileId)
    );
  }

  public addCurseLevel(delta: number): number {
    this.baseCurseLevel = Math.max(0, this.baseCurseLevel + delta);
    this.recomputeCurseLevel();
    return this.curseLevel;
  }

  public registerSprites(renderer: IRenderer): void {
    for (const manifest of this.bundle.sprites.values()) {
      renderer.registerSpriteManifest(manifest);
    }
  }

  public setPaused(paused: boolean): void {
    if (
      this.gamePhase === "victory" ||
      this.gamePhase === "gameover" ||
      this.gamePhase === "hub" ||
      this.gamePhase === "breakthrough" ||
      this.gamePhase === "forge" ||
      this.gamePhase === "encounter"
    ) {
      return;
    }
    this.gamePhase = paused ? "paused" : "playing";
  }

  public togglePause(): void {
    if (this.gamePhase === "playing") {
      this.gamePhase = "paused";
    } else if (this.gamePhase === "paused") {
      this.gamePhase = "playing";
    }
  }

  public toggleDebugOverlay(): void {
    this.debugOverlayEnabled = !this.debugOverlayEnabled;
  }

  public selectWeaponSlot(slotIndex: number): boolean {
    if (
      this.gamePhase === "breakthrough" ||
      this.gamePhase === "forge" ||
      this.gamePhase === "encounter"
    ) {
      return false;
    }
    const prevElem = this.weaponSystem.activeSlot.config.element;
    const changed = this.weaponSystem.switchToSlot(slotIndex);
    if (changed) {
      this.syncPetSynergy();
      const nextElem = this.weaponSystem.activeSlot.config.element;
      const triggeredGen = this.tryTriggerGenerationOnSwitch(prevElem, nextElem);
      if (!triggeredGen) {
        this.emitAudioEvent({ type: "ui_click" });
      }
    }
    return changed;
  }

  /**
   * Opens the Nine-Heavens Spirit Forge (九霄炼器炉) workshop overlay, pausing combat.
   */
  public openForgeWorkshop(stationOrId?: SpiritForgeStationRuntime | string): boolean {
    if (this.gamePhase !== "playing") {
      return false;
    }
    let station: SpiritForgeStationRuntime | null = null;
    if (typeof stationOrId === "string") {
      station = this.currentRoom.forges.find((f) => f.id === stationOrId) ?? null;
    } else if (stationOrId) {
      station = stationOrId;
    } else {
      station = this.currentRoom.forges[0] ?? null;
    }
    if (!station) {
      return false;
    }
    this.activeForgeStation = station;
    this.spiritForgeSystem.ensureStationOffers(
      station,
      this.weaponSystem.activeSlot.config,
      () => this.rng.next(),
    );
    this.gamePhase = "forge";
    this.player.recoilVx = 0;
    this.player.recoilVy = 0;
    this.emitAudioEvent({ type: "ui_click" });
    this.setBanner(`九霄炼器炉 · 淬炼「${this.weaponSystem.activeSlot.config.name}」`, 2400);
    return true;
  }

  public selectForgeOption(optionId: string): boolean {
    if (this.gamePhase !== "forge" || !this.activeForgeStation) {
      return false;
    }
    const activeWeapon = this.weaponSystem.activeSlot.config;
    const priceMult = this.getEffectiveForgePriceMultiplier();
    const res = this.spiritForgeSystem.selectOption(
      this.activeForgeStation,
      optionId,
      activeWeapon,
      this.coins,
      priceMult,
      () => this.rng.next(),
    );
    if (!res.ok) {
      if (res.reason === "insufficient_coins") {
        this.setBanner("灵石不足，无法进行此项淬炼", 1800);
      } else if (res.reason === "max_stacks_reached") {
        this.setBanner("该法器词条已达铭刻上限", 1800);
      }
      return false;
    }

    this.coins = Math.max(0, this.coins - res.costSpent);
    if (res.capacityChanged) {
      this.syncWeaponForgeCapacity(activeWeapon.id, res.refillFullAmmo);
    }
    this.incrementAchievementAndNotify("forge_enhancements_total", 1);
    this.emitAudioEvent({ type: "forge_temper", kind: res.kind! });
    this.gameFeel.spawnShockwave(
      this.activeForgeStation.x,
      this.activeForgeStation.y,
      58,
      "#F5D042",
      260,
    );
    if (res.kind === "infuse_orb" && res.infusedElement) {
      const elLabel = WUXING_PALETTE[res.infusedElement].label;
      this.setBanner(
        `灵珠灌注成功！「${activeWeapon.name}」铭刻【${elLabel}】副印记 (-${res.costSpent} 灵石)`,
        2600,
      );
    } else if (res.kind === "expand_ammo") {
      this.setBanner(
        `灵能拓容成功！「${activeWeapon.name}」备弹上限提升并已回满 (-${res.costSpent} 灵石)`,
        2400,
      );
    } else {
      this.setBanner(
        `淬炼铭刻「${res.optionName ?? optionId}」至「${activeWeapon.name}」(-${res.costSpent} 灵石)`,
        2400,
      );
    }
    return true;
  }

  public rerollForgeOptions(): boolean {
    if (this.gamePhase !== "forge" || !this.activeForgeStation) {
      return false;
    }
    const activeWeapon = this.weaponSystem.activeSlot.config;
    const priceMult = this.getEffectiveForgePriceMultiplier();
    const res = this.spiritForgeSystem.rerollStation(
      this.activeForgeStation,
      activeWeapon,
      this.coins,
      priceMult,
      () => this.rng.next(),
    );
    if (!res.ok) {
      this.setBanner("灵石不足，无法刷新炉火选项", 1800);
      return false;
    }
    this.coins = Math.max(0, this.coins - res.costSpent);
    this.emitAudioEvent({ type: "forge_temper", kind: "reroll" });
    this.setBanner(`重燃炉火！已刷新炼器选项 (-${res.costSpent} 灵石)`, 2000);
    return true;
  }

  /**
   * Executes a Nine-Heavens Spirit Forge dual-weapon fusion into a Gold Dual-Element God Weapon
   * (`docs/v1.3-contract.md` §2): consumes both ingredient weapons and spirit stones, inherits highest
   * tempering affixes, applies innate `secondaryElement`, equips the new God Weapon, updates Codex,
   * and increments `god_weapons_fused` achievement progress.
   */
  public fuseWeaponAtForge(recipeId: string): boolean {
    if (this.gamePhase !== "forge" || !this.activeForgeStation) {
      return false;
    }
    const recipe = this.spiritForgeSystem.findFusionRecipe(recipeId);
    if (!recipe) {
      return false;
    }

    const [ing0Id, ing1Id] = recipe.ingredientWeaponIds;
    if (!this.weaponSystem.hasWeapon(ing0Id) || !this.weaponSystem.hasWeapon(ing1Id)) {
      this.setBanner("材料法器不足，无法融合此绝世神兵", 2000);
      return false;
    }

    const priceMult = this.getEffectiveForgePriceMultiplier();
    const costCoins = this.spiritForgeSystem.computeOptionCost(recipe.costCoins, priceMult);
    if (this.coins < costCoins) {
      this.setBanner(`灵石不足（需 ${costCoins} 灵石），无法熔炼绝世神兵`, 2000);
      return false;
    }

    const resultWeapon = this.resolveWeaponConfig(recipe.resultWeaponId);
    if (!resultWeapon) {
      return false;
    }
    const resultProjectile = this.resolveProjectileConfig(resultWeapon.projectileId);

    this.coins = Math.max(0, this.coins - costCoins);

    // Inherit tempering affixes & assign innate secondary WuXing element before equipping
    const inherited = this.spiritForgeSystem.inheritFusionBuild(recipe, resultWeapon);

    const replaced = this.weaponSystem.replaceWeaponsForFusion(
      [ing0Id, ing1Id],
      resultWeapon,
      resultProjectile,
    );
    if (!replaced.ok) {
      return false;
    }

    this.syncWeaponForgeCapacity(resultWeapon.id, true);
    this.spiritForgeSystem.ensureStationOffers(
      this.activeForgeStation,
      resultWeapon,
      () => this.rng.next(),
    );
    this.syncPetSynergy();
    this.recalculateSynergies(false);

    this.recordCodexAndNotify("weapon", resultWeapon.id);
    this.incrementAchievementAndNotify("god_weapons_fused", 1);

    this.emitAudioEvent({
      type: "god_weapon_fused",
      weaponId: resultWeapon.id,
      recipeId: recipe.id,
    });
    this.gameFeel.spawnShockwave(
      this.activeForgeStation.x,
      this.activeForgeStation.y,
      86,
      "#F5D042",
      360,
    );
    this.gameFeel.spawnShockwave(
      this.player.x,
      this.player.y,
      56,
      WUXING_PALETTE[inherited.secondaryElement].outline,
      280,
    );
    this.gameFeel.spawnFloatingText({
      x: this.player.x,
      y: this.player.y - 18,
      text: `神兵飞升·${resultWeapon.name}!`,
      kind: "crit",
      color: "#F5D042",
      durationMs: 1200,
      rng: () => this.rng.next(),
    });

    const pLabel = WUXING_PALETTE[recipe.primaryElement].label;
    const sLabel = WUXING_PALETTE[inherited.secondaryElement].label;
    const affixSuffix =
      inherited.inheritedAffixCount > 0
        ? ` · 继承 ${inherited.inheritedAffixCount} 层淬炼词条`
        : "";
    this.setBanner(
      `神兵飞升！「${resultWeapon.name}」出世（${pLabel}+${sLabel}双元素自反应${affixSuffix}）`,
      3600,
    );
    return true;
  }

  public closeForgeWorkshop(): boolean {
    if (this.gamePhase !== "forge") {
      return false;
    }
    this.activeForgeStation = null;
    this.gamePhase = "playing";
    this.emitAudioEvent({ type: "ui_click" });
    return true;
  }

  private getEncounterPlayerState(): EncounterPlayerState {
    return {
      coins: this.coins,
      keys: this.keys,
      blanks: this.blankSystem.blanks,
      halfHearts: this.player.halfHearts,
      maxHalfHearts: this.player.maxHalfHearts,
      armor: this.player.armor,
      armorOnly: Boolean(this.characterConfig.stats.armorOnly),
      curseLevel: this.curseLevel,
    };
  }

  /**
   * Opens the Encounter Choice overlay for an unused encounter shrine, pausing combat.
   */
  public openEncounter(shrineOrId?: EncounterShrineRuntime | string): boolean {
    if (this.gamePhase !== "playing") {
      return false;
    }
    let shrine: EncounterShrineRuntime | null = null;
    if (typeof shrineOrId === "string") {
      shrine =
        this.currentRoom.encounters.find(
          (e) => !e.used && (e.id === shrineOrId || e.encounterId === shrineOrId),
        ) ?? null;
    } else if (shrineOrId) {
      shrine = shrineOrId.used ? null : shrineOrId;
    } else {
      shrine = this.currentRoom.encounters.find((e) => !e.used) ?? null;
    }
    if (!shrine) {
      return false;
    }

    const encounter = this.encounterSystem.getEncounterById(shrine.encounterId);
    if (!encounter) {
      return false;
    }

    this.activeEncounterSession = {
      shrine,
      encounter,
      resolved: false,
      pendingAmbushCount: 0,
      pendingExpDelta: 0,
    };
    this.gamePhase = "encounter";
    this.player.recoilVx = 0;
    this.player.recoilVy = 0;
    this.emitAudioEvent({ type: "ui_click" });
    this.setBanner(`秘境奇遇 · 【${encounter.title}】`, 2400);
    return true;
  }

  public selectEncounterChoice(choiceId: string): boolean {
    if (this.gamePhase !== "encounter" || !this.activeEncounterSession) {
      return false;
    }
    const session = this.activeEncounterSession;
    if (session.resolved) {
      return false;
    }

    const res = this.encounterSystem.resolveChoice(
      session.encounter,
      choiceId,
      this.getEncounterPlayerState(),
    );
    if (!res.ok || !res.outcome || !res.cost || !res.effects) {
      if (res.disabledReason) {
        this.setBanner(res.disabledReason, 1800);
      }
      return false;
    }

    // 1. Deduct choice cost
    const cost = res.cost;
    if ((cost.coins ?? 0) > 0) {
      this.coins = Math.max(0, this.coins - (cost.coins ?? 0));
    }
    if ((cost.keys ?? 0) > 0) {
      this.keys = Math.max(0, this.keys - (cost.keys ?? 0));
    }
    if ((cost.blanks ?? 0) > 0) {
      this.blankSystem.adjustBlanks(-(cost.blanks ?? 0));
    }
    if ((cost.armor ?? 0) > 0) {
      this.player.armor = Math.max(0, this.player.armor - (cost.armor ?? 0));
    }
    if ((cost.hpHalfHearts ?? 0) > 0) {
      if (this.characterConfig.stats.armorOnly) {
        const armorNeed = Math.max(1, Math.ceil((cost.hpHalfHearts ?? 0) / 2));
        this.player.armor = Math.max(1, this.player.armor - armorNeed);
      } else {
        this.player.halfHearts = Math.max(1, this.player.halfHearts - (cost.hpHalfHearts ?? 0));
      }
    }
    if ((cost.maxHpHalfHearts ?? 0) > 0) {
      if (this.characterConfig.stats.armorOnly) {
        const armorNeed = Math.max(1, Math.ceil((cost.maxHpHalfHearts ?? 0) / 2));
        this.player.armor = Math.max(1, this.player.armor - armorNeed);
      } else {
        this.player.maxHalfHearts = Math.max(
          2,
          this.player.maxHalfHearts - (cost.maxHpHalfHearts ?? 0),
        );
        this.player.halfHearts = Math.min(this.player.halfHearts, this.player.maxHalfHearts);
      }
    }
    if ((cost.curseGain ?? 0) > 0) {
      this.addCurseLevel(cost.curseGain ?? 0);
    }

    // 2. Apply outcome effects
    const eff = res.effects;
    if (eff.maxHpDeltaHalfHearts && eff.maxHpDeltaHalfHearts !== 0) {
      if (this.characterConfig.stats.armorOnly) {
        this.player.armor = Math.max(1, this.player.armor + Math.round(eff.maxHpDeltaHalfHearts / 2));
      } else {
        this.player.maxHalfHearts = Math.max(2, this.player.maxHalfHearts + eff.maxHpDeltaHalfHearts);
        if (eff.maxHpDeltaHalfHearts > 0) {
          this.player.halfHearts = Math.min(
            this.player.maxHalfHearts,
            this.player.halfHearts + eff.maxHpDeltaHalfHearts,
          );
        } else {
          this.player.halfHearts = Math.min(this.player.halfHearts, this.player.maxHalfHearts);
        }
      }
    }

    if (eff.fullHeal) {
      if (this.characterConfig.stats.armorOnly) {
        this.player.armor += 2;
        this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, 2, true, () => this.rng.next());
      } else {
        const gained = Math.max(0, this.player.maxHalfHearts - this.player.halfHearts);
        this.player.halfHearts = this.player.maxHalfHearts;
        if (gained > 0) {
          this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, gained, false, () => this.rng.next());
        }
      }
    } else if ((eff.healHalfHearts ?? 0) > 0) {
      const healAmt = eff.healHalfHearts ?? 0;
      if (this.characterConfig.stats.armorOnly) {
        const armorGain = Math.max(1, Math.ceil(healAmt / 2));
        this.player.armor += armorGain;
        this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, armorGain, true, () => this.rng.next());
      } else {
        const before = this.player.halfHearts;
        this.player.halfHearts = Math.min(this.player.maxHalfHearts, this.player.halfHearts + healAmt);
        const gained = this.player.halfHearts - before;
        if (gained > 0) {
          this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, gained, false, () => this.rng.next());
        }
      }
    }

    if (eff.armorDelta && eff.armorDelta !== 0) {
      this.player.armor = Math.max(0, this.player.armor + eff.armorDelta);
      if (eff.armorDelta > 0) {
        this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, eff.armorDelta, true, () => this.rng.next());
      }
    }
    if (eff.coinsDelta && eff.coinsDelta !== 0) {
      this.coins = Math.max(0, this.coins + eff.coinsDelta);
    }
    if (eff.keysDelta && eff.keysDelta !== 0) {
      this.keys = Math.max(0, this.keys + eff.keysDelta);
    }
    if (eff.blanksDelta && eff.blanksDelta !== 0) {
      this.blankSystem.adjustBlanks(eff.blanksDelta);
    }
    if (eff.cleanseAllCurse) {
      this.baseCurseLevel = 0;
      this.curseLevel = 0;
    } else if (eff.curseDelta && eff.curseDelta !== 0) {
      this.addCurseLevel(eff.curseDelta);
    }
    if ((eff.expDelta ?? 0) > 0) {
      session.pendingExpDelta += Math.floor(eff.expDelta ?? 0);
    }
    if ((eff.daoEssenceDelta ?? 0) > 0) {
      this.metaManager.addDaoEssence(eff.daoEssenceDelta ?? 0);
    }
    if (eff.damageMultiplierBonus && eff.damageMultiplierBonus !== 0) {
      this.modifiers.damageMultiplier = Math.max(
        0.25,
        this.modifiers.damageMultiplier * (1 + eff.damageMultiplierBonus),
      );
    }
    if (eff.grantSpecificItemId) {
      this.grantItemById(eff.grantSpecificItemId, 1, true);
    } else if (eff.grantRandomItemRarity) {
      const pickedItem = this.pickRandomItemByRarity(eff.grantRandomItemRarity);
      if (pickedItem) {
        this.grantItemById(pickedItem.id, 1, true);
      }
    }
    if (eff.grantSpecificWeaponId) {
      this.grantWeaponById(eff.grantSpecificWeaponId);
    } else if (eff.grantRandomWeaponRarity) {
      const pickedWpn = this.pickRandomWeaponByRarity(eff.grantRandomWeaponRarity);
      if (pickedWpn) {
        this.grantWeaponById(pickedWpn.id);
      }
    }
    if (eff.rescueNpcId) {
      const rescueRes = this.metaManager.rescueNpc(eff.rescueNpcId, this.bundle.achievements);
      this.handleUnlockedAchievements(rescueRes.unlockedAchievements);
    }
    if ((eff.takeDamageHalfHearts ?? 0) > 0) {
      const dmg = Math.floor(eff.takeDamageHalfHearts ?? 0);
      if (this.player.armor > 0) {
        this.player.armor = Math.max(0, this.player.armor - 1);
      } else if (!this.characterConfig.stats.armorOnly) {
        this.player.halfHearts = Math.max(1, this.player.halfHearts - dmg);
      }
    }
    if ((eff.spawnAmbushCount ?? 0) > 0) {
      session.pendingAmbushCount += Math.floor(eff.spawnAmbushCount ?? 0);
    }

    session.shrine.used = true;
    session.resolved = true;
    session.outcomeText = res.outcome.resultText;

    const tier = res.outcome.tier ?? "neutral";
    if (tier === "misfortune") {
      this.emitAudioEvent({ type: "player_hurt", armorBroken: false });
    } else if (tier === "great_fortune" || tier === "rescue") {
      this.emitAudioEvent({ type: "chest_open" });
    } else {
      this.emitAudioEvent({ type: "pickup" });
    }
    this.gameFeel.spawnShockwave(session.shrine.x, session.shrine.y, 58, "#F5D042", 260);
    this.incrementAchievementAndNotify("encounters_resolved_total", 1);
    return true;
  }

  public closeEncounter(): boolean {
    if (this.gamePhase !== "encounter") {
      return false;
    }
    const session = this.activeEncounterSession;
    this.activeEncounterSession = null;
    this.gamePhase = "playing";
    this.emitAudioEvent({ type: "ui_click" });

    if (session && session.pendingAmbushCount > 0) {
      this.spawnEncounterAmbush(session.shrine, session.pendingAmbushCount);
    }
    if (session && session.pendingExpDelta > 0) {
      this.grantCultivationExp(session.pendingExpDelta);
    }
    return true;
  }

  private pickRandomItemByRarity(targetRarity: Rarity): ItemConfig | null {
    const ownedIds = new Set(this.ownedPassiveItems.map((i) => i.id));
    const eligible = [...this.bundle.items.values()].filter(
      (it) =>
        (it.itemType === "passive" ||
          (it.itemType === "relic" && it.cultivationCategory !== "dao_fruit")) &&
        !ownedIds.has(it.id) &&
        this.metaManager.isTargetUnlocked("item", it.id),
    );
    const exact = eligible.filter((it) => it.rarity === targetRarity);
    const pool = exact.length > 0 ? exact : eligible;
    if (pool.length === 0) {
      return (
        [...this.bundle.items.values()].find(
          (it) =>
            it.itemType === "passive" ||
            (it.itemType === "relic" && it.cultivationCategory !== "dao_fruit"),
        ) ?? null
      );
    }
    return pool[Math.floor(this.rng.next() * pool.length) % pool.length]!;
  }

  private pickRandomWeaponByRarity(targetRarity: Rarity): WeaponConfig | null {
    const eligible = [...this.bundle.weapons.values()].filter(
      (w) =>
        !this.weaponSystem.hasWeapon(w.id) &&
        this.metaManager.isTargetUnlocked("weapon", w.id),
    );
    const exact = eligible.filter((w) => w.rarity === targetRarity);
    const pool = exact.length > 0 ? exact : eligible;
    if (pool.length === 0) {
      return [...this.bundle.weapons.values()][0] ?? null;
    }
    return pool[Math.floor(this.rng.next() * pool.length) % pool.length]!;
  }

  private spawnEncounterAmbush(shrine: EncounterShrineRuntime, count: number): void {
    const room = this.currentRoom;
    const poolCandidates = this.currentFloorTheme.enemyPool
      .map((e) => this.resolveEnemyConfig(e.enemyId))
      .filter((e): e is EnemyConfig => Boolean(e && !e.isBoss));
    const fallbackEnemy = [...this.bundle.enemies.values()].find((e) => !e.isBoss);
    const pool = poolCandidates.length > 0 ? poolCandidates : fallbackEnemy ? [fallbackEnemy] : [];
    if (pool.length === 0) {
      return;
    }

    const scaling = this.getEffectiveEnemyScaling();
    let spawned = 0;
    for (let i = 0; i < count; i++) {
      const cfg = pool[Math.floor(this.rng.next() * pool.length) % pool.length]!;
      const angle = (i / Math.max(1, count)) * Math.PI * 2 + 0.5;
      const sx = Math.max(
        TILE_SIZE * 2,
        Math.min(room.world.widthPx - TILE_SIZE * 2, shrine.x + Math.cos(angle) * 44),
      );
      const sy = Math.max(
        TILE_SIZE * 2,
        Math.min(room.world.heightPx - TILE_SIZE * 2, shrine.y + Math.sin(angle) * 44),
      );
      this.enemySystem.spawn(
        `${cfg.id}_ambush_${this.nextEntityUid++}`,
        cfg,
        sx,
        sy,
        scaling,
      );
      spawned += 1;
    }
    if (spawned > 0) {
      room.cleared = false;
      room.world.setCombatLocked(true);
      this.emitAudioEvent({ type: "boss_enter" });
      this.setBanner(`凶签伏击！${spawned} 只妖傀现身围攻！`, 2400);
    }
  }

  private syncWeaponForgeCapacity(weaponId: string, refillFull: boolean): void {
    const forgeEff = this.spiritForgeSystem.getWeaponForgeEffects(weaponId);
    this.weaponSystem.applyForgeCapacityUpgrade(weaponId, {
      expandMultiplier: forgeEff.ammoExpandMultiplier,
      magazineFlatBonus: forgeEff.magazineSizeBonus,
      magazineMultiplierBonus: forgeEff.magazineSizeMultiplierBonus,
      reserveMultiplierBonus: forgeEff.reserveAmmoMultiplierBonus,
      refillFull,
    });
  }

  private getEffectiveForgePriceMultiplier(): number {
    const discount = Math.min(0.5, Math.max(0, this.modifiers.shopDiscountRatio));
    return Math.max(0.25, (1 - discount) * this.anomalyModifiers.shopPriceMultiplier);
  }

  private tryTriggerGenerationOnSwitch(
    fromElement: ElementType,
    toElement: ElementType,
  ): boolean {
    const inActiveCombat =
      this.gamePhase === "playing" &&
      (this.runMode === "training" || !this.currentRoom.cleared) &&
      this.enemySystem.aliveCount > 0;
    const res = this.generationEngine.tryTriggerOnWeaponSwitch({
      fromElement,
      toElement,
      inActiveCombat,
      gamePhase: this.gamePhase,
    });
    if (!res.triggered || !res.link) {
      return false;
    }

    if (res.instantArmorGrant > 0) {
      this.player.armor += res.instantArmorGrant;
      this.gameFeel.spawnHealNumber(
        this.player.x,
        this.player.y - 12,
        res.instantArmorGrant,
        true,
        () => this.rng.next(),
      );
    }
    if (res.instantHealHalfHearts > 0) {
      if (this.characterConfig.stats.armorOnly) {
        const gain = Math.max(1, Math.ceil(res.instantHealHalfHearts / 2));
        this.player.armor += gain;
        this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, gain, true, () => this.rng.next());
      } else {
        const before = this.player.halfHearts;
        this.player.halfHearts = Math.min(
          this.player.maxHalfHearts,
          this.player.halfHearts + res.instantHealHalfHearts,
        );
        const gained = this.player.halfHearts - before;
        if (gained > 0) {
          this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, gained, false, () => this.rng.next());
        }
      }
    }
    if (res.instantMagRefillRatio > 0) {
      this.weaponSystem.refillActiveMagazineRatio(res.instantMagRefillRatio);
    }

    const pulseColor = res.link.color ?? WUXING_PALETTE[res.link.toElement].outline;
    this.emitAudioEvent({ type: "generation_link", linkId: res.link.id });
    this.gameFeel.spawnShockwave(this.player.x, this.player.y, 64, pulseColor, 260);
    this.setBanner(`五行相生 · 【${res.link.name}】${res.link.summary}`, 2400);
    this.incrementAchievementAndNotify("generation_links_triggered_total", 1);
    return true;
  }

  public setTouchLayout(enabled: boolean): void {
    this.isTouchLayout = Boolean(enabled);
  }

  public setAutoAimEnabled(enabled: boolean): boolean {
    this.autoAimEnabled = Boolean(enabled);
    return this.autoAimEnabled;
  }

  public toggleAutoAim(): boolean {
    this.autoAimEnabled = !this.autoAimEnabled;
    this.emitAudioEvent({ type: "ui_click" });
    return this.autoAimEnabled;
  }

  public setAudioMuted(muted: boolean): boolean {
    this.audioMuted = Boolean(muted);
    return this.audioMuted;
  }

  public drainAudioEvents(): SimulationAudioEvent[] {
    if (this.pendingAudioEvents.length === 0) {
      return [];
    }
    return this.pendingAudioEvents.splice(0, this.pendingAudioEvents.length);
  }

  /**
   * Finds the nearest alive enemy (including Boss) in the current room for Auto-Aim Assist.
   */
  public findNearestAliveEnemy(fromPos?: Vec2): EnemyEntity | null {
    const ox = fromPos?.x ?? this.player.x;
    const oy = fromPos?.y ?? this.player.y;
    let best: EnemyEntity | null = null;
    let bestDistSq = Number.POSITIVE_INFINITY;

    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive || enemy.isMimicDisguised) continue;
      const dx = enemy.x - ox;
      const dy = enemy.y - oy;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        best = enemy;
      }
    }

    return best;
  }

  public computeShopOfferPrice(offer: ShopOfferRuntime): number {
    const discount = Math.min(0.5, Math.max(0, this.modifiers.shopDiscountRatio));
    const anomalyPrice = Math.max(0.25, this.anomalyModifiers.shopPriceMultiplier);
    return Math.max(1, Math.floor(offer.priceCoins * (1 - discount) * anomalyPrice));
  }

  /**
   * Single unified interactable query shared by BOTH HUD `nearbyInteractable` display
   * AND actual `E` / touch interact execution so prompt and action never diverge.
   */
  public findBestInteractableTarget(): ResolvedInteractableTarget | null {
    if (this.gamePhase !== "playing") {
      return null;
    }
    const px = this.player.x;
    const py = this.player.y;

    let best: { dist: number; priority: number; target: ResolvedInteractableTarget } | null = null;
    const consider = (dist: number, priority: number, target: ResolvedInteractableTarget) => {
      if (
        !best ||
        dist < best.dist - 1e-4 ||
        (Math.abs(dist - best.dist) <= 1e-4 && priority < best.priority)
      ) {
        best = { dist, priority, target };
      }
    };

    // 0. Flippable stone table / talisman screen (range 32px point-to-rect)
    const nearestTable = this.currentRoom.tableSystem.findNearestFlippable({ x: px, y: py });
    if (nearestTable) {
      const rect = getTableRect(nearestTable);
      const cx = Math.max(rect.x, Math.min(px, rect.x + rect.width));
      const cy = Math.max(rect.y, Math.min(py, rect.y + rect.height));
      const dist = Math.hypot(px - cx, py - cy);
      consider(dist, 0, {
        kind: "table",
        table: nearestTable,
        hint: {
          kind: "table",
          label: nearestTable.propType === "talisman_screen" ? "掀翻符屏" : "掀翻石案",
        },
      });
    }

    // 1. Disguised Mimic (range 34px — appears as a chest; Fire Crow warns player)
    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive || !enemy.isMimicDisguised) continue;
      const dist = Math.hypot(px - enemy.x, py - enemy.y);
      if (dist <= 34) {
        consider(dist, 1, {
          kind: "mimic",
          enemy,
          hint: {
            kind: "chest",
            label: enemy.warnedByFamiliar ? "警惕！伪装宝箱怪" : "开启灵宝匣",
          },
        });
      }
    }

    // 2. Unopened spirit chest (range 34px)
    for (const chest of this.currentRoom.chests) {
      if (chest.opened) continue;
      const dist = Math.hypot(px - chest.x, py - chest.y);
      if (dist <= 34) {
        const baseLabel = chest.propType === "chest_artifact" ? "开启法器匣" : "开启法宝匣";
        const label = chest.jammed
          ? `${baseLabel}(已锁死)`
          : chest.locked
            ? `${baseLabel}(需玉钥)`
            : baseLabel;
        consider(dist, 2, {
          kind: "chest",
          chest,
          hint: {
            kind: "chest",
            label,
          },
        });
      }
    }

    // 3. Unsold shop item (range 34px, includes discounted costCoins)
    for (const offer of this.currentRoom.shopOffers) {
      if (offer.sold) continue;
      const dist = Math.hypot(px - offer.x, py - offer.y);
      if (dist <= 34) {
        const finalPrice = this.computeShopOfferPrice(offer);
        consider(dist, 3, {
          kind: "shop_item",
          offer,
          finalPrice,
          hint: {
            kind: "shop_item",
            label: `购入「${offer.name}」`,
            costCoins: finalPrice,
          },
        });
      }
    }

    // 4. Unused Dao Altar / Shrine (range 36px)
    for (const altar of this.currentRoom.altars) {
      if (altar.used) continue;
      const dist = Math.hypot(px - altar.x, py - altar.y);
      if (dist <= 36) {
        consider(dist, 4, {
          kind: "shrine",
          altar,
          hint: {
            kind: "shrine",
            label: "参悟悟道古坛",
          },
        });
      }
    }

    // 4b. Nine-Heavens Spirit Forge (range 36px)
    for (const forge of this.currentRoom.forges) {
      const dist = Math.hypot(px - forge.x, py - forge.y);
      if (dist <= 36) {
        consider(dist, 4, {
          kind: "forge",
          forge,
          hint: {
            kind: "forge",
            label: "九霄炼器炉",
          },
        });
      }
    }

    // 4c. Encounter Shrine (range 36px)
    for (const shrine of this.currentRoom.encounters) {
      if (shrine.used) continue;
      const dist = Math.hypot(px - shrine.x, py - shrine.y);
      if (dist <= 36) {
        const enc = this.encounterSystem.getEncounterById(shrine.encounterId);
        consider(dist, 4, {
          kind: "encounter",
          shrine,
          hint: {
            kind: "encounter",
            label: enc ? `奇遇·${enc.title}` : "参悟奇遇神龛",
          },
        });
      }
    }

    // 5. Active Boss Exit Formation (range 34px)
    const exit = this.currentRoom.exitFormation;
    if (exit && exit.active) {
      const dist = Math.hypot(px - exit.x, py - exit.y);
      if (dist <= 34) {
        let exitLabel = this.isSecretFloor
          ? "太初飞升阵 · 破界成圣"
          : "飞升传送阵 · 破界通关";
        if (
          this.runMode === "endless" ||
          (!this.isSecretFloor && this.floorNumber < this.standardFloorCount)
        ) {
          const nextTheme = this.resolveFloorTheme(this.floorNumber + 1, false);
          exitLabel = `传送阵 · 踏入第${toChineseFloorNumeral(this.floorNumber + 1)}重·${nextTheme.name}`;
        }
        consider(dist, 5, {
          kind: "exit",
          exit,
          hint: {
            kind: "exit",
            label: exitLabel,
          },
        });
      }
    }

    // 5b. Active Secret Floor 4 Purple-Gold Chaos Rift (range 34px)
    const rift = this.currentRoom.chaosRift;
    if (rift && rift.active) {
      const dist = Math.hypot(px - rift.x, py - rift.y);
      if (dist <= 34) {
        consider(dist, 5, {
          kind: "chaos_rift",
          rift,
          hint: {
            kind: "chaos_rift",
            label: "踏入太初混沌裂隙",
          },
        });
      }
    }

    return best ? (best as { target: ResolvedInteractableTarget }).target : null;
  }

  /**
   * Detects the nearest interactable object within player interaction range
   * using the exact same unified query as `tryInteract()` / `handleInteractPress()`.
   */
  public detectNearbyInteractable(): InteractableHintSnapshot | null {
    return this.findBestInteractableTarget()?.hint ?? null;
  }

  /**
   * Executes interaction against the exact target returned by `findBestInteractableTarget()`.
   */
  public tryInteract(): ResolvedInteractableTarget | null {
    return this.handleInteractPress();
  }

  private emitAudioEvent(event: SimulationAudioEvent): void {
    this.pendingAudioEvents.push(event);
    this.onAudioEvent?.(event);
  }

  public restartRun(newSeed?: number | string): void {
    if (this.gamePhase === "playing" || this.gamePhase === "victory" || this.gamePhase === "gameover") {
      this.settleCurrentRunRewards();
    }
    if (newSeed !== undefined) {
      this.runSeed = newSeed;
    }
    this.initializeRun(this.runSeed, { enterHub: false });
  }

  /**
   * Moves the player directly into any room by ID (useful for tests & debugging).
   */
  public enterRoom(roomId: string, enterFromDir?: Direction4): boolean {
    const target = this.rooms.get(roomId);
    if (!target) {
      return false;
    }

    this.currentRoomId = roomId;
    this.projectilePool.clearAll();
    this.activeHazardZones.length = 0;
    this.slowFields.length = 0;
    this.frostClones.length = 0;
    this.pendingThunderStrikes.length = 0;
    this.activeLightningVfx.length = 0;
    this.enemySystem.clear();
    target.terrainSystem.resetPlayerPoisonGauge();
    this.doorTransitionCooldownMs = 350;

    const spawnPos = target.world.getEntrySpawnPos(enterFromDir);
    this.player.x = spawnPos.x;
    this.player.y = spawnPos.y;
    this.player.lastSafePos = { x: spawnPos.x, y: spawnPos.y };
    this.player.recoilVx = 0;
    this.player.recoilVy = 0;
    this.dodgeRoll.reset();

    if (this.fireCrow) {
      this.fireCrow.x = spawnPos.x - 16;
      this.fireCrow.y = spawnPos.y - 12;
      this.fireCrow.warnedMimicId = null;
    }
    if (this.petSystem) {
      this.petSystem.resetPositionForRoom(spawnPos.x, spawnPos.y, Boolean(this.fireCrow));
    }

    target.visited = true;
    this.setBanner(`踏入 · ${target.node.template.name}`, 2000);

    // If entering an uncleared combat/boss room with waves, lock doors & start Wave 0
    if (!target.cleared && target.node.template.waves.length > 0) {
      target.world.setCombatLocked(true);
      if (target.node.roomType === "boss") {
        target.bossDamageTaken = 0;
        this.emitAudioEvent({ type: "boss_enter" });
      }
      target.nextWaveCursor = 0;
      target.pendingSpawns.length = 0;
      this.queueNextWave(target);
    } else {
      target.world.setCombatLocked(false);
    }

    // Spawn any chest-mimic ambushes generated by Tower Anomaly `mimicChanceBonus`
    if (target.mimicAmbushSpawns.length > 0) {
      const mimicCfg = this.resolveEnemyConfig("enemy_chest_mimic");
      if (mimicCfg) {
        const scaling = this.getEffectiveEnemyScaling();
        for (const m of target.mimicAmbushSpawns) {
          if (m.spawned) continue;
          m.spawned = true;
          this.enemySystem.spawn(
            `enemy_chest_mimic_${this.nextEntityUid++}`,
            mimicCfg,
            m.x,
            m.y,
            scaling,
          );
        }
      }
    }

    // Immediately run Fire Crow & Spirit Pet mimic detection on entering room
    this.updateFireCrowMimicScan();
    this.updatePetMimicScan();

    return true;
  }

  public step(dtSec: number, input: InputSnapshot): void {
    const dtMs = dtSec * 1000;
    this.tickCounter += 1;
    this.aimWorldPos = { x: input.aimWorldX, y: input.aimWorldY };
    if (input.gamepadConnected !== undefined) {
      this.gamepadConnected = Boolean(input.gamepadConnected);
    }

    if (input.debugTogglePressed) {
      this.toggleDebugOverlay();
    }

    if (input.resetPressed) {
      this.restartRun();
      return;
    }

    // Breakthrough pause state: combat frozen; intercept keys 1/2/3 for art selection without switching weapons
    if (this.gamePhase === "breakthrough") {
      if (
        input.weaponSlotPressed !== null &&
        input.weaponSlotPressed >= 0 &&
        input.weaponSlotPressed <= 2
      ) {
        const snap = this.cultivationSystem.toBreakthroughSnapshot();
        const choice = snap?.choices[input.weaponSlotPressed];
        if (choice) {
          this.selectBreakthroughArt(choice.id);
        }
      }
      return;
    }

    // Spirit Forge workshop pause state: combat frozen; Esc cleanly exits forge back to 'playing'
    if (this.gamePhase === "forge") {
      if (input.pausePressed) {
        this.closeForgeWorkshop();
      }
      return;
    }

    // Encounter Choice pause state: combat frozen; Esc / Start cleanly exits encounter back to 'playing'
    if (this.gamePhase === "encounter") {
      if (input.pausePressed) {
        this.closeEncounter();
      }
      return;
    }

    if (input.pausePressed) {
      this.togglePause();
      return;
    }

    if (this.gamePhase !== "playing") {
      return;
    }

    this.elapsedSec += dtSec;
    this.spikeCycleMs += dtMs;
    this.playerAnimTimeMs += dtMs;
    this.generationEngine.step(dtMs);
    if (this.runMode === "training") {
      this.trainingDpsTracker.step(dtMs);
    }
    if (this.blankCooldownRemainingMs > 0) {
      this.blankCooldownRemainingMs = Math.max(0, this.blankCooldownRemainingMs - dtMs);
    }
    if (this.frostCloneCooldownMs > 0) {
      this.frostCloneCooldownMs = Math.max(0, this.frostCloneCooldownMs - dtMs);
    }
    if (this.critAmmoRefundCooldownMs > 0) {
      this.critAmmoRefundCooldownMs = Math.max(0, this.critAmmoRefundCooldownMs - dtMs);
    }
    if (this.killArmorCooldownMs > 0) {
      this.killArmorCooldownMs = Math.max(0, this.killArmorCooldownMs - dtMs);
    }

    if (this.doorTransitionCooldownMs > 0) {
      this.doorTransitionCooldownMs = Math.max(0, this.doorTransitionCooldownMs - dtMs);
    }

    this.gameFeel.step(dtSec);
    this.activeItemSystem.step(dtMs);
    this.stepBannersAndBadges(dtMs);

    if (this.gameFeel.consumeHitstop(dtMs)) {
      return;
    }

    if (this.player.dead) {
      this.gamePhase = "gameover";
      return;
    }

    if (this.player.hurtInvulnMs > 0) {
      this.player.hurtInvulnMs = Math.max(0, this.player.hurtInvulnMs - dtMs);
    }
    if (this.player.hitFlashMs > 0) {
      this.player.hitFlashMs = Math.max(0, this.player.hitFlashMs - dtMs);
    }

    // Step pending wave spawns
    this.stepPendingWaveSpawns(dtMs);

    // Weapon switching (triggers WuXing Generation Cycle in active combat!)
    if (input.weaponSlotPressed !== null) {
      const prevElem = this.weaponSystem.activeSlot.config.element;
      if (this.weaponSystem.switchToSlot(input.weaponSlotPressed)) {
        this.syncPetSynergy();
        const nextElem = this.weaponSystem.activeSlot.config.element;
        if (!this.tryTriggerGenerationOnSwitch(prevElem, nextElem)) {
          this.emitAudioEvent({ type: "ui_click" });
        }
      }
    } else if (input.weaponWheelDelta !== 0) {
      const prevElem = this.weaponSystem.activeSlot.config.element;
      if (this.weaponSystem.switchByDelta(input.weaponWheelDelta > 0 ? 1 : -1)) {
        this.syncPetSynergy();
        const nextElem = this.weaponSystem.activeSlot.config.element;
        if (!this.tryTriggerGenerationOnSwitch(prevElem, nextElem)) {
          this.emitAudioEvent({ type: "ui_click" });
        }
      }
    }

    const weaponMods = this.getWeaponStatModifiers();

    // Manual reload (not allowed while rolling)
    if (input.reloadPressed && !this.dodgeRoll.isRolling) {
      if (this.weaponSystem.tryStartReload(weaponMods)) {
        this.emitAudioEvent({ type: "reload_start" });
      }
    }

    // Active item activation (F - 护身剑罡 / 玄机破禁符 / 须弥减速阵)
    if (input.activeItemPressed) {
      this.handleActiveItemPress();
    }

    // Blank trigger (Q - 破阵符, allowed anytime including mid-roll; respects anomaly blankCooldownBonus)
    if (input.blankPressed) {
      if (this.blankCooldownRemainingMs > 0) {
        this.setBanner(
          `破阵符天劫压制冷却中 (${(this.blankCooldownRemainingMs / 1000).toFixed(1)}s)`,
          1200,
        );
      } else {
        const synEffects = this.synergyEngine.effects;
        const blankRadius = 360 + synEffects.blankRadiusBonusPx;
        const res = this.blankSystem.trigger({
          originX: this.player.x,
          originY: this.player.y,
          projectilePool: this.projectilePool,
          enemies: this.enemySystem.allEnemies,
          secretWallHost: this.currentRoom.world,
          consumeBlank: true,
          canOpenSecret: true,
          effectRadiusPx: blankRadius,
        });
        if (res.triggered) {
          if (this.anomalyModifiers.blankCooldownBonusSec > 0) {
            this.blankCooldownRemainingMs = Math.round(
              this.anomalyModifiers.blankCooldownBonusSec * 1000,
            );
          }
          this.emitAudioEvent({ type: "blank" });
          this.gameFeel.spawnShockwave(this.player.x, this.player.y, Math.min(340, blankRadius * 0.72), "#38BDF8", 280);
          this.gameFeel.triggerDirectionalShake(0, 1, 5, 140);

          // Synergy blank damage to affected enemies
          if (synEffects.blankDamage > 0 && res.affectedEnemyIds.length > 0) {
            const hitSet = new Set(res.affectedEnemyIds);
            for (const enemy of this.enemySystem.allEnemies) {
              if (!enemy.alive || !hitSet.has(enemy.id)) continue;
              const died = enemy.takeDamage(synEffects.blankDamage);
              if (died) {
                this.onEnemyDefeated(enemy);
              }
            }
          }

          // Cultivation art: `blank_thunder_strike` calls lightning down on enemies in range
          const cultEffects = this.cultivationSystem.effects;
          if (cultEffects.blankThunderDamage > 0) {
            const strikeRadius = cultEffects.blankThunderRadiusPx;
            let struckCount = 0;
            for (const enemy of this.enemySystem.allEnemies) {
              if (!enemy.alive || enemy.isMimicDisguised) continue;
              const dist = Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y);
              if (strikeRadius > 0 && dist > strikeRadius) continue;
              struckCount += 1;
              this.activeLightningVfx.push({
                x: enemy.x,
                y: enemy.y,
                color: "#FDE047",
                remainingMs: 240,
                totalMs: 240,
              });
              this.gameFeel.spawnShockwave(enemy.x, enemy.y, 34, "#F5D042", 200);
              const died = enemy.takeDamage(cultEffects.blankThunderDamage);
              this.activeItemSystem.addDamageCharge(cultEffects.blankThunderDamage);
              if (died) {
                this.onEnemyDefeated(enemy);
              }
            }
            if (struckCount > 0) {
              this.emitAudioEvent({ type: "element_reaction", reactionId: "blank_thunder" });
              this.gameFeel.triggerDirectionalShake(0, 1, 4.5, 120);
            }
          }

          // Blank disperses nearby Poison Mist for 6s
          const dispersed = this.currentRoom.terrainSystem.dispersePoisonMistInRadius(
            this.player.x,
            this.player.y,
            140,
            6000,
          );
          if (res.openedSecretWalls > 0) {
            this.syncOpenedSecretNeighborDoors(this.currentRoom);
            this.setBanner("破阵符震开灵脉暗门！隐秘洞府已现", 2600);
          } else if (dispersed > 0) {
            this.setBanner("破阵符震散周边毒瘴！", 1800);
          }
        }
      }
    }

    // Context interact (E): unified single-source interactable resolution
    if (input.interactPressed && !this.dodgeRoll.isRolling) {
      this.handleInteractPress();
      if (this.gamePhase !== "playing") {
        return;
      }
    }

    // Normalize WASD / analog touch stick movement
    let moveDirX = input.moveX;
    let moveDirY = input.moveY;
    const moveLen = Math.hypot(moveDirX, moveDirY);
    const moveMagnitude = Math.min(1, moveLen);
    if (moveLen > 0) {
      moveDirX /= moveLen;
      moveDirY /= moveLen;
      this.player.lastMoveDir = { x: moveDirX, y: moveDirY };
      this.playerIsMoving = true;
    } else {
      this.playerIsMoving = false;
    }

    const aimDx = this.aimWorldPos.x - this.player.x;
    const aimDy = this.aimWorldPos.y - this.player.y;
    const aimAngle =
      Math.hypot(aimDx, aimDy) > 1e-4
        ? Math.atan2(aimDy, aimDx)
        : this.player.facingAngleRad;
    this.player.facingAngleRad = aimAngle;

    // Dodge roll trigger (Space / Right Click / Touch Dodge)
    if (input.rollPressed) {
      const rollDirX = moveLen > 0 ? moveDirX : Math.cos(aimAngle);
      const rollDirY = moveLen > 0 ? moveDirY : Math.sin(aimAngle);
      const originX = this.player.x;
      const originY = this.player.y;
      if (this.dodgeRoll.tryStart(rollDirX, rollDirY)) {
        this.weaponSystem.cancelReload();
        this.emitAudioEvent({ type: "dodge" });

        // Cultivation art: `roll_frost_clone` leaves a delayed frost mirage at roll origin
        const cultEffects = this.cultivationSystem.effects;
        if (cultEffects.rollFrostCloneDamage > 0 && this.frostCloneCooldownMs <= 0) {
          const delayMs = Math.max(80, cultEffects.rollFrostCloneDelayMs);
          this.frostClones.push({
            id: `frost_clone_${this.nextEntityUid++}`,
            x: originX,
            y: originY,
            radiusPx: Math.max(32, cultEffects.rollFrostCloneRadiusPx),
            damage: cultEffects.rollFrostCloneDamage,
            remainingMs: delayMs,
            totalMs: delayMs,
          });
          this.frostCloneCooldownMs = cultEffects.rollFrostCloneCooldownMs;
        }
      }
    }

    // Step state machines & room props
    this.dodgeRoll.step(dtMs);
    const reloadStep = this.weaponSystem.step(dtMs);
    if (reloadStep.completed) {
      this.emitAudioEvent({ type: "reload_complete" });
    }
    this.currentRoom.tableSystem.step(dtMs);
    this.stepFurnaces(dtMs);
    this.stepSlowFields(dtMs);
    this.stepFrostClones(dtMs);
    this.stepPendingThunderStrikes(dtMs);
    this.stepLightningVfx(dtMs);
    this.stepHazardZones(dtMs);
    this.stepFireCrow(dtSec);
    this.stepActivePet(dtSec, dtMs);

    // Terrain speed modifier (spirit pool / active poison mist / enemy snare zones)
    const underfoot = this.currentRoom.world.getTileAtWorld(this.player.x, this.player.y);
    let terrainSpeedMult = this.dodgeRoll.isAirborne
      ? 1
      : this.currentRoom.world.isSpiritPoolTile(underfoot)
        ? 0.88
        : this.currentRoom.terrainSystem.isWorldOnActivePoisonMist(this.player.x, this.player.y)
          ? 0.9
          : 1;

    if (!this.dodgeRoll.isAirborne) {
      for (const zone of this.activeHazardZones) {
        if (
          zone.faction === "enemy" &&
          zone.snareSlowMultiplier !== undefined &&
          Math.hypot(this.player.x - zone.x, this.player.y - zone.y) <= zone.radiusPx
        ) {
          terrainSpeedMult = Math.min(terrainSpeedMult, zone.snareSlowMultiplier);
        }
      }
    }

    const genEff = this.generationEngine.getActiveEffects();
    const baseSpeed =
      this.characterConfig.stats.moveSpeedPxPerSec *
      this.modifiers.moveSpeedMultiplier *
      (1 + this.cultivationSystem.effects.moveSpeedBonus) *
      genEff.moveSpeedMultiplier *
      this.anomalyModifiers.playerMoveSpeedMultiplier *
      terrainSpeedMult;

    let vx = 0;
    let vy = 0;
    if (this.dodgeRoll.isRolling) {
      const mult = this.dodgeRoll.getSpeedMultiplier();
      vx = this.dodgeRoll.direction.x * baseSpeed * mult;
      vy = this.dodgeRoll.direction.y * baseSpeed * mult;
    } else {
      vx = moveDirX * baseSpeed * moveMagnitude;
      vy = moveDirY * baseSpeed * moveMagnitude;
    }

    vx += this.player.recoilVx;
    vy += this.player.recoilVy;
    const recoilDecay = Math.exp(-14 * dtSec);
    this.player.recoilVx *= recoilDecay;
    this.player.recoilVy *= recoilDecay;
    if (Math.hypot(this.player.recoilVx, this.player.recoilVy) < 3) {
      this.player.recoilVx = 0;
      this.player.recoilVy = 0;
    }

    const halfW = this.characterConfig.hitbox.widthPx / 2;
    const halfH = this.characterConfig.hitbox.heightPx / 2;
    const blockers = this.getSolidBlockers(this.dodgeRoll.isAirborne);

    const moved = this.currentRoom.world.resolveActorMove(
      this.player.x,
      this.player.y,
      vx * dtSec,
      vy * dtSec,
      halfW,
      halfH,
      blockers,
      false,
    );
    this.player.x = moved.x;
    this.player.y = moved.y;

    // Terrain hazard checks (pits, spikes)
    if (!this.dodgeRoll.isAirborne) {
      if (this.currentRoom.world.isOverPit(this.player.x, this.player.y)) {
        this.handlePlayerPitFall();
      } else {
        if (
          this.spikesExtended &&
          this.currentRoom.world.isOverSpikes(this.player.x, this.player.y) &&
          this.player.hurtInvulnMs <= 0
        ) {
          this.applyPlayerDamage(
            Math.max(1, Math.round(1 * this.anomalyModifiers.hazardDamageMultiplier)),
          );
        }
        if (
          this.currentRoom.world.isCompletelySafeFloor(this.player.x, this.player.y, halfW, halfH)
        ) {
          this.player.lastSafePos = { x: this.player.x, y: this.player.y };
        }
      }
    }

    // Step terrain elemental system (burning oil DoTs, spirit pool wetting, poison mist gauge/DoT, spike enemy hits)
    this.stepTerrainSystem(dtMs);
    if (this.gamePhase !== "playing") {
      return;
    }

    // Check unlocked doorway transitions
    if (this.doorTransitionCooldownMs <= 0 && !this.player.dead) {
      const triggeredDoor = this.currentRoom.world.findTriggeredDoor(
        this.player.x,
        this.player.y,
        halfW,
        halfH,
      );
      if (triggeredDoor) {
        this.enterRoom(triggeredDoor.targetRoomId, oppositeDirection(triggeredDoor.direction));
        return;
      }
    }

    // Pickup collection & exit formation auto-entry
    this.stepPickupsAndExit(dtMs);
    if (this.gamePhase !== "playing") {
      return;
    }

    // Weapon firing
    const activeSlot = this.weaponSystem.activeSlot;
    const wpnTransform = computeWeaponTransform(
      { x: this.player.x, y: this.player.y },
      this.characterConfig.weaponMountOffset,
      activeSlot.config,
      this.aimWorldPos,
      activeSlot.recoilKickPx,
    );

    const shot = this.weaponSystem.tryFire(wpnTransform.aimAngleRad, {
      fireHeld: input.fireHeld,
      firePressed: input.firePressed,
      allowedToShoot: this.dodgeRoll.canShoot,
      allowAutoRepeatSemi: Boolean(input.touchFireHeld),
      dtMs,
      modifiers: weaponMods,
    });

    if (shot.startedAutoReload) {
      this.emitAudioEvent({ type: "reload_start" });
    }
    if (shot.overheatedNow) {
      this.setBanner("阵盘过热！散热冷却中…", 1400);
    }

    if (shot.fired && shot.projectileConfig) {
      this.emitAudioEvent({
        type: "weapon_cast",
        element: shot.weapon.element,
        artifactForm: shot.weapon.artifactForm,
        weaponId: shot.weapon.id,
      });
      const muzzle = computeWeaponTransform(
        { x: this.player.x, y: this.player.y },
        this.characterConfig.weaponMountOffset,
        shot.weapon,
        this.aimWorldPos,
        0,
      );

      const synEff = this.synergyEngine.effects;
      const cultEff = this.cultivationSystem.effects;
      const genLinkEff = this.generationEngine.getActiveEffects();
      const forgeEff = this.spiritForgeSystem.getWeaponForgeEffects(shot.weapon.id);
      const cultPierce = resolveElementScopedBonus(cultEff.projectilePierceBonus, shot.weapon.element);
      const cultBounce = resolveElementScopedBonus(cultEff.projectileBounceBonus, shot.weapon.element);
      const chargeDmgMult = shot.chargeDamageMultiplier ?? 1;
      const combinedSpawnDmgMult = chargeDmgMult * forgeEff.damageMultiplier;
      const innateSecondary =
        shot.weapon.secondaryElement && isPureWuXingElement(shot.weapon.secondaryElement)
          ? shot.weapon.secondaryElement
          : null;
      const infusedElem = forgeEff.infusedElement ?? innateSecondary;
      const secondaryMark =
        infusedElem && infusedElem !== shot.weapon.element
          ? {
              element: infusedElem,
              durationMs: forgeEff.infusedMarkDurationMs,
              stacks: 1,
            }
          : null;

      for (const angleRad of shot.anglesRad) {
        const spawned = this.projectilePool.acquire({
          config: shot.projectileConfig,
          ownerId: "player",
          x: muzzle.muzzleWorldX,
          y: muzzle.muzzleWorldY,
          angleRad,
          speedOverride:
            shot.projectileConfig.speedPxPerSec *
            this.modifiers.projectileSpeedMultiplier *
            forgeEff.projectileSpeedMultiplier,
          damageOverride:
            combinedSpawnDmgMult !== 1
              ? shot.projectileConfig.damage * combinedSpawnDmgMult
              : undefined,
          infusedElement: infusedElem,
          secondaryElementMark: secondaryMark,
          forgeCounterMultiplierBonus: forgeEff.counterMultiplierBonus,
          forgeReactionDamageBonus: forgeEff.reactionDamageBonus,
          forgeShieldBreakBonus: forgeEff.shieldBreakBonus,
          forgeCritAmmoRefundChance: forgeEff.critAmmoRefundChance,
        });
        if (spawned) {
          spawned.remainingPierce +=
            this.modifiers.projectilePierceBonus +
            synEff.projectilePierceBonus +
            cultPierce +
            genLinkEff.pierceBonus +
            forgeEff.projectilePierceBonus;
          spawned.remainingBounces +=
            this.modifiers.projectileBounceBonus +
            synEff.projectileBounceBonus +
            cultBounce +
            genLinkEff.bounceBonus +
            forgeEff.projectileBounceBonus;
          spawned.homingStrengthDegPerSec += this.modifiers.homingStrengthDegPerSec;
        }
      }

      const flashCfg = shot.weapon.muzzleFlash;
      const elemPal = WUXING_PALETTE[shot.weapon.element];
      this.gameFeel.spawnMuzzleFlash(
        muzzle.muzzleWorldX,
        muzzle.muzzleWorldY,
        flashCfg?.durationMs ?? 32,
        flashCfg?.color ?? elemPal.core,
        shot.weapon.archetype === "spread" ? 8 : 6,
        flashCfg?.spriteId,
        muzzle.aimAngleRad,
      );

      if (shot.weapon.shellCasing?.enabled) {
        this.gameFeel.spawnShellCasing(
          muzzle.mountX,
          muzzle.mountY,
          muzzle.aimAngleRad,
          shot.weapon.shellCasing.color ?? elemPal.outline,
          () => this.rng.next(),
        );
      }

      const knockback = shot.weapon.recoil.knockbackPxPerSec ?? 0;
      if (knockback > 0) {
        this.player.recoilVx -= muzzle.dirX * knockback;
        this.player.recoilVy -= muzzle.dirY * knockback;
      }

      this.gameFeel.triggerDirectionalShake(
        -muzzle.dirX,
        -muzzle.dirY,
        shot.weapon.screenShake.intensityPx,
        shot.weapon.screenShake.durationMs,
      );
    }

    // Step enemies (7 regular roles + Boss 4-pattern AI)
    const enemyBlockers = this.getSolidBlockers(false);
    const enemyEvents = this.enemySystem.step(
      dtSec,
      { x: this.player.x, y: this.player.y },
      this.projectilePool,
      {
        moveActor: (ex, ey, dx, dy, ehw, ehh, allowPits) =>
          this.currentRoom.world.resolveActorMove(
            ex,
            ey,
            dx,
            dy,
            ehw,
            ehh,
            enemyBlockers,
            !allowPits,
          ),
        isOverPit: (ex, ey) => this.currentRoom.world.isOverPit(ex, ey),
      },
      this.elementEngine,
    );

    // Handle Boss / Support Summoner summon events
    for (const summon of enemyEvents.summons) {
      this.handleEnemySummon(summon.summoner, summon.enemyId, summon.count);
    }
    // Handle Support Summoner shield refresh VFX
    for (const refresh of enemyEvents.shieldRefreshes) {
      const shieldColor = refresh.target.shieldElement
        ? WUXING_PALETTE[refresh.target.shieldElement].mark
        : WUXING_PALETTE.wood.outline;
      this.gameFeel.spawnShockwave(refresh.target.x, refresh.target.y, 28, shieldColor, 200);
    }
    // Handle Boss phase transition VFX & banner (including 3-phase Chaos Sovereign P2/P3)
    for (const pt of enemyEvents.phaseTransitions) {
      this.emitAudioEvent({ type: "boss_enter" });
      const color = pt.newShieldElement
        ? WUXING_PALETTE[pt.newShieldElement].outline
        : WUXING_PALETTE.metal.outline;
      if (isChaosSovereignBoss(pt.enemy)) {
        // Brief phase-shift shockwave & local bullet clear for fair visual transition
        this.blankSystem.trigger({
          originX: pt.enemy.x,
          originY: pt.enemy.y,
          projectilePool: this.projectilePool,
          enemies: [],
          consumeBlank: false,
          canOpenSecret: false,
          effectRadiusPx: 220,
        });
        this.gameFeel.spawnShockwave(pt.enemy.x, pt.enemy.y, 120, "#C084FC", 340);
        this.gameFeel.spawnShockwave(pt.enemy.x, pt.enemy.y, 88, color, 280);
        this.gameFeel.triggerDirectionalShake(0, 1, 6.5, 200);
        const shieldSuffix = pt.newShieldElement
          ? ` · ${WUXING_PALETTE[pt.newShieldElement].label}行护盾显现！`
          : "！";
        const phaseTitle =
          pt.phaseIndex >= 2
            ? `${pt.enemy.config.name} · 寂灭天劫（第三阶段）${shieldSuffix}`
            : `${pt.enemy.config.name} · 五行逆乱（第二阶段）${shieldSuffix}`;
        this.setBanner(phaseTitle, 3000);
      } else {
        this.gameFeel.spawnShockwave(pt.enemy.x, pt.enemy.y, 96, color, 300);
        this.gameFeel.triggerDirectionalShake(0, 1, 5.5, 160);
        const shieldSuffix = pt.newShieldElement
          ? ` · ${WUXING_PALETTE[pt.newShieldElement].label}行护盾显现！`
          : "！";
        this.setBanner(`${pt.enemy.config.name}转入第二阶段${shieldSuffix}`, 2600);
      }
    }
    // Handle Formation Controller / Boss ground hazard & snare zones (damages/slows grounded player)
    for (const hz of enemyEvents.hazardZonesSpawned) {
      this.activeHazardZones.push({
        id: `zone_${this.nextZoneId++}`,
        reactionId: hz.snareSlowMultiplier ? "enemy_snare_zone" : "enemy_pressure_zone",
        faction: "enemy",
        snareSlowMultiplier: hz.snareSlowMultiplier,
        x: hz.x,
        y: hz.y,
        radiusPx: hz.radiusPx,
        damagePerTick: hz.damage,
        tickIntervalMs: 650,
        tickAccumulatorMs: 450,
        remainingMs: hz.durationMs,
        color: WUXING_PALETTE[hz.element].outline,
      });
      this.gameFeel.spawnShockwave(hz.x, hz.y, hz.radiusPx, WUXING_PALETTE[hz.element].outline, 220);
    }
    // Handle Boss 3 TaiXu WuXing Lord targeted Thunder Tribulation warning strikes (dodge-rollable!)
    for (const strike of enemyEvents.thunderStrikesSpawned) {
      const clampedX = Math.max(
        TILE_SIZE * 1.5,
        Math.min(this.currentRoom.world.widthPx - TILE_SIZE * 1.5, strike.x),
      );
      const clampedY = Math.max(
        TILE_SIZE * 1.5,
        Math.min(this.currentRoom.world.heightPx - TILE_SIZE * 1.5, strike.y),
      );
      this.pendingThunderStrikes.push({
        id: `thunder_${this.nextEntityUid++}`,
        x: clampedX,
        y: clampedY,
        radiusPx: strike.radiusPx,
        damage: strike.damage,
        element: strike.element,
        remainingMs: strike.delayMs,
        totalMs: strike.delayMs,
      });
    }
    // Handle Charger Bomber self-detonation (8-way ring + player blast)
    for (const det of enemyEvents.chargerDetonations) {
      this.gameFeel.spawnShockwave(det.x, det.y, 56, WUXING_PALETTE.fire.outline, 220);
      this.gameFeel.triggerDirectionalShake(0, 1, 5, 130);
      if (
        !this.dodgeRoll.isInvulnerable &&
        this.player.hurtInvulnMs <= 0 &&
        Math.hypot(this.player.x - det.x, this.player.y - det.y) <= 44
      ) {
        this.applyPlayerDamage(1);
      }
      this.onEnemyDefeated(det.enemy);
    }
    // Handle Abyss push-fall instant kills (skip deathProjectile, play fall shrink VFX)
    for (const fallen of enemyEvents.pitFalls) {
      this.gameFeel.spawnShockwave(fallen.x, fallen.y, 24, "#94A3B8", 180);
      this.setBanner(`「${fallen.config.name}」坠入虚空深渊！`, 1500);
      this.onEnemyDefeated(fallen);
    }
    // Handle Boss / Charger dash impact screen shake
    for (const impact of enemyEvents.dashImpacts) {
      this.gameFeel.spawnShockwave(impact.x, impact.y, 46, PALETTE.enemyProjectile.outline, 180);
      this.gameFeel.triggerDirectionalShake(0, 1, 4.5, 110);
    }
    // Handle DoT burn ticks for floating combat text & training DPS
    for (const dotHit of enemyEvents.dotDamageDealt) {
      this.recordTrainingDamage(dotHit.enemy, dotHit.damage);
      this.gameFeel.spawnDamageNumber({
        x: dotHit.enemy.x,
        y: dotHit.enemy.y - dotHit.enemy.halfH - 4,
        damage: dotHit.damage,
        attackElement: "fire",
        rng: () => this.rng.next(),
      });
    }
    // Handle enemies killed by burn DoTs
    for (const deadEnemy of enemyEvents.killedByDot) {
      this.onEnemyDefeated(deadEnemy);
    }

    // Step projectiles & collisions
    this.stepProjectiles(dtSec, dtMs);

    // Enemy contact damage (skip if combat just paused for breakthrough)
    if (this.gamePhase === "playing") {
      this.checkEnemyContactDamage();
    }

    // Check wave advancement & room clear
    this.checkWaveAndRoomClear();
  }

  public getCameraTransform(): CameraTransform {
    const shake = this.gameFeel.getCameraShakeOffset();
    const roomW = this.currentRoom.world.widthPx;
    const roomH = this.currentRoom.world.heightPx;

    let camX = (roomW - this.viewportW) / 2;
    let camY = (roomH - this.viewportH) / 2;

    if (roomW > this.viewportW) {
      camX = Math.max(0, Math.min(roomW - this.viewportW, this.player.x - this.viewportW / 2));
    }
    if (roomH > this.viewportH) {
      camY = Math.max(0, Math.min(roomH - this.viewportH, this.player.y - this.viewportH / 2));
    }

    return {
      x: camX,
      y: camY,
      shakeX: shake.x,
      shakeY: shake.y,
      zoom: 1,
    };
  }

  /**
   * Builds the frozen read-only `HudStateSnapshot` consumed by `src/ui/index.ts`.
   */
  public buildHudSnapshot(): HudStateSnapshot {
    const weapons: WeaponSlotSnapshot[] = this.weaponSystem.allSlots.map((slot, idx) => {
      const isActive = idx === this.weaponSystem.activeSlotIndex;
      const innateSecondary =
        slot.config.secondaryElement && isPureWuXingElement(slot.config.secondaryElement)
          ? slot.config.secondaryElement
          : null;
      const infusedElement =
        this.spiritForgeSystem.getWeaponInfusedElement(slot.config.id) ?? innateSecondary;
      const affixCount = this.spiritForgeSystem.getWeaponAffixCount(slot.config.id);
      if (slot.isOverheatWeapon) {
        return {
          id: slot.config.id,
          name: slot.config.name,
          element: slot.config.element,
          artifactForm: slot.config.artifactForm,
          spriteId: slot.config.spriteId,
          magAmmo: Math.max(0, Math.round(100 - slot.heat)),
          magSize: 100,
          reserveAmmo: 0,
          infiniteAmmo: true,
          isReloading: slot.overheated,
          reloadProgress01: slot.overheated
            ? Math.min(1, Math.max(0, 1 - slot.heat / 100))
            : 0,
          isActive,
          infusedElement,
          affixCount,
        };
      }
      const isReloading = isActive && this.weaponSystem.isReloading;
      return {
        id: slot.config.id,
        name: slot.config.name,
        element: slot.config.element,
        artifactForm: slot.config.artifactForm,
        spriteId: slot.config.spriteId,
        magAmmo: slot.magazineAmmo,
        magSize: slot.maxMagazineSize,
        reserveAmmo: slot.reserveAmmo,
        infiniteAmmo: this.runMode === "training" || slot.config.infiniteAmmo,
        isReloading,
        reloadProgress01: isReloading
          ? Math.min(1, Math.max(0, this.weaponSystem.reloadProgress))
          : 0,
        isActive,
        infusedElement,
        affixCount,
      };
    });

    const aliveBosses = this.enemySystem.getAliveBosses();
    let boss: BossHudSnapshot | null = null;
    if (aliveBosses.length === 1) {
      const aliveBoss = aliveBosses[0]!;
      boss = {
        id: aliveBoss.config.id,
        name: aliveBoss.config.name,
        element: aliveBoss.config.element,
        hp: Math.ceil(aliveBoss.hp),
        maxHp: Math.ceil(aliveBoss.maxHp),
        shieldHp: Math.ceil(aliveBoss.shieldHp),
        shieldMaxHp: aliveBoss.maxShieldHp,
        shieldElement: aliveBoss.shieldHp > 0 ? aliveBoss.shieldElement : null,
        phaseIndex: aliveBoss.phaseIndex,
        totalPhases: aliveBoss.totalPhases,
      };
    } else if (aliveBosses.length > 1) {
      const primary = aliveBosses[0]!;
      const shielded = aliveBosses.find((b) => b.shieldHp > 0) ?? primary;
      let totalHp = 0;
      let totalMaxHp = 0;
      let maxPhase = 0;
      for (const b of aliveBosses) {
        totalHp += Math.ceil(b.hp);
        totalMaxHp += Math.ceil(b.maxHp);
        maxPhase = Math.max(maxPhase, b.phaseIndex);
      }
      boss = {
        id: primary.config.id,
        name: aliveBosses.map((b) => b.config.name).join(" & "),
        element: primary.config.element,
        hp: totalHp,
        maxHp: totalMaxHp,
        shieldHp: Math.ceil(shielded.shieldHp),
        shieldMaxHp: shielded.maxShieldHp,
        shieldElement: shielded.shieldHp > 0 ? shielded.shieldElement : null,
        phaseIndex: maxPhase,
        totalPhases: primary.totalPhases,
      };
    }

    const minimapRooms: MinimapRoomSnapshot[] = [];
    for (const roomState of this.rooms.values()) {
      const visibleDoors = roomState.world.doors
        .filter((d) => !d.isSecret || d.secretOpened)
        .map((d) => d.direction);
      minimapRooms.push({
        id: roomState.node.id,
        gridX: roomState.node.gridX,
        gridY: roomState.node.gridY,
        roomType: roomState.node.roomType,
        visited: roomState.visited,
        cleared: roomState.cleared,
        isCurrent: roomState.node.id === this.currentRoomId,
        doors: visibleDoors,
      });
    }

    const activeReactions: ReactionBadgeSnapshot[] = this.activeReactionBadges.map((b) => ({
      id: b.id,
      name: b.name,
      remainingMs: Math.max(0, Math.round(b.remainingMs)),
      durationMs: Math.max(1, Math.round(b.durationMs)),
    }));

    return {
      hp: this.player.halfHearts,
      maxHp: this.player.maxHalfHearts,
      armor: this.player.armor,
      blanks: this.blankSystem.blanks,
      keys: this.keys,
      coins: this.coins,
      characterId: this.characterConfig.id,
      characterName: this.characterConfig.name,
      spiritRoot: this.characterConfig.spiritRoot,
      weapons,
      activeItem: this.activeItemSystem.toSnapshot(),
      activeReactions,
      bannerText: this.bannerText,
      boss,
      minimap: {
        rooms: minimapRooms,
        currentRoomId: this.currentRoomId,
      },
      gamePhase: this.gamePhase,
      runStats: {
        floor: this.floorNumber,
        roomsCleared: this.roomsCleared,
        totalRooms: this.rooms.size,
        enemiesDefeated: this.enemiesDefeated,
        elapsedSec: Math.round(this.elapsedSec * 10) / 10,
        flawlessBoss: this.flawlessBoss,
        trueEnding: this.trueEnding,
        secretFloorEntered: this.secretFloorEntered,
      },
      hub:
        this.gamePhase === "hub"
          ? this.metaManager.buildHubSnapshot(this.bundle, {
              selectedRunMode: this.runMode,
              dailyDateKey: this.dailyDateKey,
              dailySeed: this.dailySeed,
              dailyAnomalies: this.getDailyAnomaliesPreview(),
            })
          : null,
      activeSynergies: this.synergyEngine.toBadges(),
      curseLevel: this.curseLevel,
      audioMuted: this.audioMuted,
      isTouchLayout: this.isTouchLayout,
      autoAimEnabled: this.autoAimEnabled,
      nearbyInteractable: this.gamePhase === "playing" ? this.detectNearbyInteractable() : null,
      floorName: this.currentFloorTheme.name,
      totalFloors: this.totalFloors,
      cultivation: this.cultivationSystem.toProgressSnapshot(),
      breakthrough:
        this.gamePhase === "breakthrough"
          ? this.cultivationSystem.toBreakthroughSnapshot()
          : null,
      runMode: this.runMode,
      activeGenerationLink: this.generationEngine.toSnapshot(),
      activeAnomalies: this.activeAnomalies.map(toTowerAnomalySnapshot),
      forge:
        this.gamePhase === "forge" && this.activeForgeStation
          ? this.spiritForgeSystem.buildSnapshot(
              this.activeForgeStation,
              this.weaponSystem.activeSlot.config,
              this.coins,
              this.getEffectiveForgePriceMultiplier(),
              () => this.rng.next(),
              {
                ownedWeaponIds: new Set(this.weaponSystem.allSlots.map((s) => s.config.id)),
                weaponsCatalog: this.bundle.weapons,
                fallbackWeaponsCatalog: V13_FALLBACK_GOD_WEAPON_BY_ID,
              },
            )
          : null,
      encounter:
        this.gamePhase === "encounter" && this.activeEncounterSession
          ? this.encounterSystem.buildSnapshot(
              this.activeEncounterSession,
              this.getEncounterPlayerState(),
            )
          : null,
      trainingDps:
        this.runMode === "training"
          ? this.trainingDpsTracker.toSnapshot(this.buildTrainingWeaponOptions())
          : null,
      gamepadConnected: this.gamepadConnected,
      isSecretFloor: this.isSecretFloor,
      chaosRiftAvailable: this.chaosRiftAvailable,
      activePet: this.petSystem ? this.petSystem.toHudSnapshot() : null,
    };
  }

  public applyPlayerDamage(halfHeartDamage: number): void {
    if (halfHeartDamage <= 0 || this.player.dead || this.gamePhase !== "playing") {
      return;
    }

    this.player.hitFlashMs = 80;
    this.player.hurtInvulnMs = 900;
    this.gameFeel.triggerDirectionalShake(0, 1, 5, 130);

    // Track flawless Boss fight integrity (any armor or HP hit voids flawless)
    if (this.currentRoom.node.roomType === "boss" && !this.currentRoom.cleared) {
      this.currentRoom.bossDamageTaken += halfHeartDamage;
    }

    // Armor absorbs hit and triggers passive armor-break Blank (canOpenSecret: false)
    if (this.player.armor > 0) {
      this.player.armor -= 1;
      this.emitAudioEvent({ type: "player_hurt", armorBroken: true });
      const synBlankRadius = 360 + this.synergyEngine.effects.blankRadiusBonusPx;
      this.blankSystem.trigger({
        originX: this.player.x,
        originY: this.player.y,
        projectilePool: this.projectilePool,
        enemies: this.enemySystem.allEnemies,
        consumeBlank: false,
        canOpenSecret: false,
        effectRadiusPx: synBlankRadius,
      });
      this.gameFeel.spawnShockwave(this.player.x, this.player.y, 200, PALETTE.ui.armor, 220);
      if (this.characterConfig.stats.armorOnly && this.player.armor <= 0) {
        this.player.dead = true;
        this.gamePhase = "gameover";
        this.settleCurrentRunRewards();
        this.recordModeRunEnd(false);
        this.emitAudioEvent({ type: "gameover" });
      }
      return;
    }

    this.emitAudioEvent({ type: "player_hurt", armorBroken: false });

    if (this.characterConfig.stats.armorOnly) {
      this.player.dead = true;
      this.gamePhase = "gameover";
      this.settleCurrentRunRewards();
      this.recordModeRunEnd(false);
      this.emitAudioEvent({ type: "gameover" });
      return;
    }

    this.player.halfHearts = Math.max(0, this.player.halfHearts - halfHeartDamage);
    if (this.player.halfHearts <= 0) {
      this.player.dead = true;
      this.gamePhase = "gameover";
      this.settleCurrentRunRewards();
      this.recordModeRunEnd(false);
      this.emitAudioEvent({ type: "gameover" });
    }
  }

  public render(renderer: IRenderer): void {
    if (this.gamePhase === "hub") {
      this.renderHubBackdrop(renderer);
      return;
    }

    const camera = this.getCameraTransform();
    const floorPalette = this.currentFloorTheme.tilePalette;
    renderer.setFloorTilePalette?.(floorPalette);
    renderer.beginFrame(floorPalette.pit ?? PALETTE.background.pit, camera);

    // 1. Room tiles (real PNG sprites or floor ecological palette fallback) + dynamic elemental terrain overlays
    this.currentRoom.world.render(renderer, this.tickCounter, this.spikesExtended);
    this.currentRoom.terrainSystem.renderOverlays(renderer, this.tickCounter);

    // 2. Floor decals (casings, lava/pressure zones, Xumi slow fields, frost clones, thunder warnings, exit formation)
    this.gameFeel.renderFloorLayer(renderer);
    this.renderHazardZones(renderer);
    this.renderSlowFields(renderer);
    this.renderFrostClones(renderer);
    this.renderPendingThunderStrikes(renderer);
    this.renderExitFormation(renderer);
    this.renderChaosRift(renderer);

    // 3. Static & interactive props (pillars, tables, furnaces, chests, shop, dao altar)
    this.renderRoomProps(renderer);

    // 4. Dropped pickups
    this.renderPickups(renderer);

    // 5. Enemies & Boss (real PNG sprites + telegraph lasers + WuXing shield & marks + Mimic warning)
    this.renderEnemies(renderer);

    // 6. Player + Sword Ward aura + Fire Crow familiar + Active WuXing Companion Pet + Overheat/Charge bars + 360° separated weapon sprite
    this.renderPlayer(renderer);
    this.renderFireCrow(renderer);
    this.renderActivePet(renderer);

    // 7. Projectiles (real PNG sprites rotated along velocity, fallback to high-contrast rings)
    const projFrame = Math.floor(this.tickCounter / 5) % 2;
    this.projectilePool.forEachActive((proj) => {
      renderer.drawProjectile({
        x: proj.x,
        y: proj.y,
        radiusPx: proj.radiusPx,
        faction: proj.faction,
        element: proj.config.element,
        coreColor: proj.config.coreColor,
        outlineColor: proj.config.outlineColor,
        spriteId: proj.config.spriteId,
        rotationRad: Math.atan2(proj.vy, proj.vx),
        frameIndex: projFrame,
      });
    });

    // 8. Combat VFX overlay (muzzle flash sprites, 5 WuXing reaction VFX sprites, lightning bolts, sparks, shockwaves)
    this.renderLightningVfx(renderer);
    this.gameFeel.renderOverlayLayer(renderer);

    // 9. Optional lightweight Canvas debug overlay (F2 toggle, OFF by default)
    if (this.debugOverlayEnabled) {
      this.renderDebugOverlay(renderer);
    }

    renderer.endFrame();
  }

  private initializeRun(seed: number | string, initOpts?: { enterHub?: boolean }): void {
    const effectiveSeed = this.runMode === "daily" ? this.dailySeed : seed;
    this.rng = createSeededRng(effectiveSeed);
    const maxNonEndlessFloor = Math.max(this.standardFloorCount, 4);
    this.floorNumber =
      this.runMode === "endless"
        ? Math.max(1, this.initialFloorNumber)
        : Math.max(1, Math.min(maxNonEndlessFloor, this.initialFloorNumber));
    this.isSecretFloor =
      this.runMode !== "endless" &&
      this.runMode !== "training" &&
      this.floorNumber >= 4;
    this.secretFloorEntered = this.isSecretFloor;
    this.trueEnding = false;
    this.carriedNpcBlessingId = null;
    this.currentFloorTheme = this.resolveFloorTheme(this.floorNumber, this.isSecretFloor);
    this.tickCounter = 0;
    this.nextEntityUid = 1;
    this.nextZoneId = 1;
    this.elapsedSec = 0;
    this.spikeCycleMs = 0;
    this.playerAnimTimeMs = 0;
    this.doorTransitionCooldownMs = 0;
    this.frostCloneCooldownMs = 0;
    this.critAmmoRefundCooldownMs = 0;
    this.killArmorCooldownMs = 0;
    this.blankCooldownRemainingMs = 0;
    this.isCurrentFloorDoubleBoss = false;
    this.activeForgeStation = null;
    this.activeEncounterSession = null;
    this.trainingDummy = null;
    this.activatedSynergyIdsThisRun.clear();
    this.recordedDefeatedBossFloors.clear();
    this.dailyRecordSettled = false;
    this.roomsCleared = 0;
    this.enemiesDefeated = 0;
    this.flawlessBoss = false;
    this.bossDefeated = false;
    this.baseCurseLevel = 0;
    this.curseLevel = 0;
    this.lastSettledDaoEssence = 0;
    this.settledRoomsCleared = 0;
    this.settledBossFloors.clear();
    this.gamePhase = initOpts?.enterHub ? "hub" : "playing";
    this.bannerText = null;
    this.bannerRemainingMs = 0;
    this.activeReactionBadges.length = 0;
    this.activeHazardZones.length = 0;
    this.slowFields.length = 0;
    this.frostClones.length = 0;
    this.pendingThunderStrikes.length = 0;
    this.activeLightningVfx.length = 0;
    this.reactionEvents.length = 0;
    this.ownedPassiveItems.length = 0;
    this.reactionModifiers.length = 0;
    this.pendingAudioEvents.length = 0;
    this.activeAnomalies = [];
    this.anomalyModifiers = NEUTRAL_TOWER_ANOMALY_MODIFIERS;

    const blessings = this.metaManager.getActiveBlessings();

    this.modifiers = {
      damageMultiplier: 1,
      fireRateMultiplier: 1,
      reloadTimeMultiplier: 1,
      spreadMultiplier: 1,
      moveSpeedMultiplier: 1,
      projectileSpeedMultiplier: 1,
      shopDiscountRatio: blessings.shopDiscountBonus,
      counterMultiplierBonus: 0,
      reactionDamageBonus: 0,
      projectilePierceBonus: 0,
      projectileBounceBonus: 0,
      homingStrengthDegPerSec: 0,
      dodgeInvulnerableBonusMs: 0,
      extraActiveItemSlots: 0,
    };

    // Build starting weapons from character loadout (or explicit override)
    const startWeaponIds =
      this.startingWeaponIds && this.startingWeaponIds.length > 0
        ? [...this.startingWeaponIds]
        : [
            this.characterConfig.loadout.primaryWeaponId,
            ...(this.characterConfig.loadout.secondaryWeaponId
              ? [this.characterConfig.loadout.secondaryWeaponId]
              : []),
          ];
    const startWeapons: WeaponConfig[] = [];
    for (const wid of startWeaponIds) {
      const cfg = this.bundle.weapons.get(wid);
      if (cfg) startWeapons.push(cfg);
    }
    if (startWeapons.length === 0) {
      const firstWpn = [...this.bundle.weapons.values()][0];
      if (!firstWpn) {
        throw new Error("GameDataBundle contains no weapons");
      }
      startWeapons.push(firstWpn);
    }

    // Prepare deterministic drop queues gated by meta-unlocks
    const ownedSet = new Set(startWeapons.map((w) => w.id));
    const charExclusiveWeaponIds = new Set<string>(
      [...this.bundle.characters.values()].map((c) => c.loadout.primaryWeaponId),
    );
    const charExclusivePassiveIds = new Set<string>(
      [...this.bundle.characters.values()].flatMap((c) => c.loadout.passiveItemIds),
    );

    this.weaponDropQueue = [...this.bundle.weapons.values()]
      .filter(
        (w) =>
          !ownedSet.has(w.id) &&
          !charExclusiveWeaponIds.has(w.id) &&
          this.metaManager.isTargetUnlocked("weapon", w.id),
      )
      .map((w) => w.id);

    this.treasureDropQueue = [...this.bundle.items.values()]
      .filter(
        (it) =>
          (it.itemType === "passive" || (it.itemType === "relic" && it.cultivationCategory !== "dao_fruit")) &&
          !this.characterConfig.loadout.passiveItemIds.includes(it.id) &&
          !charExclusivePassiveIds.has(it.id) &&
          this.metaManager.isTargetUnlocked("item", it.id),
      )
      .map((it) => it.id);

    this.dodgeRoll = new DodgeRollMachine(this.characterConfig.dodgeRoll);
    this.weaponSystem = new WeaponSystem(
      startWeapons,
      this.bundle.projectiles,
      () => this.rng.next(),
    );
    this.blankSystem = new BlankSystem(
      this.characterConfig.stats.startingBlanks,
      Math.max(
        this.characterConfig.stats.minBlanksPerFloor,
        this.currentFloorTheme.minBlanksPerFloor,
      ),
    );
    this.blankSystem.refillForNewFloor();

    const activeSlotsCap = Math.max(1, this.characterConfig.stats.activeItemSlots);
    const activeId = this.characterConfig.loadout.activeItemIds[0];
    const initialActive = activeId ? (this.bundle.items.get(activeId) ?? null) : null;
    this.activeItemSystem = new ActiveItemSystem(initialActive, activeSlotsCap);
    for (let i = 1; i < this.characterConfig.loadout.activeItemIds.length; i++) {
      const extraId = this.characterConfig.loadout.activeItemIds[i]!;
      const extraItem = this.bundle.items.get(extraId);
      if (extraItem) {
        this.activeItemSystem.equip(extraItem, true);
      }
    }
    this.activeItemSystem.selectSlot(0);

    this.enemySystem = new EnemySystem(this.bundle.projectiles, () => this.rng.next());
    this.projectilePool = new ProjectilePool(this.projectilePoolCapacity);
    this.gameFeel = new GameFeelSystem();
    this.damagePipeline = new DamagePipeline();
    this.elementEngine = new ElementReactionEngine(this.bundle.elementReactions);
    this.synergyEngine = new SynergyEngine(this.bundle.synergies);
    this.cultivationSystem = new CultivationSystem(
      this.bundle.cultivationArts,
      () => this.rng.next(),
    );
    this.generationEngine = new GenerationCycleEngine(this.bundle.forgeAffixes);
    this.spiritForgeSystem = new SpiritForgeSystem(
      this.bundle.forgeAffixes,
      this.bundle.weaponFusions,
    );
    this.encounterSystem = new EncounterSystem(this.bundle.encounters, () => this.rng.next());
    this.trainingDpsTracker = new TrainingDpsTracker();
    const resolvedPetId =
      this.petIdOverride !== undefined ? this.petIdOverride : this.metaManager.selectedPetId;
    this.petSystem = new PetSystem(this.bundle.pets, resolvedPetId);
    this.syncPetSynergy();

    // Training Range mode: independent safe single-room arena with immortal WuXing Star Dummy & infinite reserve ammo
    if (this.runMode === "training") {
      this.weaponSystem.forceInfiniteReserve = true;
      this.activeAnomalies = [];
      this.anomalyModifiers = NEUTRAL_TOWER_ANOMALY_MODIFIERS;
      this.keys = this.characterConfig.stats.startingKeys;
      this.coins = this.characterConfig.stats.startingCoins;
      const trainingMaxHp = this.characterConfig.stats.armorOnly
        ? 0
        : this.characterConfig.stats.maxHalfHearts;
      this.player = {
        x: 0,
        y: 0,
        halfHearts: trainingMaxHp,
        maxHalfHearts: trainingMaxHp,
        armor: this.characterConfig.stats.startingArmor,
        hurtInvulnMs: 0,
        hitFlashMs: 0,
        facingAngleRad: 0,
        lastMoveDir: { x: 1, y: 0 },
        lastSafePos: { x: 0, y: 0 },
        recoilVx: 0,
        recoilVy: 0,
        dead: false,
      };
      for (const passiveId of this.characterConfig.loadout.passiveItemIds) {
        const passive = this.bundle.items.get(passiveId);
        if (passive) {
          this.applyPassiveOrRelicItem(passive, false);
        }
      }
      this.recalculateSynergies(false);
      this.fireCrow = this.hasFireCrow
        ? { x: 0, y: 0, orbitAngleRad: 0, warnedMimicId: null }
        : null;

      const arenaTemplate = createTrainingArenaRoomTemplate();
      const arenaNode: GeneratedRoomNode = {
        id: "room_training_arena",
        gridX: 0,
        gridY: 0,
        roomType: "start",
        template: arenaTemplate,
        doors: [],
        distanceFromStart: 0,
      };
      this.layout = {
        seed: this.rng.seed,
        floorNumber: 1,
        rooms: new Map([[arenaNode.id, arenaNode]]),
        startRoomId: arenaNode.id,
        bossRoomId: arenaNode.id,
        secretRoomId: "",
      };
      this.rooms = new Map<string, RoomRuntimeState>([
        [arenaNode.id, this.buildRoomRuntimeState(arenaNode)],
      ]);
      this.enterRoom(arenaNode.id);

      // Position player on the left and immortal WuXing Star Dummy on the center-right
      const s = TILE_SIZE;
      this.player.x = 4 * s + s / 2;
      this.player.y = 5 * s + s / 2;
      this.player.lastSafePos = { x: this.player.x, y: this.player.y };

      const dummyCfg = createTrainingDummyEnemyConfig("none");
      const dummy = this.enemySystem.spawn(
        `training_dummy_${this.nextEntityUid++}`,
        dummyCfg,
        8 * s + s / 2,
        5 * s + s / 2,
      );
      dummy.isImmortal = true;
      dummy.configureTrainingElement("none");
      this.trainingDummy = dummy;
      this.currentRoom.cleared = false;
      this.recordCodexAndNotify("weapon", this.weaponSystem.activeSlot.config.id);
      return;
    }

    // Resolve floor Tower Anomalies before building rooms & applying floor-start bonuses
    this.refreshFloorAnomalies();

    // Apply selected rescued Sect NPC pre-run free blessing (docs/v1.2-s1-contract.md §1.2)
    const npcBlessing = this.metaManager.getSelectedNpcBlessing(this.bundle.encounters.hubNpcs);
    this.carriedNpcBlessingId = npcBlessing ? npcBlessing.blessingId : null;
    const npcEff = npcBlessing?.blessingEffects;
    if (npcEff) {
      if ((npcEff.starterWeaponDamageBonus ?? 0) > 0) {
        this.modifiers.damageMultiplier *= 1 + (npcEff.starterWeaponDamageBonus ?? 0);
      }
      if ((npcEff.fireRateBonus ?? 0) > 0) {
        this.modifiers.fireRateMultiplier *= 1 + (npcEff.fireRateBonus ?? 0);
      }
      if ((npcEff.shopDiscountBonus ?? 0) > 0) {
        this.modifiers.shopDiscountRatio = Math.min(
          0.5,
          this.modifiers.shopDiscountRatio + (npcEff.shopDiscountBonus ?? 0),
        );
      }
      if ((npcEff.startingBlanksBonus ?? 0) > 0) {
        this.blankSystem.addBlanks(Math.floor(npcEff.startingBlanksBonus ?? 0));
      }
    }

    this.keys =
      this.characterConfig.stats.startingKeys +
      blessings.startingKeysBonus +
      Math.max(0, Math.floor(npcEff?.startingKeysBonus ?? 0));
    this.coins =
      this.characterConfig.stats.startingCoins +
      blessings.startingCoinsBonus +
      Math.max(0, Math.floor(npcEff?.startingCoinsBonus ?? 0));

    const npcMaxHpBonus = Math.max(0, Math.floor(npcEff?.maxHalfHeartsBonus ?? 0));
    const baseMaxHp = this.characterConfig.stats.armorOnly
      ? 0
      : this.characterConfig.stats.maxHalfHearts + blessings.maxHalfHeartsBonus + npcMaxHpBonus;
    const armorOnlyNpcHpConversion =
      this.characterConfig.stats.armorOnly && npcMaxHpBonus > 0
        ? Math.max(1, Math.ceil(npcMaxHpBonus / 2))
        : 0;

    this.player = {
      x: 0,
      y: 0,
      halfHearts: baseMaxHp,
      maxHalfHearts: baseMaxHp,
      armor:
        this.characterConfig.stats.startingArmor +
        blessings.startingArmorBonus +
        Math.max(0, Math.floor(npcEff?.startingArmorBonus ?? 0)) +
        armorOnlyNpcHpConversion,
      hurtInvulnMs: 0,
      hitFlashMs: 0,
      facingAngleRad: 0,
      lastMoveDir: { x: 1, y: 0 },
      lastSafePos: { x: 0, y: 0 },
      recoilVx: 0,
      recoilVy: 0,
      dead: false,
    };

    // Apply character starting passive items (e.g. item_metal_sword_heart / fire_crow / wanderer_pouch / golem_core)
    for (const passiveId of this.characterConfig.loadout.passiveItemIds) {
      const passive = this.bundle.items.get(passiveId);
      if (passive) {
        this.applyPassiveOrRelicItem(passive, false);
      }
    }

    // Evaluate initial synergies & apply floor-start synergy + anomaly blank bonuses
    this.recalculateSynergies(false);
    const anomalyExtraBlanks =
      this.anomalyModifiers.blankCooldownBonusSec < 0
        ? Math.max(1, Math.round(-this.anomalyModifiers.blankCooldownBonusSec))
        : 0;
    if (this.synergyEngine.effects.extraBlankOnFloorStart + anomalyExtraBlanks > 0) {
      this.blankSystem.addBlanks(
        this.synergyEngine.effects.extraBlankOnFloorStart + anomalyExtraBlanks,
      );
    }

    // Initialize Fire Crow familiar if character / passive grants it
    this.fireCrow = this.hasFireCrow
      ? { x: 0, y: 0, orbitAngleRad: 0, warnedMimicId: null }
      : null;

    // Generate procedural floor layout & instantiate all rooms
    this.layout = generateFloorLayout(this.rng.seed, this.getRoomTemplatesForCurrentFloor(), {
      floorNumber: this.floorNumber,
      combatRoomCount: this.floorNumber > 1 ? this.currentFloorTheme.combatRoomCount : undefined,
      roomTemplateTags: this.currentFloorTheme.roomTemplateTags,
    });
    this.rooms = new Map<string, RoomRuntimeState>();
    for (const node of this.layout.rooms.values()) {
      this.rooms.set(node.id, this.buildRoomRuntimeState(node));
    }

    this.enterRoom(this.layout.startRoomId);
    if (!initOpts?.enterHub) {
      for (const slot of this.weaponSystem.allSlots) {
        this.recordCodexAndNotify("weapon", slot.config.id);
      }
      if (this.petSystem.activePet) {
        this.recordCodexAndNotify("pet", this.petSystem.activePet.id);
        if (this.startPetExp > 0) {
          this.grantPetExp(this.startPetExp);
        }
      }
      if (this.runMode === "endless") {
        this.metaManager.recordEndlessFloorReached(this.floorNumber);
        this.setMaxAchievementAndNotify("endless_best_floor", this.floorNumber);
      } else if (this.floorNumber > 1) {
        this.metaManager.recordFloorReached(this.floorNumber);
      }
      if (this.floorNumber > 1 || this.activeAnomalies.length > 0) {
        const anomalySuffix =
          this.activeAnomalies.length > 0
            ? ` · 异象【${this.activeAnomalies.map((a) => a.name).join(" / ")}】`
            : "";
        const floorPrefix = this.isSecretFloor
          ? `隐藏第${toChineseFloorNumeral(this.floorNumber)}重`
          : `第${toChineseFloorNumeral(this.floorNumber)}重`;
        this.setBanner(
          `${floorPrefix} · ${this.currentFloorTheme.name}${anomalySuffix}`,
          3200,
        );
      }
    }
    if (initOpts?.enterHub) {
      this.bannerText = null;
      this.bannerRemainingMs = 0;
      this.pendingAudioEvents.length = 0;
    }
  }

  private buildRoomRuntimeState(node: GeneratedRoomNode): RoomRuntimeState {
    const activeDoors: RoomDoorRuntime[] = [];
    for (const edge of node.doors) {
      const tmplDoor = node.template.doors.find((d) => d.direction === edge.direction);
      if (!tmplDoor) continue;
      activeDoors.push({
        direction: edge.direction,
        tileX: tmplDoor.tileX,
        tileY: tmplDoor.tileY,
        widthTiles: tmplDoor.widthTiles ?? 2,
        targetRoomId: edge.targetRoomId,
        isSecret: edge.isSecret,
        secretRevealed: false,
        secretOpened: false,
        locked: false,
      });
    }

    const world = new RoomWorld(node.template, activeDoors, this.currentFloorTheme);
    const s = world.tileSize;
    const tableSystem = new TableSystem(32);
    tableSystem.loadFromProps(node.template.props, s);
    const terrainSystem = new TerrainSystem(world);

    const furnaces: AlchemyFurnaceRuntime[] = [];
    const chests: SpiritChestRuntime[] = [];
    const shopOffers: ShopOfferRuntime[] = [];
    const altars: DaoAltarRuntime[] = [];
    const forges: SpiritForgeStationRuntime[] = [];
    const encounters: EncounterShrineRuntime[] = [];
    const pillars: PillarRuntime[] = [];
    const mimicAmbushSpawns: Array<{ x: number; y: number; spawned: boolean }> = [];
    let exitFormation: ExitFormationRuntime | null = null;
    let chaosRift: ChaosRiftRuntime | null = null;

    const shopCatalog = this.buildShopCatalog();
    let shopOfferIdx = 0;

    for (const prop of node.template.props) {
      const wTiles = prop.widthTiles ?? 1;
      const hTiles = prop.heightTiles ?? 1;
      const wx = prop.tileX * s + (wTiles * s) / 2;
      const wy = prop.tileY * s + (hTiles * s) / 2;

      if (prop.propType === "alchemy_furnace") {
        const dur = prop.durability ?? 4;
        furnaces.push({
          id: `furnace_${this.nextEntityUid++}`,
          x: wx,
          y: wy,
          radiusPx: 10,
          durability: dur,
          maxDurability: dur,
          destroyed: false,
          hitFlashMs: 0,
        });
      } else if (prop.propType === "chest_artifact" || prop.propType === "chest_treasure") {
        // Tower Anomaly `mimicChanceBonus` may mutate dungeon chests into disguised Chest Mimics!
        if (
          this.anomalyModifiers.mimicChanceBonus > 0 &&
          this.bundle.enemies.has("enemy_chest_mimic") &&
          this.rng.next() < this.anomalyModifiers.mimicChanceBonus
        ) {
          mimicAmbushSpawns.push({ x: wx, y: wy, spawned: false });
        } else {
          chests.push({
            id: `chest_${this.nextEntityUid++}`,
            propType: prop.propType,
            x: wx,
            y: wy,
            locked: prop.locked ?? true,
            opened: false,
            jammed: false,
          });
        }
      } else if (prop.propType === "shop_pedestal") {
        const entry = shopCatalog[shopOfferIdx % shopCatalog.length];
        shopOfferIdx += 1;
        if (entry) {
          shopOffers.push({
            id: `shop_${this.nextEntityUid++}`,
            x: wx,
            y: wy,
            itemId: entry.itemId,
            weaponId: entry.weaponId,
            name: entry.name,
            spriteId: entry.spriteId,
            priceCoins: entry.priceCoins,
            sold: false,
          });
        }
      } else if (prop.propType === "dao_altar") {
        altars.push({
          id: `altar_${this.nextEntityUid++}`,
          x: wx,
          y: wy,
          used: false,
        });
      } else if (prop.propType === "spirit_forge") {
        forges.push(
          this.spiritForgeSystem.createStation(`forge_${this.nextEntityUid++}`, wx, wy),
        );
      } else if (prop.propType === "encounter_shrine") {
        const pickedEnc = this.encounterSystem.selectEncounterForRoom({
          floorNumber: this.floorNumber,
          rescuedNpcIds: this.metaManager.rescuedNpcIds,
          forceEncounterId: this.debugEncounterId,
        });
        if (pickedEnc) {
          encounters.push({
            id: `encounter_${this.nextEntityUid++}`,
            x: wx,
            y: wy,
            encounterId: pickedEnc.id,
            used: false,
          });
        }
      } else if (prop.propType === "pillar") {
        pillars.push({
          x: prop.tileX * s,
          y: prop.tileY * s,
          widthPx: wTiles * s,
          heightPx: hTiles * s,
        });
      } else if (prop.propType === "exit_formation") {
        exitFormation = {
          x: wx,
          y: wy,
          active: false,
        };
      } else if (prop.propType === "chaos_rift") {
        chaosRift = {
          x: wx,
          y: wy,
          active: false,
        };
      }
    }

    // Reserve a clear, non-overlapping anchor for the Floor 3 Boss Chaos Rift (`chaos_rift`)
    if (
      !chaosRift &&
      node.roomType === "boss" &&
      !this.isSecretFloor &&
      this.floorNumber === this.standardFloorCount &&
      (this.runMode === "standard" || this.runMode === "daily")
    ) {
      const exitRefX = exitFormation ? exitFormation.x : world.widthPx / 2;
      const exitRefY = exitFormation ? exitFormation.y : s * 2.5;
      const exitTx = Math.floor(exitRefX / s);
      const exitTy = Math.floor(exitRefY / s);
      const centerTx = Math.floor(node.template.widthTiles / 2);
      const centerTy = Math.floor(node.template.heightTiles / 2);
      const riftCandidates: Array<[number, number]> = [
        [exitTx + 3, exitTy + 1],
        [exitTx - 3, exitTy + 1],
        [exitTx + 3, exitTy],
        [exitTx - 3, exitTy],
        [centerTx + 3, centerTy - 2],
        [centerTx - 3, centerTy - 2],
      ];
      let riftPos: Vec2 | null = null;
      for (const [tx, ty] of riftCandidates) {
        if (tx <= 1 || ty <= 1 || tx >= node.template.widthTiles - 2 || ty >= node.template.heightTiles - 2) {
          continue;
        }
        const cx = tx * s + s / 2;
        const cy = ty * s + s / 2;
        if (!world.isCompletelySafeFloor(cx, cy, 10, 10)) continue;
        if (Math.hypot(cx - exitRefX, cy - exitRefY) < 48) continue;
        if (pillars.some((pl) => cx >= pl.x - 6 && cx <= pl.x + pl.widthPx + 6 && cy >= pl.y - 6 && cy <= pl.y + pl.heightPx + 6)) {
          continue;
        }
        riftPos = { x: cx, y: cy };
        break;
      }
      if (!riftPos) {
        riftPos = {
          x: Math.min(world.widthPx - s * 2.5, exitRefX + s * 3),
          y: Math.min(world.heightPx - s * 2.5, exitRefY + s),
        };
      }
      chaosRift = {
        x: riftPos.x,
        y: riftPos.y,
        active: false,
      };
    }

    // Ensure every special room (or start room when ?forge=1 debug mode is enabled) hosts a Nine-Heavens Spirit Forge
    if (
      forges.length === 0 &&
      (node.roomType === "special" || (this.debugForgeInStartRoom && node.roomType === "start"))
    ) {
      const centerTx = Math.floor(node.template.widthTiles / 2);
      const centerTy = Math.floor(node.template.heightTiles / 2);
      const candidates: Array<[number, number]> =
        node.roomType === "start"
          ? [
              [centerTx + 2, centerTy],
              [centerTx - 2, centerTy],
              [centerTx, centerTy - 2],
              [centerTx, centerTy + 2],
            ]
          : [
              [centerTx, centerTy - 2],
              [centerTx - 2, centerTy],
              [centerTx + 2, centerTy],
              [centerTx, centerTy + 2],
              [centerTx, centerTy],
            ];
      let placedPos: Vec2 | null = null;
      for (const [tx, ty] of candidates) {
        if (tx <= 0 || ty <= 0 || tx >= node.template.widthTiles - 1 || ty >= node.template.heightTiles - 1) {
          continue;
        }
        const cx = tx * s + s / 2;
        const cy = ty * s + s / 2;
        if (!world.isCompletelySafeFloor(cx, cy, 8, 8)) continue;
        if (altars.some((a) => Math.hypot(a.x - cx, a.y - cy) < s * 1.4)) continue;
        if (pillars.some((pl) => cx >= pl.x && cx <= pl.x + pl.widthPx && cy >= pl.y && cy <= pl.y + pl.heightPx)) {
          continue;
        }
        placedPos = { x: cx, y: cy };
        break;
      }
      if (!placedPos) {
        placedPos = { x: centerTx * s + s / 2, y: Math.max(s * 2, (centerTy - 2) * s + s / 2) };
      }
      forges.push(
        this.spiritForgeSystem.createStation(
          `forge_${this.nextEntityUid++}`,
          placedPos.x,
          placedPos.y,
        ),
      );
    }

    // Ensure every special room (or start room when ?encounter=1 debug mode is enabled) hosts an Encounter Shrine
    if (
      this.runMode !== "training" &&
      encounters.length === 0 &&
      (node.roomType === "special" || (this.debugEncounterInStartRoom && node.roomType === "start"))
    ) {
      const pickedEnc = this.encounterSystem.selectEncounterForRoom({
        floorNumber: this.floorNumber,
        rescuedNpcIds: this.metaManager.rescuedNpcIds,
        forceEncounterId: this.debugEncounterId,
      });
      if (pickedEnc) {
        const centerTx = Math.floor(node.template.widthTiles / 2);
        const centerTy = Math.floor(node.template.heightTiles / 2);
        const candidates: Array<[number, number]> =
          node.roomType === "start"
            ? [
                [centerTx - 2, centerTy],
                [centerTx + 2, centerTy],
                [centerTx, centerTy + 2],
                [centerTx, centerTy - 2],
              ]
            : [
                [centerTx, centerTy + 2],
                [centerTx + 2, centerTy],
                [centerTx - 2, centerTy],
                [centerTx, centerTy - 2],
                [centerTx + 2, centerTy + 2],
              ];
        let placedPos: Vec2 | null = null;
        for (const [tx, ty] of candidates) {
          if (tx <= 0 || ty <= 0 || tx >= node.template.widthTiles - 1 || ty >= node.template.heightTiles - 1) {
            continue;
          }
          const cx = tx * s + s / 2;
          const cy = ty * s + s / 2;
          if (!world.isCompletelySafeFloor(cx, cy, 8, 8)) continue;
          if (altars.some((a) => Math.hypot(a.x - cx, a.y - cy) < s * 1.4)) continue;
          if (forges.some((f) => Math.hypot(f.x - cx, f.y - cy) < s * 1.4)) continue;
          if (pillars.some((pl) => cx >= pl.x && cx <= pl.x + pl.widthPx && cy >= pl.y && cy <= pl.y + pl.heightPx)) {
            continue;
          }
          placedPos = { x: cx, y: cy };
          break;
        }
        if (!placedPos) {
          placedPos = {
            x: Math.max(s * 2, (centerTx - 2) * s + s / 2),
            y: Math.min(world.heightPx - s * 2, (centerTy + 2) * s + s / 2),
          };
        }
        encounters.push({
          id: `encounter_${this.nextEntityUid++}`,
          x: placedPos.x,
          y: placedPos.y,
          encounterId: pickedEnc.id,
          used: false,
        });
      }
    }

    const isNonCombatCleared = node.template.waves.length === 0;

    return {
      node,
      world,
      tableSystem,
      terrainSystem,
      furnaces,
      chests,
      shopOffers,
      altars,
      forges,
      encounters,
      pillars,
      exitFormation,
      chaosRift,
      pickups: [],
      mimicAmbushSpawns,
      visited: false,
      cleared: isNonCombatCleared,
      nextWaveCursor: 0,
      pendingSpawns: [],
      bossDamageTaken: 0,
    };
  }

  private buildShopCatalog(): Array<{
    itemId: string | null;
    weaponId: string | null;
    name: string;
    spriteId: string;
    priceCoins: number;
  }> {
    const preferredIds = [
      "item_spirit_heart_full",
      "item_qi_armor",
      "item_jade_key",
      "item_blank_talisman",
      "item_ammo_pouch",
      "item_xuanbing_tassel",
    ];
    const catalog: Array<{
      itemId: string | null;
      weaponId: string | null;
      name: string;
      spriteId: string;
      priceCoins: number;
    }> = [];

    for (const id of preferredIds) {
      const it = this.bundle.items.get(id);
      if (it && this.metaManager.isTargetUnlocked("item", it.id)) {
        catalog.push({
          itemId: it.id,
          weaponId: null,
          name: it.name,
          spriteId: it.spriteId,
          priceCoins: Math.max(8, it.shopPriceCoins ?? 20),
        });
      }
    }

    // Append unlocked meta-progression items/weapons into shop pool
    for (const entry of this.metaManager.config.unlocks) {
      if (entry.defaultUnlocked || !this.metaManager.isUnlockOwned(entry.id)) {
        continue;
      }
      if (entry.category === "item") {
        const it = this.bundle.items.get(entry.targetId);
        if (it && !catalog.some((c) => c.itemId === it.id)) {
          catalog.push({
            itemId: it.id,
            weaponId: null,
            name: it.name,
            spriteId: it.spriteId,
            priceCoins: Math.max(15, it.shopPriceCoins ?? 45),
          });
        }
      } else if (entry.category === "weapon") {
        const wpn = this.bundle.weapons.get(entry.targetId);
        if (wpn && !catalog.some((c) => c.weaponId === wpn.id)) {
          catalog.push({
            itemId: null,
            weaponId: wpn.id,
            name: wpn.name,
            spriteId: wpn.spriteId,
            priceCoins: 55,
          });
        }
      }
    }

    // Higher floors boost appearance of high-rarity (blue/purple/gold) weapons & items in shop pedestals
    const highRarityBonus = this.currentFloorTheme?.shopHighRarityBonus ?? 0;
    if (highRarityBonus > 0) {
      const highTierEntries: typeof catalog = [];
      for (const it of this.bundle.items.values()) {
        if (
          (it.rarity === "blue" || it.rarity === "purple" || it.rarity === "gold") &&
          it.cultivationCategory !== "dao_fruit" &&
          (it.itemType === "passive" || it.itemType === "active" || it.itemType === "relic") &&
          this.metaManager.isTargetUnlocked("item", it.id) &&
          !catalog.some((c) => c.itemId === it.id)
        ) {
          highTierEntries.push({
            itemId: it.id,
            weaponId: null,
            name: it.name,
            spriteId: it.spriteId,
            priceCoins: Math.max(30, it.shopPriceCoins ?? 55),
          });
        }
      }
      if (highTierEntries.length > 0 && this.rng.next() < 0.5 + highRarityBonus) {
        const featured = highTierEntries[this.rng.int(0, highTierEntries.length - 1)]!;
        catalog.unshift(featured);
      }
    }
    return catalog;
  }

  private sampleFloorPoolEnemyId(roomCounts: Map<string, number>): string | null {
    const pool = this.currentFloorTheme?.enemyPool ?? [];
    const eligible = pool.filter((entry) => {
      if (!this.resolveEnemyConfig(entry.enemyId)) return false;
      const used = roomCounts.get(entry.enemyId) ?? 0;
      if (entry.maxPerRoom !== undefined && used >= entry.maxPerRoom) {
        return false;
      }
      return entry.weight > 0;
    });
    if (eligible.length === 0) {
      return null;
    }
    let totalWeight = 0;
    for (const entry of eligible) {
      totalWeight += entry.weight;
    }
    let roll = this.rng.next() * totalWeight;
    for (const entry of eligible) {
      roll -= entry.weight;
      if (roll <= 0) {
        roomCounts.set(entry.enemyId, (roomCounts.get(entry.enemyId) ?? 0) + 1);
        return entry.enemyId;
      }
    }
    const last = eligible[eligible.length - 1]!;
    roomCounts.set(last.enemyId, (roomCounts.get(last.enemyId) ?? 0) + 1);
    return last.enemyId;
  }

  private queueNextWave(roomState: RoomRuntimeState): boolean {
    const waves = roomState.node.template.waves;
    if (roomState.nextWaveCursor >= waves.length) {
      return false;
    }
    const wave = waves[roomState.nextWaveCursor]!;
    roomState.nextWaveCursor += 1;
    const s = roomState.world.tileSize;
    const roomEnemyCounts = new Map<string, number>();

    let bossSpawnedInWave = false;
    for (const spawn of wave.spawns) {
      let targetEnemyId = spawn.enemyId;
      let isDesignatedBossSpawn = false;
      if (roomState.node.roomType === "boss") {
        // Override template boss spawn with the current floor's designated Boss ID
        const templateCfg = this.resolveEnemyConfig(spawn.enemyId);
        if (!templateCfg || templateCfg.isBoss) {
          targetEnemyId = this.currentFloorTheme.bossEnemyId;
          isDesignatedBossSpawn = true;
        }
      } else if (roomState.node.roomType === "combat" && this.floorNumber > 1) {
        const sampled = this.sampleFloorPoolEnemyId(roomEnemyCounts);
        if (sampled) {
          targetEnemyId = sampled;
        }
      }

      const cfg = this.resolveEnemyConfig(targetEnemyId);
      if (!cfg) continue;

      const baseX = spawn.tileX * s + s / 2;
      const baseY = spawn.tileY * s + s / 2;

      if (isDesignatedBossSpawn && !bossSpawnedInWave) {
        bossSpawnedInWave = true;
        const triggerDoubleBoss = shouldSpawnDoubleBoss({
          runMode: this.runMode,
          floorNumber: this.floorNumber,
          totalThemeFloors: this.standardFloorCount,
          config: this.bundle.towerAnomalies,
          anomalyModifiers: this.anomalyModifiers,
          rng: () => this.rng.next(),
        });
        this.isCurrentFloorDoubleBoss = triggerDoubleBoss;

        if (triggerDoubleBoss) {
          const coBossId = pickSecondaryCoBossId(
            cfg.id,
            this.bundle.floors.floors,
            () => this.rng.next(),
          );
          const coBossCfg = this.resolveEnemyConfig(coBossId) ?? cfg;
          const minX = s * 2.5;
          const maxX = Math.max(minX, roomState.world.widthPx - s * 2.5);
          const leftX = Math.max(minX, Math.min(maxX, baseX - 36));
          const rightX = Math.max(minX, Math.min(maxX, baseX + 36));

          roomState.pendingSpawns.push({
            enemyId: cfg.id,
            x: leftX,
            y: baseY,
            delayMs: spawn.delayMs ?? 0,
          });
          roomState.pendingSpawns.push({
            enemyId: coBossCfg.id,
            x: rightX,
            y: baseY,
            delayMs: spawn.delayMs ?? 0,
            hpFactorOverride: 0.75,
          });
          this.setBanner(
            `双尊同堂！【${cfg.name}】与【${coBossCfg.name}】联袂镇殿！`,
            3000,
          );
          continue;
        }
      }

      roomState.pendingSpawns.push({
        enemyId: cfg.id,
        x: baseX,
        y: baseY,
        delayMs: spawn.delayMs ?? 0,
      });
    }

    // Flush immediate (delayMs === 0) spawns right away so tests inspecting wave 0 on enter see enemies immediately
    this.flushReadyPendingSpawns(roomState);
    return true;
  }

  private stepPendingWaveSpawns(dtMs: number): void {
    const pending = this.currentRoom.pendingSpawns;
    for (const item of pending) {
      if (item.delayMs > 0) {
        item.delayMs = Math.max(0, item.delayMs - dtMs);
      }
    }
    this.flushReadyPendingSpawns(this.currentRoom);
  }

  private getEffectiveEnemyScaling(hpFactorOverride = 1): {
    hpMultiplier: number;
    damageMultiplier: number;
    moveSpeedMultiplier: number;
    bulletSpeedMultiplier: number;
  } {
    const endlessCycle =
      this.runMode === "endless"
        ? resolveEndlessFloorScaling(
            this.floorNumber,
            this.standardFloorCount,
            this.bundle.towerAnomalies,
          )
        : null;
    const cycleHp = endlessCycle ? endlessCycle.hpCycleMultiplier : 1;
    const cycleDmg = endlessCycle ? endlessCycle.damageCycleMultiplier : 1;

    return {
      hpMultiplier:
        this.currentFloorTheme.enemyHpMultiplier *
        cycleHp *
        this.anomalyModifiers.enemyHpMultiplier *
        hpFactorOverride,
      damageMultiplier:
        this.currentFloorTheme.enemyDamageMultiplier *
        cycleDmg *
        this.anomalyModifiers.enemyDamageMultiplier,
      moveSpeedMultiplier: this.anomalyModifiers.enemyMoveSpeedMultiplier,
      bulletSpeedMultiplier: this.anomalyModifiers.enemyBulletSpeedMultiplier,
    };
  }

  private flushReadyPendingSpawns(roomState: RoomRuntimeState): void {
    const curseEliteChance = this.curseLevel > 0 ? Math.min(0.65, this.curseLevel * 0.14) : 0;
    for (let i = roomState.pendingSpawns.length - 1; i >= 0; i--) {
      const item = roomState.pendingSpawns[i]!;
      if (item.delayMs > 0) continue;
      const cfg = this.resolveEnemyConfig(item.enemyId);
      if (cfg) {
        const scaling = this.getEffectiveEnemyScaling(item.hpFactorOverride ?? 1);
        const spawned = this.enemySystem.spawn(
          `${cfg.id}_${this.nextEntityUid++}`,
          cfg,
          item.x,
          item.y,
          scaling,
        );
        if (curseEliteChance > 0 && !cfg.isBoss && this.rng.next() < curseEliteChance) {
          spawned.promoteToCursedElite();
        }
      }
      roomState.pendingSpawns.splice(i, 1);
    }
    this.updateFireCrowMimicScan();
  }

  private handleEnemySummon(summoner: EnemyEntity, enemyId: string, count: number): void {
    const cfg = this.resolveEnemyConfig(enemyId);
    if (!cfg) return;

    const currentAdds = this.enemySystem.allEnemies.filter(
      (e) => e.alive && !e.config.isBoss,
    ).length;
    const allowed = Math.max(0, 4 - currentAdds);
    const toSpawn = Math.min(count, allowed);
    const s = this.currentRoom.world.tileSize;
    const scaling = this.getEffectiveEnemyScaling();

    for (let i = 0; i < toSpawn; i++) {
      const angle = (i / Math.max(1, toSpawn)) * Math.PI * 2 + Math.PI / 4;
      const candX = Math.max(s * 2, Math.min(this.currentRoom.world.widthPx - s * 2, summoner.x + Math.cos(angle) * 44));
      const candY = Math.max(s * 2, Math.min(this.currentRoom.world.heightPx - s * 2, summoner.y + Math.sin(angle) * 44));
      this.enemySystem.spawn(`${cfg.id}_summon_${this.nextEntityUid++}`, cfg, candX, candY, scaling);
      this.gameFeel.spawnShockwave(candX, candY, 26, WUXING_PALETTE[cfg.element].outline, 200);
    }
  }

  private checkWaveAndRoomClear(): void {
    const room = this.currentRoom;
    if (room.cleared) {
      return;
    }
    if (room.pendingSpawns.length > 0 || this.enemySystem.aliveCount > 0) {
      return;
    }

    if (room.nextWaveCursor < room.node.template.waves.length) {
      this.queueNextWave(room);
      this.setBanner(`第 ${room.nextWaveCursor} 波妖傀现身！`, 1500);
      return;
    }

    // Room fully cleared!
    room.cleared = true;
    room.world.setCombatLocked(false);
    this.roomsCleared += 1;
    this.activeItemSystem.onRoomCleared();

    if (room.node.roomType === "boss") {
      this.bossDefeated = true;
      this.flawlessBoss = room.bossDamageTaken === 0;
      if (!this.recordedDefeatedBossFloors.has(this.floorNumber)) {
        this.recordedDefeatedBossFloors.add(this.floorNumber);
        this.recordCodexAndNotify("boss", this.currentFloorTheme.bossEnemyId);
        this.incrementAchievementAndNotify("bosses_defeated_total", 1);
      }
      if (this.flawlessBoss) {
        this.incrementAchievementAndNotify("flawless_boss_kills", 1);
        if (
          this.isSecretFloor ||
          this.currentFloorTheme.bossEnemyId === "boss_taichu_chaos_sovereign"
        ) {
          this.incrementAchievementAndNotify("chaos_boss_flawless", 1);
        }
      }
      if (room.exitFormation) {
        room.exitFormation.active = true;
      }
      const bossCfg = this.resolveEnemyConfig(this.currentFloorTheme.bossEnemyId);
      const cx = room.world.widthPx / 2;
      const cy = room.world.heightPx / 2;
      if (bossCfg) {
        this.spawnBossClearRewards(room, bossCfg, cx, cy);
      }
      const riftOpened = this.tryActivateChaosRift(room, false);
      const earnedEssence = this.settleCurrentRunRewards();
      const essenceSuffix = earnedEssence > 0 ? `（永久道源 +${earnedEssence}）` : "";
      const bossName = bossCfg?.name ?? "镇殿妖尊";
      const fruitCfg = this.resolveItemConfig(this.currentFloorTheme.flawlessRewardItemId);
      const fruitName = fruitCfg?.name ?? "本命道果";
      if (this.gamePhase !== "breakthrough") {
        const riftSuffix = riftOpened ? " ｜ 秘境共鸣！太初混沌裂隙已现" : "";
        this.setBanner(
          this.flawlessBoss
            ? `无伤伏诛${bossName}！${fruitName}已现${essenceSuffix}${riftSuffix}`
            : `${bossName}已伏诛！秘境传送阵已激活${essenceSuffix}${riftSuffix}`,
          riftOpened ? 4800 : 4000,
        );
      }
    } else {
      // Combat room clear drop reward
      const cx = room.world.widthPx / 2;
      const cy = room.world.heightPx / 2;
      const roomCoins = Math.max(
        1,
        Math.round(this.rng.int(4, 8) * this.anomalyModifiers.coinDropMultiplier),
      );
      this.spawnPickup(room, "item_spirit_stone", cx, cy, roomCoins);
      if (this.rng.next() < 0.35) {
        this.spawnPickup(room, "item_jade_key", cx + 18, cy, 1);
      } else if (this.rng.next() < 0.4) {
        this.spawnPickup(room, "item_spirit_heart_half", cx - 18, cy, 1);
      }

      // Synergy room-clear armor regeneration chance
      if (
        this.synergyEngine.effects.armorOnRoomClearChance > 0 &&
        this.rng.next() < this.synergyEngine.effects.armorOnRoomClearChance
      ) {
        this.player.armor += 1;
      }

      // Cultivation art: `kill_armor_chance` also triggers on clearing combat trials
      this.tryTriggerKillArmorChance();

      // Fire Crow familiar & WuXing companion pet room-clear rewards
      const crowDug = this.tryFireCrowRoomClearDig(room);
      const petRoomClearMsg = this.tryPetRoomClearReward(room);
      const triggeredBreakthrough = this.grantCultivationExp(
        this.cultivationSystem.expRules.roomClearExp,
      );
      if (!triggeredBreakthrough) {
        this.setBanner(
          petRoomClearMsg
            ? `妖阵已清！${petRoomClearMsg}`
            : crowDug
              ? "妖阵已清！灵宠火鸦寻得秘境补给！"
              : "妖阵已清！石门解封",
          2200,
        );
      }
    }
  }

  private spawnBossClearRewards(
    room: RoomRuntimeState,
    bossCfg: EnemyConfig,
    cx: number,
    cy: number,
  ): void {
    // Guaranteed flawless boss relic drop (`floorTheme.flawlessRewardItemId` or `bossCfg.lootTable.flawlessBossDropItemId`)
    const flawlessItemId =
      this.currentFloorTheme.flawlessRewardItemId || bossCfg.lootTable.flawlessBossDropItemId;
    if (this.flawlessBoss && flawlessItemId) {
      this.spawnPickup(room, flawlessItemId, cx, cy - 12, 1);
    }

    // Normal boss drops
    let offset = 0;
    for (const drop of bossCfg.lootTable.drops) {
      if (this.rng.next() <= drop.chance) {
        const count = this.rng.int(drop.minCount ?? 1, drop.maxCount ?? 1);
        for (let i = 0; i < count; i++) {
          this.spawnPickup(room, drop.itemId, cx - 22 + offset * 22, cy + 16, 1);
          offset += 1;
        }
      }
    }

    const rawCoinReward = this.rng.int(bossCfg.lootTable.coinMin, bossCfg.lootTable.coinMax);
    const coinReward =
      rawCoinReward > 0
        ? Math.max(1, Math.round(rawCoinReward * this.anomalyModifiers.coinDropMultiplier))
        : 0;
    if (coinReward > 0) {
      this.spawnPickup(room, "item_spirit_stone", cx + 24, cy - 10, coinReward);
    }
  }

  private syncOpenedSecretNeighborDoors(room: RoomRuntimeState): void {
    for (const door of room.world.doors) {
      if (!door.isSecret || !door.secretOpened) continue;
      const neighbor = this.rooms.get(door.targetRoomId);
      if (!neighbor) continue;
      neighbor.world.openSecretWalls();
    }
  }

  private handleInteractPress(): ResolvedInteractableTarget | null {
    const target = this.findBestInteractableTarget();
    if (!target) {
      return null;
    }
    const pPos = { x: this.player.x, y: this.player.y };

    if (target.kind === "table") {
      const flip = this.currentRoom.tableSystem.tryFlipNearest(
        pPos,
        this.projectilePool,
        this.player.lastMoveDir,
      );
      if (flip.flipped && flip.table) {
        this.emitAudioEvent({ type: "table_flip" });
        this.gameFeel.spawnShockwave(
          flip.table.x,
          flip.table.y,
          flip.table.flipClearRadiusPx,
          PALETTE.ui.accent,
          160,
        );
        this.gameFeel.spawnDebris(
          flip.table.x,
          flip.table.y,
          0,
          -1,
          PALETTE.actor.table,
          5,
          () => this.rng.next(),
        );
        this.gameFeel.triggerDirectionalShake(0, 1, 2.5, 80);
      }
      return target;
    }

    if (target.kind === "mimic") {
      if (target.enemy.awakenMimic()) {
        this.emitAudioEvent({ type: "boss_enter" });
        this.gameFeel.spawnShockwave(target.enemy.x, target.enemy.y, 44, WUXING_PALETTE.earth.outline, 200);
        this.setBanner("伪装宝箱怪暴起现形！", 2000);
      }
      return target;
    }

    if (target.kind === "chest") {
      const chest = target.chest;
      if (chest.jammed) {
        this.setBanner("该灵宝匣已被玄机破禁符锁死，无法开启", 2000);
        return target;
      }
      if (chest.locked) {
        if (this.keys < 1) {
          this.setBanner("秘境玉钥不足，无法开启灵宝匣", 2000);
          return target;
        }
        this.keys -= 1;
        chest.locked = false;
      }
      chest.opened = true;
      this.emitAudioEvent({ type: "chest_open" });
      this.spawnChestReward(this.currentRoom, chest);
      this.gameFeel.spawnShockwave(chest.x, chest.y, 44, PALETTE.ui.accent, 220);
      return target;
    }

    if (target.kind === "shop_item") {
      const { offer, finalPrice } = target;
      if (this.coins < finalPrice) {
        this.setBanner(`灵石不足（需 ${finalPrice} 灵石，当前 ${this.coins}）`, 2000);
        return target;
      }
      this.coins -= finalPrice;
      offer.sold = true;
      this.emitAudioEvent({ type: "pickup" });
      if (offer.weaponId) {
        this.grantWeaponById(offer.weaponId);
      } else if (offer.itemId) {
        this.grantItemById(offer.itemId, 1, true);
      }
      this.setBanner(`购得「${offer.name}」(-${finalPrice} 灵石)`, 2200);
      this.gameFeel.spawnShockwave(offer.x, offer.y, 32, WUXING_PALETTE.water.outline, 180);
      return target;
    }

    if (target.kind === "shrine") {
      const altar = target.altar;
      altar.used = true;
      this.emitAudioEvent({ type: "pickup" });
      if (!this.characterConfig.stats.armorOnly && this.player.halfHearts < this.player.maxHalfHearts) {
        const before = this.player.halfHearts;
        this.player.halfHearts = Math.min(this.player.maxHalfHearts, this.player.halfHearts + 2);
        const gained = this.player.halfHearts - before;
        if (gained > 0) {
          this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, gained, false, () => this.rng.next());
        }
      } else {
        this.player.armor += 1;
        this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, 1, true, () => this.rng.next());
      }
      this.blankSystem.addBlanks(1);
      this.setBanner("参悟悟道古坛！气血/罡气回复并获破阵符 +1", 2600);
      this.gameFeel.spawnShockwave(altar.x, altar.y, 56, WUXING_PALETTE.wood.outline, 260);
      return target;
    }

    if (target.kind === "forge") {
      this.openForgeWorkshop(target.forge);
      return target;
    }

    if (target.kind === "encounter") {
      this.openEncounter(target.shrine);
      return target;
    }

    if (target.kind === "exit") {
      this.activateExitFormation();
      return target;
    }

    if (target.kind === "chaos_rift") {
      this.enterSecretFloor4();
      return target;
    }

    return target;
  }

  private tryActivateChaosRift(room: RoomRuntimeState, showBanner = true): boolean {
    if (
      room.node.roomType !== "boss" ||
      !room.cleared ||
      this.isSecretFloor ||
      this.floorNumber !== this.standardFloorCount ||
      (this.runMode !== "standard" && this.runMode !== "daily") ||
      !room.chaosRift ||
      room.chaosRift.active
    ) {
      return false;
    }
    if (!this.hasSecretFloorResonance()) {
      return false;
    }
    room.chaosRift.active = true;
    this.emitAudioEvent({ type: "chaos_rift_open" });
    this.gameFeel.spawnShockwave(room.chaosRift.x, room.chaosRift.y, 72, "#C084FC", 320);
    this.gameFeel.spawnShockwave(room.chaosRift.x, room.chaosRift.y, 44, "#F5D042", 260);
    if (showBanner && this.gamePhase === "playing") {
      this.setBanner("秘境共鸣！太初混沌裂隙已现（可踏入隐藏第四重秘境）", 4200);
    }
    return true;
  }

  private spawnChestReward(room: RoomRuntimeState, chest: SpiritChestRuntime): void {
    const dropY = chest.y + 18;
    if (chest.propType === "chest_artifact") {
      const nextWeaponId = this.weaponDropQueue.shift();
      if (nextWeaponId) {
        const wpn = this.bundle.weapons.get(nextWeaponId);
        if (wpn) {
          room.pickups.push({
            id: `pickup_${this.nextEntityUid++}`,
            x: chest.x,
            y: dropY,
            itemId: null,
            weaponId: wpn.id,
            spriteId: wpn.spriteId,
            name: wpn.name,
            amount: 1,
            pickupDelayMs: 250,
          });
          this.setBanner(`开启法器匣！现出法器「${wpn.name}」`, 2400);
          return;
        }
      }
      this.spawnPickup(room, "item_ammo_pouch", chest.x, dropY, 1);
      this.setBanner("开启法器匣！获得聚灵囊", 2000);
      return;
    }

    const nextPassiveId = this.treasureDropQueue.shift();
    if (nextPassiveId && this.bundle.items.has(nextPassiveId)) {
      this.spawnPickup(room, nextPassiveId, chest.x, dropY, 1);
      const item = this.bundle.items.get(nextPassiveId)!;
      this.setBanner(`开启法宝匣！现出法宝「${item.name}」`, 2400);
      return;
    }
    this.spawnPickup(room, "item_qi_armor", chest.x - 10, dropY, 1);
    this.spawnPickup(room, "item_blank_talisman", chest.x + 10, dropY, 1);
    this.setBanner("开启法宝匣！获得护体罡气与破阵符", 2200);
  }

  public spawnPickup(
    room: RoomRuntimeState,
    itemId: string,
    x: number,
    y: number,
    amount = 1,
    pickupDelayMs = 0,
  ): DroppedPickupRuntime | null {
    const item = this.resolveItemConfig(itemId);
    if (!item) return null;
    const pickup: DroppedPickupRuntime = {
      id: `pickup_${this.nextEntityUid++}`,
      x,
      y,
      itemId: item.id,
      weaponId: null,
      spriteId: item.spriteId,
      name: item.name,
      amount,
      pickupDelayMs,
    };
    room.pickups.push(pickup);
    return pickup;
  }

  private stepPickupsAndExit(dtMs: number): void {
    const room = this.currentRoom;

    for (let i = room.pickups.length - 1; i >= 0; i--) {
      const p = room.pickups[i]!;
      if (p.pickupDelayMs > 0) {
        p.pickupDelayMs = Math.max(0, p.pickupDelayMs - dtMs);
        continue;
      }
      if (Math.hypot(this.player.x - p.x, this.player.y - p.y) > 16) {
        continue;
      }

      let collected = false;
      if (p.weaponId) {
        collected = this.grantWeaponById(p.weaponId);
      } else if (p.itemId) {
        collected = this.grantItemById(p.itemId, p.amount, false);
      }

      if (collected) {
        this.emitAudioEvent({ type: "pickup" });
        room.pickups.splice(i, 1);
      }
    }

    const exit = room.exitFormation;
    if (exit && exit.active && Math.hypot(this.player.x - exit.x, this.player.y - exit.y) <= 14) {
      // Do not prematurely transition/end run if floor Dao Fruit is still lying on the floor uncollected
      const hasDaoFruitOnFloor = room.pickups.some(
        (p) =>
          p.itemId === this.currentFloorTheme.flawlessRewardItemId ||
          (p.itemId !== null && p.itemId.startsWith("item_dao_fruit_")),
      );
      if (!hasDaoFruitOnFloor) {
        this.activateExitFormation();
      }
    }
  }

  private activateExitFormation(): void {
    if (
      this.runMode === "endless" ||
      (!this.isSecretFloor && this.floorNumber < this.standardFloorCount)
    ) {
      this.advanceToNextFloor();
      return;
    }
    if (this.isSecretFloor) {
      this.trueEnding = true;
      this.secretFloorEntered = true;
      this.gamePhase = "victory";
      this.settleCurrentRunRewards();
      this.metaManager.recordFloorReached(this.floorNumber);
      this.metaManager.recordTrueEndingClear();
      this.recordModeRunEnd(true);
      if (this.runMode === "standard") {
        this.incrementAchievementAndNotify("runs_cleared_standard", 1);
      } else if (this.runMode === "daily") {
        this.incrementAchievementAndNotify("daily_runs_cleared", 1);
      }
      this.incrementAchievementAndNotify("true_endings_cleared", 1);
      this.emitAudioEvent({ type: "true_ending_victory" });
      this.setBanner("破界成圣 · 真结局飞升！踏破太初混沌渊！", 5000);
      return;
    }
    this.trueEnding = false;
    this.gamePhase = "victory";
    this.settleCurrentRunRewards();
    this.metaManager.recordFloorReached(this.floorNumber);
    this.recordModeRunEnd(true);
    if (this.runMode === "standard") {
      this.incrementAchievementAndNotify("runs_cleared_standard", 1);
    } else if (this.runMode === "daily") {
      this.incrementAchievementAndNotify("daily_runs_cleared", 1);
    }
    this.emitAudioEvent({ type: "victory" });
    this.setBanner(
      this.runMode === "daily"
        ? `每日天劫试炼通关！(${this.dailyDateKey})`
        : this.standardFloorCount > 1
          ? `飞升破界！通关全部${toChineseFloorNumeral(this.standardFloorCount)}重秘境！`
          : "破界通关第一重秘境！",
      4000,
    );
  }

  public grantWeaponById(weaponId: string): boolean {
    const wpn = this.resolveWeaponConfig(weaponId);
    if (!wpn) return false;
    const proj = this.resolveProjectileConfig(wpn.projectileId);
    if (proj && !this.bundle.projectiles.has(proj.id)) {
      this.weaponSystem.registerProjectileConfig(proj);
    }
    const added = this.weaponSystem.addWeapon(wpn, true);
    this.syncPetSynergy();
    this.recordCodexAndNotify("weapon", wpn.id);
    this.setBanner(
      added ? `获得法器「${wpn.name}」！` : `「${wpn.name}」灵力已补满`,
      2200,
    );
    this.recalculateSynergies(true);
    return true;
  }

  public grantItemById(itemId: string, amount = 1, forceConsume = false): boolean {
    const item = this.resolveItemConfig(itemId);
    if (!item) return false;

    if (item.itemType === "pickup" && item.pickupConfig) {
      const total = item.pickupConfig.amount * Math.max(1, amount);
      switch (item.pickupConfig.resource) {
        case "half_heart": {
          if (this.characterConfig.stats.armorOnly) {
            if (!forceConsume) return false;
            return true;
          }
          if (!forceConsume && this.player.halfHearts >= this.player.maxHalfHearts) {
            return false;
          }
          const beforeHp = this.player.halfHearts;
          this.player.halfHearts = Math.min(
            this.player.maxHalfHearts,
            this.player.halfHearts + total,
          );
          const gainedHp = this.player.halfHearts - beforeHp;
          if (gainedHp > 0) {
            this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, gainedHp, false, () => this.rng.next());
          }
          this.setBanner(`拾取「${item.name}」气血 +${total / 2}`, 1600);
          return true;
        }
        case "armor":
          this.player.armor += total;
          this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, total, true, () => this.rng.next());
          this.setBanner(`拾取「${item.name}」护体罡气 +${total}`, 1600);
          return true;
        case "blank":
          this.blankSystem.addBlanks(total);
          this.setBanner(`拾取「${item.name}」破阵符 +${total}`, 1600);
          return true;
        case "key":
          this.keys += total;
          this.setBanner(`拾取「${item.name}」玉钥 +${total}`, 1600);
          return true;
        case "coin":
          this.coins += total;
          return true;
        case "ammo_current": {
          const restored = this.weaponSystem.refillAmmoPercent(total, false);
          if (restored <= 0 && !forceConsume) {
            return false;
          }
          this.setBanner(`拾取「${item.name}」法器灵力已补充`, 1600);
          return true;
        }
        case "ammo_all": {
          const restored = this.weaponSystem.refillAmmoPercent(total, true);
          if (restored <= 0 && !forceConsume) {
            return false;
          }
          this.setBanner(`拾取「${item.name}」全法器灵力已补充`, 1600);
          return true;
        }
      }
    }

    if (item.itemType === "active" && item.activeConfig) {
      this.activeItemSystem.equip(item, true);
      this.setBanner(`装备主动法宝「${item.name}」`, 2200);
      this.recalculateSynergies(true);
      return true;
    }

    // Passive or Relic (including `item_dao_fruit_floor1..4`)
    this.applyPassiveOrRelicItem(item, true);
    this.recalculateSynergies(true);
    if (this.currentRoom) {
      this.tryActivateChaosRift(this.currentRoom, true);
    }
    return true;
  }

  private applyPassiveOrRelicItem(item: ItemConfig, showBanner: boolean): void {
    this.ownedPassiveItems.push(item);

    let gainedMaxHearts = 0;
    for (const mod of item.statModifiers) {
      switch (mod.stat) {
        case "maxHalfHearts": {
          const delta = mod.op === "add" ? Math.round(mod.value) : 0;
          if (this.characterConfig.stats.armorOnly) {
            this.player.armor += Math.max(1, Math.round(delta / 2));
          } else {
            this.player.maxHalfHearts = Math.max(2, this.player.maxHalfHearts + delta);
            this.player.halfHearts = Math.min(
              this.player.maxHalfHearts,
              this.player.halfHearts + Math.max(0, delta),
            );
          }
          gainedMaxHearts += delta / 2;
          break;
        }
        case "armor":
          this.player.armor += Math.round(mod.value);
          break;
        case "damageMultiplier":
          this.modifiers.damageMultiplier = this.applyNumericOp(
            this.modifiers.damageMultiplier,
            mod.op,
            mod.value,
          );
          break;
        case "fireRateMultiplier":
          this.modifiers.fireRateMultiplier = this.applyNumericOp(
            this.modifiers.fireRateMultiplier,
            mod.op,
            mod.value,
          );
          break;
        case "reloadTimeMultiplier":
          this.modifiers.reloadTimeMultiplier = this.applyNumericOp(
            this.modifiers.reloadTimeMultiplier,
            mod.op,
            mod.value,
          );
          break;
        case "spreadMultiplier":
          this.modifiers.spreadMultiplier = this.applyNumericOp(
            this.modifiers.spreadMultiplier,
            mod.op,
            mod.value,
          );
          break;
        case "moveSpeed":
          this.modifiers.moveSpeedMultiplier = this.applyNumericOp(
            this.modifiers.moveSpeedMultiplier,
            mod.op,
            mod.value,
          );
          break;
        case "projectileSpeedMultiplier":
          this.modifiers.projectileSpeedMultiplier = this.applyNumericOp(
            this.modifiers.projectileSpeedMultiplier,
            mod.op,
            mod.value,
          );
          break;
        case "shopDiscountRatio":
          this.modifiers.shopDiscountRatio = this.applyNumericOp(
            this.modifiers.shopDiscountRatio,
            mod.op,
            mod.value,
          );
          break;
        case "counterMultiplierBonus":
          this.modifiers.counterMultiplierBonus = this.applyNumericOp(
            this.modifiers.counterMultiplierBonus,
            mod.op,
            mod.value,
          );
          break;
        case "reactionDamageBonus":
          this.modifiers.reactionDamageBonus = this.applyNumericOp(
            this.modifiers.reactionDamageBonus,
            mod.op,
            mod.value,
          );
          break;
        case "projectilePierce":
          this.modifiers.projectilePierceBonus += Math.round(mod.value);
          break;
        case "projectileBounce":
          this.modifiers.projectileBounceBonus += Math.round(mod.value);
          break;
        case "dodgeInvulnerableMs":
          this.modifiers.dodgeInvulnerableBonusMs += Math.max(0, Math.round(mod.value));
          this.dodgeRoll.setBonusInvulnerableMs(this.modifiers.dodgeInvulnerableBonusMs);
          break;
        case "activeItemSlots":
          this.modifiers.extraActiveItemSlots += Math.max(0, Math.round(mod.value));
          this.activeItemSystem.setMaxSlots(
            this.characterConfig.stats.activeItemSlots + this.modifiers.extraActiveItemSlots,
          );
          break;
      }
    }

    // Homing bullet-mod tag grants smooth projectile homing
    if (item.synergyTags.includes("homing_mod") || item.id === "item_homing_spirit_beads") {
      this.modifiers.homingStrengthDegPerSec = Math.max(
        this.modifiers.homingStrengthDegPerSec,
        240,
      );
    }

    // Fire crow passive enables familiar dynamically
    if (
      !this.fireCrow &&
      (item.id === "item_fire_crow_familiar" || item.synergyTags.includes("familiar_fire_crow"))
    ) {
      this.fireCrow = {
        x: this.player.x - 16,
        y: this.player.y - 12,
        orbitAngleRad: 0,
        warnedMimicId: null,
      };
    }

    if (item.reactionModifiers && item.reactionModifiers.length > 0) {
      this.reactionModifiers.push(...item.reactionModifiers);
    }

    this.recomputeCurseLevel();

    if (showBanner) {
      if (item.cultivationCategory === "dao_fruit" || item.id === "item_dao_fruit_floor1") {
        this.setBanner(
          `获得本命道果「${item.name}」！最大气血 +${Math.max(1, Math.round(gainedMaxHearts))}`,
          3200,
        );
      } else {
        this.setBanner(`获得法宝「${item.name}」！`, 2200);
      }
    }
  }

  private applyNumericOp(current: number, op: "add" | "multiply" | "set", value: number): number {
    if (op === "add") return current + value;
    if (op === "multiply") return current * value;
    return value;
  }

  private getWeaponStatModifiers(): WeaponStatModifiers {
    const syn = this.synergyEngine.effects;
    const cult = this.cultivationSystem.effects;
    const gen = this.generationEngine.getActiveEffects();
    const activeSlot = this.weaponSystem.activeSlot;
    const activeElem = activeSlot.config.element;
    const forge = this.spiritForgeSystem.getWeaponForgeEffects(activeSlot.config.id);
    const cultFireRate = resolveElementScopedBonus(cult.fireRateBonus, activeElem);
    const cultExtraProj = Math.max(0, Math.round(resolveElementScopedBonus(cult.extraProjectiles, activeElem)));
    return {
      reloadTimeMultiplier:
        this.modifiers.reloadTimeMultiplier *
        syn.reloadTimeMultiplier *
        gen.reloadTimeMultiplier *
        forge.reloadTimeMultiplier,
      spreadMultiplier: this.modifiers.spreadMultiplier * forge.spreadMultiplier,
      fireRateMultiplier:
        this.modifiers.fireRateMultiplier *
        syn.fireRateMultiplier *
        (1 + cultFireRate) *
        gen.fireRateMultiplier *
        forge.fireRateMultiplier,
      extraProjectiles: cultExtraProj + gen.extraProjectiles + forge.extraProjectiles,
      noAmmoConsume: gen.noAmmoConsume,
    };
  }

  private getEffectiveElementalBonuses(extra?: {
    counterMultiplierBonus?: number;
    reactionDamageBonus?: number;
    shieldBreakBonus?: number;
  }): CharacterElementalBonuses {
    const base = this.characterConfig.elementalBonuses;
    const syn = this.synergyEngine.effects;
    const cult = this.cultivationSystem.effects;
    const gen = this.generationEngine.getActiveEffects();

    const mergedByElem: Partial<Record<WuXingElement, number>> = {
      ...(base.damageBonusByElement ?? {}),
    };
    for (const el of ["metal", "wood", "water", "fire", "earth"] as const) {
      const add = cult.damageMultiplierBonus.byElement[el];
      if (add !== 0) {
        mergedByElem[el] = (mergedByElem[el] ?? 0) + add;
      }
    }

    return {
      damageBonusByElement: mergedByElem,
      counterMultiplierBonus:
        (base.counterMultiplierBonus ?? 0) +
        this.modifiers.counterMultiplierBonus +
        cult.counterMultiplierBonus +
        gen.counterMultiplierBonus +
        (extra?.counterMultiplierBonus ?? 0),
      reactionDamageBonus:
        (base.reactionDamageBonus ?? 0) +
        this.modifiers.reactionDamageBonus +
        syn.reactionDamageBonus +
        cult.reactionDamageBonus +
        gen.reactionDamageBonus +
        this.anomalyModifiers.reactionDamageBonus +
        (extra?.reactionDamageBonus ?? 0),
      shieldBreakBonus:
        (base.shieldBreakBonus ?? 0) +
        syn.shieldBreakBonus +
        (extra?.shieldBreakBonus ?? 0),
    };
  }

  private getSolidBlockers(isAirborne: boolean): Rect[] {
    const rects = this.currentRoom.tableSystem.getMovementBlockers(isAirborne);
    for (const pillar of this.currentRoom.pillars) {
      rects.push({
        x: pillar.x,
        y: pillar.y,
        width: pillar.widthPx,
        height: pillar.heightPx,
      });
    }
    for (const f of this.currentRoom.furnaces) {
      if (f.destroyed) continue;
      rects.push({
        x: f.x - 10,
        y: f.y - 10,
        width: 20,
        height: 20,
      });
    }
    return rects;
  }

  private stepFurnaces(dtMs: number): void {
    for (const f of this.currentRoom.furnaces) {
      if (f.hitFlashMs > 0) {
        f.hitFlashMs = Math.max(0, f.hitFlashMs - dtMs);
      }
    }
  }

  private explodeFurnace(
    furnace: AlchemyFurnaceRuntime,
    visitedFurnaceIds: Set<string> = new Set<string>(),
  ): void {
    if (furnace.destroyed || visitedFurnaceIds.has(furnace.id)) return;
    visitedFurnaceIds.add(furnace.id);
    furnace.destroyed = true;
    furnace.durability = 0;

    const cult = this.cultivationSystem.effects;
    const blastRadius = Math.round(
      72 * (1 + cult.furnaceChainRadiusRatio) + cult.furnaceChainRadiusFlatPx,
    );
    this.emitAudioEvent({ type: "element_reaction", reactionId: "furnace_blast" });
    this.gameFeel.spawnShockwave(furnace.x, furnace.y, blastRadius, WUXING_PALETTE.fire.outline, 260);
    this.gameFeel.spawnSpriteEffect({
      spriteId: "spr_vfx_react_fenlin",
      animation: "vfx_play",
      x: furnace.x,
      y: furnace.y,
      durationMs: 320,
      frameCount: 4,
      fallbackColor: WUXING_PALETTE.fire.outline,
      fallbackRadiusPx: 32,
    });
    this.gameFeel.spawnDebris(
      furnace.x,
      furnace.y,
      0,
      -1,
      WUXING_PALETTE.fire.outline,
      12,
      () => this.rng.next(),
    );
    this.gameFeel.triggerDirectionalShake(0, 1, 5.5, 160);
    this.gameFeel.triggerHitstop(24);
    this.setBanner("丹炉爆裂！赤焰席卷四方", 1800);

    // Local enemy bullet clear inside furnace blast radius
    this.projectilePool.clearByFaction("enemy", (proj) => {
      return Math.hypot(proj.x - furnace.x, proj.y - furnace.y) <= blastRadius;
    });

    // Destroy tables within blast radius
    for (const table of this.currentRoom.tableSystem.allTables) {
      if (table.state === "DESTROYED") continue;
      if (Math.hypot(table.x - furnace.x, table.y - furnace.y) <= blastRadius) {
        table.durability = 0;
        table.state = "DESTROYED";
      }
    }

    // Damage enemies in blast radius & attach fire mark
    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive) continue;
      const dist = Math.hypot(enemy.x - furnace.x, enemy.y - furnace.y);
      if (dist > blastRadius + Math.max(enemy.halfW, enemy.halfH)) continue;

      if (enemy.isMimicDisguised) {
        enemy.awakenMimic();
      }
      const elemDmg = this.elementEngine.computeElementalDamage({
        baseDamage: 45 * this.anomalyModifiers.hazardDamageMultiplier,
        attackElement: "fire",
        targetElement: enemy.element,
        attackerBonuses: this.getEffectiveElementalBonuses(),
        shield:
          enemy.shieldElement && enemy.shieldHp > 0
            ? {
                element: enemy.shieldElement,
                currentHp: enemy.shieldHp,
                counterBreakMultiplier: enemy.config.elementalShield?.counterBreakMultiplier,
                staggerOnBreakMs: enemy.config.elementalShield?.staggerOnBreakMs,
              }
            : null,
      });

      if (elemDmg.shieldDamage > 0) {
        enemy.shieldHp = elemDmg.remainingShieldHp;
        if (elemDmg.shieldBroken) {
          enemy.interruptAttack(elemDmg.staggerOnBreakMs);
        }
      }

      const nx = dist > 1e-4 ? (enemy.x - furnace.x) / dist : 1;
      const ny = dist > 1e-4 ? (enemy.y - furnace.y) / dist : 0;
      const killed = enemy.takeDamage(elemDmg.bodyDamage, nx * 160, ny * 160);
      this.activeItemSystem.addDamageCharge(elemDmg.bodyDamage + elemDmg.shieldDamage);

      if (enemy.alive) {
        const st = this.elementEngine.processElementStatus({
          targetState: enemy.elementState,
          incoming: { element: "fire", durationMs: 4000, stacks: 1 },
          triggerDamage: Math.max(10, elemDmg.bodyDamage),
          attackerBonuses: this.getEffectiveElementalBonuses(),
          reactionModifiers: this.reactionModifiers,
        });
        if (st.action === "reacted" && st.reaction) {
          const rk = this.executeReactionEffect(enemy, st.reaction);
          if (rk) this.onEnemyDefeated(enemy);
        }
      } else if (killed) {
        this.onEnemyDefeated(enemy);
      }
    }

    // Hurt player if standing right next to blast and not invulnerable
    if (
      !this.dodgeRoll.isInvulnerable &&
      this.player.hurtInvulnMs <= 0 &&
      Math.hypot(this.player.x - furnace.x, this.player.y - furnace.y) <= 48
    ) {
      this.applyPlayerDamage(
        Math.max(1, Math.round(1 * this.anomalyModifiers.hazardDamageMultiplier)),
      );
    }

    // Chain-ignite any connected Spirit Oil clusters & detonate Poison Mist within blast radius
    this.currentRoom.terrainSystem.igniteSpiritOilInRadius(furnace.x, furnace.y, blastRadius, 4500);
    const poisonBlasts = this.currentRoom.terrainSystem.detonatePoisonMistInRadius(
      furnace.x,
      furnace.y,
      blastRadius,
      6000,
    );
    for (const pb of poisonBlasts) {
      if (pb.center) {
        this.applyPoisonDetonationBurst(pb.center.x, pb.center.y, pb.radiusPx, pb.damage);
      }
    }

    // Chain-detonate neighboring unexploded furnaces within blast range
    for (const other of this.currentRoom.furnaces) {
      if (other.destroyed || visitedFurnaceIds.has(other.id)) continue;
      if (Math.hypot(other.x - furnace.x, other.y - furnace.y) <= blastRadius + 24) {
        this.explodeFurnace(other, visitedFurnaceIds);
      }
    }
  }

  private igniteOilAt(x: number, y: number): void {
    const res = this.currentRoom.terrainSystem.igniteSpiritOilAtWorld(x, y, 4500);
    if (res.ignitedCount > 0 && res.center) {
      this.emitAudioEvent({ type: "element_reaction", reactionId: "oil_ignite" });
      this.gameFeel.spawnShockwave(res.center.x, res.center.y, 44, WUXING_PALETTE.fire.outline, 200);
    }
  }

  private applyPoisonDetonationBurst(x: number, y: number, radiusPx: number, damage: number): void {
    const cult = this.cultivationSystem.effects;
    const effectiveRadius = Math.round(
      radiusPx * (1 + cult.furnaceChainRadiusRatio) + cult.furnaceChainRadiusFlatPx,
    );
    this.emitAudioEvent({ type: "element_reaction", reactionId: "poison_detonate" });
    this.gameFeel.spawnShockwave(x, y, effectiveRadius, WUXING_PALETTE.fire.outline, 240);
    this.gameFeel.triggerDirectionalShake(0, 1, 4, 120);
    this.setBanner("毒瘴爆燃！翠瘴一扫而空", 1800);
    const scaledHazardDamage = damage * this.anomalyModifiers.hazardDamageMultiplier;
    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive) continue;
      if (Math.hypot(enemy.x - x, enemy.y - y) <= effectiveRadius + Math.max(enemy.halfW, enemy.halfH)) {
        const died = enemy.takeDamage(scaledHazardDamage);
        if (died) {
          this.onEnemyDefeated(enemy);
        }
      }
    }
  }

  private stepHazardZones(dtMs: number): void {
    for (let i = this.activeHazardZones.length - 1; i >= 0; i--) {
      const zone = this.activeHazardZones[i]!;
      zone.remainingMs -= dtMs;
      zone.tickAccumulatorMs += dtMs;

      while (zone.tickAccumulatorMs >= zone.tickIntervalMs) {
        zone.tickAccumulatorMs -= zone.tickIntervalMs;
        if (zone.faction === "enemy") {
          // Enemy ground pressure zone damages grounded non-invulnerable player
          if (
            !this.dodgeRoll.isInvulnerable &&
            this.player.hurtInvulnMs <= 0 &&
            Math.hypot(this.player.x - zone.x, this.player.y - zone.y) <= zone.radiusPx
          ) {
            this.applyPlayerDamage(Math.max(1, Math.round(zone.damagePerTick)));
          }
        } else {
          for (const enemy of this.enemySystem.allEnemies) {
            if (!enemy.alive) continue;
            const dist = Math.hypot(enemy.x - zone.x, enemy.y - zone.y);
            if (dist <= zone.radiusPx + Math.max(enemy.halfW, enemy.halfH)) {
              const died = enemy.takeDamage(zone.damagePerTick);
              this.recordTrainingDamage(enemy, zone.damagePerTick);
              this.gameFeel.spawnDamageNumber({
                x: enemy.x,
                y: enemy.y - enemy.halfH - 4,
                damage: zone.damagePerTick,
                rng: () => this.rng.next(),
              });
              this.activeItemSystem.addDamageCharge(zone.damagePerTick);
              if (died) {
                this.onEnemyDefeated(enemy);
              }
            }
          }
        }
      }

      if (zone.remainingMs <= 0) {
        this.activeHazardZones.splice(i, 1);
      }
    }
  }

  private stepProjectiles(dtSec: number, dtMs: number): void {
    const active = this.projectilePool.getActiveList();
    const playerHalfW = this.characterConfig.hitbox.widthPx / 2;
    const playerHalfH = this.characterConfig.hitbox.heightPx / 2;
    const playerRect = {
      x: this.player.x - playerHalfW,
      y: this.player.y - playerHalfH,
      width: playerHalfW * 2,
      height: playerHalfH * 2,
    };

    for (const p of active) {
      if (!p.active) continue;

      p.remainingLifeMs -= dtMs;
      if (p.remainingLifeMs <= 0) {
        this.projectilePool.release(p);
        continue;
      }

      // Homing steering for player projectiles with homingStrengthDegPerSec > 0
      if (p.faction === "player" && p.homingStrengthDegPerSec > 0) {
        const target = this.findNearestAliveEnemy({ x: p.x, y: p.y });
        if (target && Math.hypot(target.x - p.x, target.y - p.y) <= 240) {
          const speed = Math.hypot(p.vx, p.vy);
          if (speed > 1e-3) {
            const curAngle = Math.atan2(p.vy, p.vx);
            const desiredAngle = Math.atan2(target.y - p.y, target.x - p.x);
            let diff = desiredAngle - curAngle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            const maxTurn = ((p.homingStrengthDegPerSec * Math.PI) / 180) * dtSec;
            const nextAngle = curAngle + Math.max(-maxTurn, Math.min(maxTurn, diff));
            p.vx = Math.cos(nextAngle) * speed;
            p.vy = Math.sin(nextAngle) * speed;
          }
        }
      }

      // Xumi Slow Field slows enemy projectiles inside the formation circle
      let bulletTimeScale = 1;
      if (p.faction === "enemy" && this.slowFields.length > 0) {
        for (const field of this.slowFields) {
          if (Math.hypot(p.x - field.x, p.y - field.y) <= field.radiusPx) {
            bulletTimeScale = Math.min(bulletTimeScale, field.bulletSlowMultiplier);
          }
        }
      }

      const prevX = p.x;
      const prevY = p.y;
      const nextX = prevX + p.vx * dtSec * bulletTimeScale;
      const nextY = prevY + p.vy * dtSec * bulletTimeScale;

      // Wall & Pillar collision (with bounce + secret wall crack detection)
      const hitPillar = this.currentRoom.pillars.some((pillar) =>
        circleIntersectsRect(nextX, nextY, p.radiusPx, {
          x: pillar.x,
          y: pillar.y,
          width: pillar.widthPx,
          height: pillar.heightPx,
        }),
      );
      const hitWall = this.currentRoom.world.circleHitsWall(nextX, nextY, p.radiusPx);

      if (hitWall || hitPillar) {
        if (hitWall && p.faction === "player" && p.config.canDetectSecretWall) {
          if (this.currentRoom.world.revealSecretWallNear(nextX, nextY)) {
            this.setBanner("发现灵脉裂纹！施放破阵符 [Q] 震开暗门", 2500);
          }
        }

        if (p.remainingBounces > 0) {
          p.remainingBounces -= 1;
          const hitX = this.currentRoom.world.circleHitsWall(nextX, prevY, p.radiusPx);
          const hitY = this.currentRoom.world.circleHitsWall(prevX, nextY, p.radiusPx);
          if (hitX) p.vx = -p.vx;
          if (hitY) p.vy = -p.vy;
          if (!hitX && !hitY) {
            p.vx = -p.vx;
            p.vy = -p.vy;
          }
          this.gameFeel.spawnDebris(
            prevX,
            prevY,
            -p.vx,
            -p.vy,
            p.config.outlineColor,
            3,
            () => this.rng.next(),
          );
        } else {
          this.gameFeel.spawnDebris(
            prevX,
            prevY,
            -p.vx,
            -p.vy,
            p.config.outlineColor,
            4,
            () => this.rng.next(),
          );
          this.projectilePool.release(p);
        }
        continue;
      }

      p.x = nextX;
      p.y = nextY;

      // Elemental terrain interactions triggered by flying projectiles
      if (p.config.element === "fire") {
        this.igniteOilAt(p.x, p.y);
        const poisonDet = this.currentRoom.terrainSystem.detonatePoisonMistAtWorld(p.x, p.y, 6000);
        if (poisonDet.triggered && poisonDet.center) {
          this.applyPoisonDetonationBurst(
            poisonDet.center.x,
            poisonDet.center.y,
            poisonDet.radiusPx,
            poisonDet.damage,
          );
        }
      } else if (p.config.element === "water") {
        this.currentRoom.terrainSystem.extinguishSpiritOilAtWorld(p.x, p.y);
        if (p.faction === "player") {
          this.triggerSpiritPoolConduction(p.x, p.y, "water", Math.max(10, p.damage * 0.7));
        }
      } else if (p.config.element === "metal" && p.faction === "player") {
        this.triggerSpiritPoolConduction(p.x, p.y, "metal", Math.max(12, p.damage * 0.8));
      }

      // Alchemy furnace hit detection (fire projectile detonates in 1 hit per docs/p3-contract.md §3!)
      let hitFurnace = false;
      for (const f of this.currentRoom.furnaces) {
        if (f.destroyed || p.hitEntityIds.has(f.id)) continue;
        if (Math.hypot(p.x - f.x, p.y - f.y) <= f.radiusPx + p.radiusPx) {
          p.hitEntityIds.add(f.id);
          f.durability = p.config.element === "fire" ? 0 : f.durability - 1;
          f.hitFlashMs = 45;
          if (f.durability <= 0) {
            this.explodeFurnace(f);
          }
          if (p.remainingPierce > 0) {
            p.remainingPierce -= 1;
          } else {
            this.projectilePool.release(p);
            hitFurnace = true;
          }
          break;
        }
      }
      if (hitFurnace || !p.active) continue;

      // Flipped stone table cover collision (passes player bullets freely!)
      const tableHit = this.currentRoom.tableSystem.resolveProjectileHit(p, this.projectilePool);
      if (tableHit.hitTable) {
        this.gameFeel.spawnDebris(
          p.x,
          p.y,
          -p.vx,
          -p.vy,
          PALETTE.actor.table,
          tableHit.destroyedTable ? 10 : 4,
          () => this.rng.next(),
        );
        if (tableHit.destroyedTable) {
          this.gameFeel.triggerDirectionalShake(0, 1, 3, 90);
        }
        if (tableHit.blockedProjectile || !p.active) {
          continue;
        }
      }

      // Actor hit resolution
      if (p.faction === "player") {
        this.resolvePlayerProjectileVsEnemies(p);
      } else if (p.faction === "enemy") {
        if (
          !this.dodgeRoll.isInvulnerable &&
          this.player.hurtInvulnMs <= 0 &&
          circleIntersectsRect(p.x, p.y, p.radiusPx, playerRect)
        ) {
          const res = this.damagePipeline.resolve({
            sourceType: "projectile",
            sourceFaction: p.faction,
            targetId: "player",
            targetKind: "player",
            baseDamage: p.damage,
            projectile: p.config,
          });
          this.projectilePool.release(p);
          if (!res.cancelled && res.finalDamage > 0) {
            this.applyPlayerDamage(Math.max(1, Math.round(res.finalDamage)));
          }
        }
      }
    }
  }

  private resolvePlayerProjectileVsEnemies(
    p: ReturnType<ProjectilePool["getActiveList"]>[number],
  ): void {
    const activeBuffBonus = this.activeItemSystem.getDamageMultiplierBonus(p.config.element);
    const synEffects = this.synergyEngine.effects;
    const cultEffects = this.cultivationSystem.effects;
    const genEffects = this.generationEngine.getActiveEffects();
    const anomalyElemBonus = resolveAnomalyPlayerElementDamageBonus(
      this.anomalyModifiers,
      p.config.element,
      p.infusedElement,
    );
    const totalStatDmgMult =
      this.modifiers.damageMultiplier *
      synEffects.damageMultiplier *
      (1 + activeBuffBonus) *
      (1 + cultEffects.damageMultiplierBonus.global) *
      genEffects.damageMultiplier *
      this.anomalyModifiers.playerDamageMultiplier *
      Math.max(0.25, 1 + anomalyElemBonus);

    const effectiveElementBonuses = this.getEffectiveElementalBonuses({
      counterMultiplierBonus: p.forgeCounterMultiplierBonus,
      reactionDamageBonus: p.forgeReactionDamageBonus,
      shieldBreakBonus: p.forgeShieldBreakBonus,
    });

    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive || !p.active) continue;
      if (p.hitEntityIds.has(enemy.id)) continue;

      const enemyRect = {
        x: enemy.x - enemy.halfW,
        y: enemy.y - enemy.halfH,
        width: enemy.halfW * 2,
        height: enemy.halfH * 2,
      };
      if (!circleIntersectsRect(p.x, p.y, p.radiusPx, enemyRect)) {
        continue;
      }

      p.hitEntityIds.add(enemy.id);
      if (enemy.isMimicDisguised) {
        enemy.awakenMimic();
      }

      const pipelineRes = this.damagePipeline.resolve({
        sourceType: "projectile",
        sourceFaction: p.faction,
        targetId: enemy.id,
        targetKind: "enemy",
        baseDamage: p.damage,
        projectile: p.config,
      });

      if (!pipelineRes.cancelled && pipelineRes.finalDamage > 0) {
        const shieldCfg = enemy.config.elementalShield;
        const activeShieldElem = enemy.shieldElement ?? shieldCfg?.element ?? null;
        const elemDamage = this.elementEngine.computeElementalDamage({
          baseDamage: pipelineRes.finalDamage,
          attackElement: p.config.element,
          targetElement: enemy.element,
          attackerBonuses: effectiveElementBonuses,
          statDamageMultiplier: totalStatDmgMult,
          shield:
            activeShieldElem && enemy.shieldHp > 0
              ? {
                  element: activeShieldElem,
                  currentHp: enemy.shieldHp,
                  counterBreakMultiplier: shieldCfg?.counterBreakMultiplier ?? 2.0,
                  staggerOnBreakMs:
                    enemy.shieldStaggerOverrideMs > 0
                      ? enemy.shieldStaggerOverrideMs
                      : shieldCfg?.staggerOnBreakMs,
                }
              : null,
        });

        // Apply shield absorption & break stagger
        if (elemDamage.shieldDamage > 0) {
          enemy.shieldHp = elemDamage.remainingShieldHp;
          enemy.hitFlashMs = 42;
          this.activeItemSystem.addDamageCharge(elemDamage.shieldDamage);
          this.recordTrainingDamage(enemy, elemDamage.shieldDamage);

          if (elemDamage.shieldBroken) {
            this.emitAudioEvent({
              type: "shield_break",
              countered: elemDamage.shieldRelation === "counter",
            });
            enemy.shieldRegenTimerMs = 0;
            enemy.interruptAttack(elemDamage.staggerOnBreakMs);
            this.gameFeel.triggerHitstop(30);
            this.gameFeel.spawnShockwave(
              enemy.x,
              enemy.y,
              44,
              WUXING_PALETTE[p.config.element].outline,
              180,
            );
            this.gameFeel.spawnFloatingText({
              x: enemy.x,
              y: enemy.y - enemy.halfH - 12,
              text: "破盾!",
              kind: "shield_break",
              rng: () => this.rng.next(),
            });
            this.incrementAchievementAndNotify("shield_breaks_total", 1);
            this.setBanner(
              formatShieldBreakBanner(
                p.config.element,
                activeShieldElem,
                elemDamage.shieldRelation,
              ),
              1800,
            );
          }
        }

        if (!elemDamage.shieldBroken) {
          this.emitAudioEvent({
            type: "enemy_hit",
            countered:
              elemDamage.bodyRelation === "counter" || elemDamage.shieldRelation === "counter",
          });
        }

        // Apply body damage + knockback
        const vLen = Math.hypot(p.vx, p.vy) || 1;
        const kb = p.config.knockbackPxPerSec ?? 0;
        let killed = false;
        if (elemDamage.bodyDamage > 0) {
          killed = enemy.takeDamage(
            elemDamage.bodyDamage,
            (p.vx / vLen) * kb,
            (p.vy / vLen) * kb,
          );
          this.activeItemSystem.addDamageCharge(elemDamage.bodyDamage);
          this.recordTrainingDamage(enemy, elemDamage.bodyDamage);
        }

        const totalHitDisplayed = elemDamage.bodyDamage + elemDamage.shieldDamage;
        if (totalHitDisplayed > 0) {
          const isCounterHit =
            elemDamage.bodyRelation === "counter" || elemDamage.shieldRelation === "counter";
          const isCritHit = p.damage > p.config.damage * 1.1;
          this.gameFeel.spawnDamageNumber({
            x: enemy.x,
            y: enemy.y - enemy.halfH - 4,
            damage: totalHitDisplayed,
            isCrit: isCritHit,
            isCounter: isCounterHit,
            attackElement: p.config.element,
            rng: () => this.rng.next(),
          });
        }

        // Process WuXing element marks & dual-element reactions:
        // 1) Primary projectile mark, 2) Spirit Forge infused secondary mark (enables single-weapon dual reaction!),
        // 3) Generation Link bonusElementMark, 4) Synergy bonusElementMarks.
        let triggeredReaction = false;
        const triggerBase =
          elemDamage.bodyDamage > 0 ? elemDamage.bodyDamage : elemDamage.rawDamage;
        const primaryMark =
          p.config.applyElementStatus ??
          (p.secondaryElementMark && p.config.element !== "none"
            ? { element: p.config.element, durationMs: 4000, stacks: 1 }
            : null);

        if (enemy.alive && primaryMark) {
          const statusRes = this.elementEngine.processElementStatus({
            targetState: enemy.elementState,
            incoming: primaryMark,
            triggerDamage: triggerBase,
            attackerBonuses: effectiveElementBonuses,
            reactionModifiers: this.reactionModifiers,
          });

          if (statusRes.action === "reacted" && statusRes.reaction) {
            triggeredReaction = true;
            const reactKilled = this.executeReactionEffect(enemy, statusRes.reaction);
            if (reactKilled) {
              killed = true;
            }
          }
        }

        if (enemy.alive && p.secondaryElementMark) {
          const infusedRes = this.elementEngine.processElementStatus({
            targetState: enemy.elementState,
            incoming: p.secondaryElementMark,
            triggerDamage: triggerBase,
            attackerBonuses: effectiveElementBonuses,
            reactionModifiers: this.reactionModifiers,
          });
          if (infusedRes.action === "reacted" && infusedRes.reaction) {
            triggeredReaction = true;
            const reactKilled = this.executeReactionEffect(enemy, infusedRes.reaction);
            if (reactKilled) {
              killed = true;
            }
          }
        }

        if (enemy.alive && genEffects.bonusElementMark) {
          const genMarkRes = this.elementEngine.processElementStatus({
            targetState: enemy.elementState,
            incoming: {
              element: genEffects.bonusElementMark,
              durationMs: 4000,
              stacks: 1,
            },
            triggerDamage: triggerBase,
            attackerBonuses: effectiveElementBonuses,
            reactionModifiers: this.reactionModifiers,
          });
          if (genMarkRes.action === "reacted" && genMarkRes.reaction) {
            triggeredReaction = true;
            const reactKilled = this.executeReactionEffect(enemy, genMarkRes.reaction);
            if (reactKilled) {
              killed = true;
            }
          }
        }

        if (enemy.alive && synEffects.bonusElementMarks.length > 0) {
          for (const bonusMark of synEffects.bonusElementMarks) {
            if (!enemy.alive) break;
            const bonusRes = this.elementEngine.processElementStatus({
              targetState: enemy.elementState,
              incoming: {
                element: bonusMark.element,
                durationMs: bonusMark.durationMs,
                stacks: 1,
              },
              triggerDamage: triggerBase,
              attackerBonuses: effectiveElementBonuses,
              reactionModifiers: this.reactionModifiers,
            });
            if (bonusRes.action === "reacted" && bonusRes.reaction) {
              triggeredReaction = true;
              const reactKilled = this.executeReactionEffect(enemy, bonusRes.reaction);
              if (reactKilled) {
                killed = true;
              }
            }
          }
        }

        // Cultivation art + Forge affix: `crit_ammo_refund` refunds 1 magazine ammo on counter/reaction/crit
        const isCounterOrCrit =
          elemDamage.bodyRelation === "counter" ||
          elemDamage.shieldRelation === "counter" ||
          triggeredReaction ||
          p.damage > p.config.damage * 1.1 ||
          this.weaponSystem.activeSlot.config.archetype === "precision";
        const combinedRefundChance = Math.min(
          1,
          cultEffects.critAmmoRefundChance + p.forgeCritAmmoRefundChance,
        );
        if (
          isCounterOrCrit &&
          combinedRefundChance > 0 &&
          this.critAmmoRefundCooldownMs <= 0 &&
          this.rng.next() < combinedRefundChance
        ) {
          this.weaponSystem.refundActiveMagazineAmmo(1);
          this.critAmmoRefundCooldownMs = cultEffects.critAmmoRefundCooldownMs;
        }

        this.gameFeel.spawnDebris(
          p.x,
          p.y,
          p.vx,
          p.vy,
          killed ? "#F472B6" : p.config.outlineColor,
          killed ? 9 : 4,
          () => this.rng.next(),
        );

        const activeWeaponHitstop = this.weaponSystem.activeSlot.config.hitstopMs ?? 0;
        if (killed) {
          this.onEnemyDefeated(enemy);
          this.gameFeel.triggerHitstop(
            enemy.config.isBoss ? 100 : Math.max(30, activeWeaponHitstop),
          );
          this.gameFeel.triggerDirectionalShake(
            p.vx,
            p.vy,
            enemy.config.isBoss ? 7 : 3.5,
            enemy.config.isBoss ? 220 : 95,
          );
        } else if (activeWeaponHitstop > 0) {
          this.gameFeel.triggerHitstop(activeWeaponHitstop);
        }
      }

      if (p.remainingPierce > 0) {
        p.remainingPierce -= 1;
      } else {
        this.projectilePool.release(p);
        break;
      }
    }
  }

  private tryTriggerKillArmorChance(): boolean {
    const cult = this.cultivationSystem.effects;
    if (cult.killArmorChance <= 0 || this.killArmorCooldownMs > 0) {
      return false;
    }
    if (this.rng.next() < cult.killArmorChance) {
      this.player.armor += 1;
      this.killArmorCooldownMs = cult.killArmorCooldownMs;
      this.gameFeel.spawnShockwave(this.player.x, this.player.y, 28, PALETTE.ui.armor, 180);
      return true;
    }
    return false;
  }

  private onEnemyDefeated(enemy: EnemyEntity): void {
    this.enemiesDefeated += 1;
    if (enemy.config.isBoss) {
      this.emitAudioEvent({ type: "boss_kill" });
      this.recordedDefeatedBossFloors.add(this.floorNumber);
      this.recordCodexAndNotify("boss", enemy.config.id);
      this.incrementAchievementAndNotify("bosses_defeated_total", 1);
    } else if (!enemy.isImmortal) {
      this.recordCodexAndNotify("enemy", enemy.config.id);
      this.incrementAchievementAndNotify("enemies_defeated_total", 1);
    }

    // Cultivation EXP gain & kill_armor_chance trigger
    const expGain = enemy.config.isBoss
      ? this.cultivationSystem.expRules.bossKillExp
      : enemy.isCursedElite
        ? this.cultivationSystem.expRules.eliteKillExp
        : this.cultivationSystem.expRules.normalKillExp;
    this.grantCultivationExp(expGain);
    this.tryTriggerKillArmorChance();

    // Optional death projectile ring (skipped when pushed into abyss pit!)
    if (enemy.config.deathProjectile && !enemy.pitFallKilled) {
      const projCfg = this.bundle.projectiles.get(enemy.config.deathProjectile.projectileId);
      if (projCfg) {
        const n = enemy.config.deathProjectile.bulletCount;
        for (let i = 0; i < n; i++) {
          const angle = (i / n) * Math.PI * 2;
          this.projectilePool.acquire({
            config: projCfg,
            ownerId: enemy.id,
            x: enemy.x,
            y: enemy.y,
            angleRad: angle,
          });
        }
      }
    }

    // Regular enemy loot drops (Boss drops are handled on boss room clear)
    if (!enemy.config.isBoss && !enemy.pitFallKilled) {
      const loot = enemy.config.lootTable;
      const baseCoins = this.rng.int(loot.coinMin, loot.coinMax);
      const eliteCoins = enemy.isCursedElite ? Math.ceil(baseCoins * 1.5) : baseCoins;
      const coinAmt =
        eliteCoins > 0
          ? Math.max(1, Math.round(eliteCoins * this.anomalyModifiers.coinDropMultiplier))
          : 0;
      if (coinAmt > 0) {
        this.spawnPickup(this.currentRoom, "item_spirit_stone", enemy.x, enemy.y, coinAmt);
      }
      if (enemy.isCursedElite) {
        this.metaManager.addDaoEssence(1);
      }
      for (const drop of loot.drops) {
        if (this.rng.next() <= drop.chance) {
          const cnt = this.rng.int(drop.minCount ?? 1, drop.maxCount ?? 1);
          this.spawnPickup(this.currentRoom, drop.itemId, enemy.x + 8, enemy.y, cnt);
        }
      }
    }
  }

  private executeReactionEffect(
    primaryTarget: EnemyEntity,
    reaction: TriggeredReactionOutput,
  ): boolean {
    let primaryKilled = false;

    this.reactionEvents.push({
      tick: this.tickCounter,
      targetId: primaryTarget.id,
      reactionId: reaction.reactionId,
      name: reaction.name,
      effectType: reaction.effectType,
      x: primaryTarget.x,
      y: primaryTarget.y,
      damage: reaction.reactionDamage,
    });
    this.emitAudioEvent({ type: "element_reaction", reactionId: reaction.reactionId });
    this.incrementAchievementAndNotify("reactions_triggered_total", 1);
    this.gameFeel.spawnFloatingText({
      x: primaryTarget.x,
      y: primaryTarget.y - primaryTarget.halfH - 14,
      text: `${reaction.name}!`,
      kind: "reaction",
      color: reaction.color,
      rng: () => this.rng.next(),
    });

    this.setBanner(
      `${reaction.name} (${WUXING_PALETTE[reaction.elements[0]].label}+${WUXING_PALETTE[reaction.elements[1]].label})`,
      1800,
    );
    this.pushReactionBadge(
      reaction.reactionId,
      reaction.name,
      Math.max(1500, reaction.durationMs),
    );

    this.gameFeel.spawnShockwave(
      primaryTarget.x,
      primaryTarget.y,
      Math.max(32, reaction.areaRadiusPx),
      reaction.color,
      240,
    );
    this.gameFeel.spawnSpriteEffect({
      spriteId: reaction.vfxSpriteId,
      animation: "vfx_play",
      x: primaryTarget.x,
      y: primaryTarget.y,
      durationMs: 320,
      frameCount: 4,
      fallbackColor: reaction.color,
      fallbackRadiusPx: Math.max(20, Math.min(36, reaction.areaRadiusPx * 0.5)),
    });
    if (reaction.hitstopMs > 0) {
      this.gameFeel.triggerHitstop(reaction.hitstopMs);
    }

    const targetsInArea = this.enemySystem.allEnemies.filter(
      (e) =>
        e.alive &&
        (e.id === primaryTarget.id ||
          (reaction.areaRadiusPx > 0 &&
            Math.hypot(e.x - primaryTarget.x, e.y - primaryTarget.y) <=
              reaction.areaRadiusPx)),
    );

    if (reaction.effectType === "dot_burn") {
      for (const t of targetsInArea) {
        this.elementEngine.applyDotBurn(t.elementState, reaction);
      }
      this.igniteOilAt(primaryTarget.x, primaryTarget.y);
    } else if (
      reaction.effectType === "slow_pierce" ||
      reaction.effectType === "vapor_burst" ||
      reaction.effectType === "temper_shatter"
    ) {
      for (const t of targetsInArea) {
        this.elementEngine.applySlow(
          t.elementState,
          reaction.slowMultiplier,
          reaction.durationMs,
        );
        const died = t.takeDamage(reaction.reactionDamage);
        this.recordTrainingDamage(t, reaction.reactionDamage);
        this.gameFeel.spawnDamageNumber({
          x: t.x,
          y: t.y - t.halfH - 4,
          damage: reaction.reactionDamage,
          isCrit: true,
          rng: () => this.rng.next(),
        });
        this.activeItemSystem.addDamageCharge(reaction.reactionDamage);
        if (t.id === primaryTarget.id && died) {
          primaryKilled = true;
        } else if (died) {
          this.onEnemyDefeated(t);
        }
      }
    } else if (reaction.effectType === "lava_zone") {
      const tickInterval = Math.max(50, reaction.tickIntervalMs);
      const totalTicks = Math.max(1, Math.floor(reaction.durationMs / tickInterval));
      this.activeHazardZones.push({
        id: `zone_${this.nextZoneId++}`,
        reactionId: reaction.reactionId,
        faction: "player",
        x: primaryTarget.x,
        y: primaryTarget.y,
        radiusPx: Math.max(24, reaction.areaRadiusPx),
        damagePerTick: reaction.reactionDamage / totalTicks,
        tickIntervalMs: tickInterval,
        tickAccumulatorMs: 0,
        remainingMs: Math.max(500, reaction.durationMs),
        color: reaction.color,
      });
      this.igniteOilAt(primaryTarget.x, primaryTarget.y);
    } else if (reaction.effectType === "root_regen") {
      for (const t of targetsInArea) {
        this.elementEngine.applySlow(t.elementState, reaction.slowMultiplier, reaction.durationMs);
        const died = t.takeDamage(reaction.reactionDamage);
        this.recordTrainingDamage(t, reaction.reactionDamage);
        this.gameFeel.spawnDamageNumber({
          x: t.x,
          y: t.y - t.halfH - 4,
          damage: reaction.reactionDamage,
          isCrit: true,
          rng: () => this.rng.next(),
        });
        this.activeItemSystem.addDamageCharge(reaction.reactionDamage);
        if (t.id === primaryTarget.id && died) {
          primaryKilled = true;
        } else if (died) {
          this.onEnemyDefeated(t);
        }
      }
      if (reaction.healHalfHearts > 0 && !this.characterConfig.stats.armorOnly) {
        const before = this.player.halfHearts;
        this.player.halfHearts = Math.min(
          this.player.maxHalfHearts,
          this.player.halfHearts + reaction.healHalfHearts,
        );
        const gained = this.player.halfHearts - before;
        if (gained > 0) {
          this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, gained, false, () => this.rng.next());
        }
      }
    } else if (reaction.effectType === "knockback_armor") {
      for (const t of targetsInArea) {
        const dx = t.x - primaryTarget.x;
        const dy = t.y - primaryTarget.y;
        const dist = Math.hypot(dx, dy);
        const nx = dist > 1e-4 ? dx / dist : Math.cos(this.player.facingAngleRad);
        const ny = dist > 1e-4 ? dy / dist : Math.sin(this.player.facingAngleRad);
        const died = t.takeDamage(
          reaction.reactionDamage,
          nx * reaction.knockbackPxPerSec,
          ny * reaction.knockbackPxPerSec,
        );
        this.recordTrainingDamage(t, reaction.reactionDamage);
        this.gameFeel.spawnDamageNumber({
          x: t.x,
          y: t.y - t.halfH - 4,
          damage: reaction.reactionDamage,
          isCrit: true,
          rng: () => this.rng.next(),
        });
        this.activeItemSystem.addDamageCharge(reaction.reactionDamage);
        if (t.id === primaryTarget.id && died) {
          primaryKilled = true;
        } else if (died) {
          this.onEnemyDefeated(t);
        }
      }
      if (reaction.armorGrantAmount > 0) {
        this.player.armor += reaction.armorGrantAmount;
        this.gameFeel.spawnHealNumber(this.player.x, this.player.y - 12, reaction.armorGrantAmount, true, () => this.rng.next());
      }
    }

    return primaryKilled;
  }

  private pushReactionBadge(id: string, name: string, durationMs: number): void {
    const existing = this.activeReactionBadges.find((b) => b.id === id);
    if (existing) {
      existing.remainingMs = durationMs;
      existing.durationMs = durationMs;
      return;
    }
    this.activeReactionBadges.push({
      id,
      name,
      remainingMs: durationMs,
      durationMs,
    });
  }

  private setBanner(text: string, durationMs = 2000): void {
    this.bannerText = text;
    this.bannerRemainingMs = durationMs;
  }

  private stepBannersAndBadges(dtMs: number): void {
    if (this.bannerRemainingMs > 0) {
      this.bannerRemainingMs = Math.max(0, this.bannerRemainingMs - dtMs);
      if (this.bannerRemainingMs <= 0) {
        this.bannerText = null;
      }
    }

    for (let i = this.activeReactionBadges.length - 1; i >= 0; i--) {
      const b = this.activeReactionBadges[i]!;
      b.remainingMs -= dtMs;
      if (b.remainingMs <= 0) {
        this.activeReactionBadges.splice(i, 1);
      }
    }
  }

  private checkEnemyContactDamage(): void {
    if (this.dodgeRoll.isInvulnerable || this.player.hurtInvulnMs > 0) {
      return;
    }
    const phw = this.characterConfig.hitbox.widthPx / 2;
    const phh = this.characterConfig.hitbox.heightPx / 2;

    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive || enemy.effectiveContactDamage <= 0) continue;
      const overlapX = Math.abs(this.player.x - enemy.x) < phw + enemy.halfW;
      const overlapY = Math.abs(this.player.y - enemy.y) < phh + enemy.halfH;
      if (overlapX && overlapY) {
        this.applyPlayerDamage(enemy.effectiveContactDamage);
        return;
      }
    }
  }

  private handlePlayerPitFall(): void {
    this.dodgeRoll.reset();
    this.player.x = this.player.lastSafePos.x;
    this.player.y = this.player.lastSafePos.y;
    this.player.recoilVx = 0;
    this.player.recoilVy = 0;

    if (this.player.hurtInvulnMs <= 0) {
      this.applyPlayerDamage(1);
    }
  }

  private stepFrostClones(dtMs: number): void {
    for (let i = this.frostClones.length - 1; i >= 0; i--) {
      const clone = this.frostClones[i]!;
      clone.remainingMs -= dtMs;
      if (clone.remainingMs > 0) {
        continue;
      }
      this.frostClones.splice(i, 1);

      this.emitAudioEvent({ type: "element_reaction", reactionId: "react_hanfeng" });
      this.gameFeel.spawnShockwave(clone.x, clone.y, clone.radiusPx, WUXING_PALETTE.water.outline, 240);
      this.gameFeel.spawnSpriteEffect({
        spriteId: "spr_vfx_react_hanfeng",
        animation: "vfx_play",
        x: clone.x,
        y: clone.y,
        durationMs: 280,
        frameCount: 4,
        fallbackColor: WUXING_PALETTE.water.outline,
        fallbackRadiusPx: Math.round(clone.radiusPx * 0.5),
      });

      for (const enemy of this.enemySystem.allEnemies) {
        if (!enemy.alive) continue;
        const dist = Math.hypot(enemy.x - clone.x, enemy.y - clone.y);
        if (dist > clone.radiusPx + Math.max(enemy.halfW, enemy.halfH)) continue;

        if (enemy.isMimicDisguised) {
          enemy.awakenMimic();
        }
        this.elementEngine.applySlow(enemy.elementState, 0.65, 1600);
        let killed = enemy.takeDamage(clone.damage);
        this.activeItemSystem.addDamageCharge(clone.damage);
        if (!killed && enemy.alive) {
          const st = this.elementEngine.processElementStatus({
            targetState: enemy.elementState,
            incoming: { element: "water", durationMs: 4000, stacks: 1 },
            triggerDamage: clone.damage,
            attackerBonuses: this.getEffectiveElementalBonuses(),
            reactionModifiers: this.reactionModifiers,
          });
          if (st.action === "reacted" && st.reaction) {
            if (this.executeReactionEffect(enemy, st.reaction)) {
              killed = true;
            }
          }
        }
        if (killed) {
          this.onEnemyDefeated(enemy);
        }
      }
    }
  }

  private stepPendingThunderStrikes(dtMs: number): void {
    for (let i = this.pendingThunderStrikes.length - 1; i >= 0; i--) {
      const strike = this.pendingThunderStrikes[i]!;
      strike.remainingMs -= dtMs;
      if (strike.remainingMs > 0) {
        continue;
      }
      this.pendingThunderStrikes.splice(i, 1);

      const strikeColor = WUXING_PALETTE[strike.element].outline;
      this.activeLightningVfx.push({
        x: strike.x,
        y: strike.y,
        color: "#FDE047",
        remainingMs: 260,
        totalMs: 260,
      });
      this.gameFeel.spawnShockwave(strike.x, strike.y, strike.radiusPx, strikeColor, 220);
      this.gameFeel.triggerDirectionalShake(0, 1, 5, 140);
      this.emitAudioEvent({ type: "element_reaction", reactionId: "tribulation_thunder" });

      // Dodge-roll invulnerability frames cleanly evade the delayed lightning strike
      if (
        !this.dodgeRoll.isInvulnerable &&
        this.player.hurtInvulnMs <= 0 &&
        Math.hypot(this.player.x - strike.x, this.player.y - strike.y) <= strike.radiusPx
      ) {
        this.applyPlayerDamage(strike.damage);
      }
    }
  }

  private stepLightningVfx(dtMs: number): void {
    for (let i = this.activeLightningVfx.length - 1; i >= 0; i--) {
      const fx = this.activeLightningVfx[i]!;
      fx.remainingMs -= dtMs;
      if (fx.remainingMs <= 0) {
        this.activeLightningVfx.splice(i, 1);
      }
    }
  }

  private renderFrostClones(renderer: IRenderer): void {
    for (const clone of this.frostClones) {
      const progress = 1 - Math.max(0, clone.remainingMs) / Math.max(1, clone.totalMs);
      renderer.drawCircle({
        x: clone.x,
        y: clone.y,
        radius: 9 + progress * 4,
        fillColor: WUXING_PALETTE.water.core,
        strokeColor: WUXING_PALETTE.water.outline,
        lineWidth: 1.5,
        alpha: 0.65,
      });
      renderer.drawRing({
        x: clone.x,
        y: clone.y,
        radius: Math.max(8, clone.radiusPx * (0.4 + progress * 0.6)),
        strokeColor: WUXING_PALETTE.water.outline,
        lineWidth: 2,
        alpha: 0.55 + progress * 0.35,
      });
    }
  }

  private renderPendingThunderStrikes(renderer: IRenderer): void {
    for (const strike of this.pendingThunderStrikes) {
      const progress = 1 - Math.max(0, strike.remainingMs) / Math.max(1, strike.totalMs);
      const imminent = progress > 0.72;
      // Outer red warning circle
      renderer.drawCircle({
        x: strike.x,
        y: strike.y,
        radius: strike.radiusPx,
        fillColor: "#EF4444",
        strokeColor: imminent ? "#FDE047" : "#EF4444",
        lineWidth: imminent ? 2.5 : 1.5,
        alpha: 0.22 + progress * 0.2,
      });
      // Shrinking countdown ring converging to center
      renderer.drawRing({
        x: strike.x,
        y: strike.y,
        radius: Math.max(4, strike.radiusPx * (1 - progress)),
        strokeColor: imminent ? "#FFFDF0" : "#F5D042",
        lineWidth: 2,
        alpha: 0.85,
      });
      // Cross warning lines
      const arm = Math.round(strike.radiusPx * 0.55);
      renderer.drawLine({
        x1: strike.x - arm,
        y1: strike.y,
        x2: strike.x + arm,
        y2: strike.y,
        color: "#EF4444",
        lineWidth: 1,
        dashed: !imminent,
        alpha: 0.8,
      });
      renderer.drawLine({
        x1: strike.x,
        y1: strike.y - arm,
        x2: strike.x,
        y2: strike.y + arm,
        color: "#EF4444",
        lineWidth: 1,
        dashed: !imminent,
        alpha: 0.8,
      });
    }
  }

  private renderLightningVfx(renderer: IRenderer): void {
    for (const fx of this.activeLightningVfx) {
      const alpha = Math.max(0.1, fx.remainingMs / Math.max(1, fx.totalMs));
      renderer.drawLine({
        x1: fx.x - 5,
        y1: fx.y - 110,
        x2: fx.x + 4,
        y2: fx.y - 52,
        color: fx.color,
        lineWidth: 3,
        alpha,
      });
      renderer.drawLine({
        x1: fx.x + 4,
        y1: fx.y - 52,
        x2: fx.x,
        y2: fx.y,
        color: "#FFFDF0",
        lineWidth: 2.5,
        alpha,
      });
      renderer.drawCircle({
        x: fx.x,
        y: fx.y,
        radius: 10,
        fillColor: "#FFFDF0",
        strokeColor: fx.color,
        lineWidth: 2,
        alpha,
      });
    }
  }

  private renderHazardZones(renderer: IRenderer): void {
    for (const zone of this.activeHazardZones) {
      const isEnemyZone = zone.faction === "enemy";
      renderer.drawCircle({
        x: zone.x,
        y: zone.y,
        radius: zone.radiusPx,
        fillColor: zone.color,
        strokeColor: isEnemyZone ? "#EF4444" : "#FDE047",
        lineWidth: isEnemyZone ? 2 : 1,
        alpha: isEnemyZone ? 0.34 : 0.28,
      });
    }
  }

  private renderSlowFields(renderer: IRenderer): void {
    for (const field of this.slowFields) {
      const fade = Math.min(1, field.remainingMs / 700);
      renderer.drawCircle({
        x: field.x,
        y: field.y,
        radius: field.radiusPx,
        fillColor: WUXING_PALETTE.earth.outline,
        strokeColor: "#FDE047",
        lineWidth: 2,
        alpha: 0.2 * fade,
      });
      renderer.drawRing({
        x: field.x,
        y: field.y,
        radius: field.radiusPx - 4 + Math.sin(this.tickCounter * 0.12) * 2,
        strokeColor: "#F5D042",
        lineWidth: 1.5,
        alpha: 0.72 * fade,
      });
    }
  }

  private renderFireCrow(renderer: IRenderer): void {
    if (!this.fireCrow) return;
    const bob = Math.sin(this.tickCounter * 0.2) * 2;
    const fx = this.fireCrow.x;
    const fy = this.fireCrow.y + bob;

    // Fiery aura glow
    renderer.drawCircle({
      x: fx,
      y: fy,
      radius: 8,
      fillColor: WUXING_PALETTE.fire.outline,
      alpha: 0.28,
    });
    // Pixel fire crow body & wing silhouettes
    renderer.drawCircle({
      x: fx,
      y: fy,
      radius: 4.5,
      fillColor: "#F97316",
      strokeColor: "#FEF08A",
      lineWidth: 1,
      alpha: 0.96,
    });
    const wingY = fy - 1 + (Math.floor(this.tickCounter / 6) % 2 === 0 ? -2 : 1);
    renderer.drawRect({ x: fx - 7, y: wingY, width: 4, height: 2, fillColor: "#FB923C" });
    renderer.drawRect({ x: fx + 3, y: wingY, width: 4, height: 2, fillColor: "#FB923C" });
    renderer.drawRect({ x: fx + 2, y: fy - 1, width: 2, height: 1, fillColor: "#FFF3D6" });
  }

  private renderActivePet(renderer: IRenderer): void {
    const pet = this.petSystem?.activePet;
    const stageCfg = this.petSystem?.currentStageConfig;
    if (!pet || !stageCfg) return;

    const bob = Math.sin(this.tickCounter * 0.16 + 1.1) * 2;
    const px = this.petSystem.x;
    const py = this.petSystem.y + bob;
    const elemPal = WUXING_PALETTE[pet.element];
    const scale = stageCfg.scaleMultiplier ?? (this.petSystem.stage === 3 ? 1.2 : this.petSystem.stage === 2 ? 1.05 : 0.9);

    // Vine snare link lines (青木藤精)
    for (const link of this.petSystem.activeVineLinks) {
      const alpha = Math.min(1, link.remainingMs / Math.max(1, link.totalMs));
      renderer.drawLine({
        x1: px,
        y1: py,
        x2: link.targetX,
        y2: link.targetY,
        color: "#34D399",
        lineWidth: 2,
        alpha: 0.78 * alpha,
      });
    }

    // WuXing stage aura & synergy shimmer ring
    const baseAuraR = 9 + this.petSystem.stage * 2.5;
    renderer.drawCircle({
      x: px,
      y: py,
      radius: baseAuraR,
      fillColor: elemPal.outline,
      alpha: 0.18 + this.petSystem.stage * 0.05,
    });
    if (this.petSystem.synergyActive) {
      renderer.drawRing({
        x: px,
        y: py,
        radius: baseAuraR + 2.5 + Math.sin(this.tickCounter * 0.15) * 1.2,
        strokeColor: "#F5D042",
        lineWidth: 1.2,
        alpha: 0.72,
      });
    }
    if (pet.abilityType === "orbit_shield_slow" && this.petSystem.blockCooldownRemainingMs <= 0) {
      renderer.drawRing({
        x: px,
        y: py,
        radius: 13 * scale,
        strokeColor: "#38BDF8",
        lineWidth: 1.5,
        alpha: 0.65,
      });
    }

    // Prefer real sprite manifest frames (`spr_pet_*`); graceful WuXing pixel silhouette fallback
    const frameIndex = Math.floor(this.tickCounter / 10) % 4;
    const shapeByAbility =
      pet.abilityType === "sword_assist_crit"
        ? "diamond"
        : pet.abilityType === "magnet_quake_knockback"
          ? "rect"
          : "circle";
    renderer.drawSprite({
      spriteId: pet.spriteId,
      animation: this.petSystem.stage >= 3 ? "stage3" : this.petSystem.stage === 2 ? "stage2" : "idle",
      frameIndex,
      x: px,
      y: py,
      scale,
      flipX: this.petSystem.facingFlipX,
      fallbackOverride: {
        shape: shapeByAbility,
        fillColor: elemPal.outline,
        outlineColor: this.petSystem.stage >= 3 ? "#F5D042" : elemPal.core,
        widthPx: Math.round(12 * scale),
        heightPx: Math.round(12 * scale),
      },
    });

    // Stage rank pips (1 = 幼灵, 2 = 灵兽, 3 = 圣兽)
    const pipCount = this.petSystem.stage;
    const pipStartX = px - ((pipCount - 1) * 4) / 2;
    const pipY = py - Math.round(9 * scale) - 3;
    for (let i = 0; i < pipCount; i++) {
      renderer.drawRect({
        x: pipStartX + i * 4 - 1,
        y: pipY,
        width: 2.5,
        height: 2.5,
        fillColor: pipCount >= 3 ? "#F5D042" : elemPal.core,
        strokeColor: "#0F172A",
        lineWidth: 0.5,
      });
    }
  }

  private renderHubBackdrop(renderer: IRenderer): void {
    const { width, height } = renderer.getViewportSize();
    renderer.beginFrame("#0F1219", { x: 0, y: 0, shakeX: 0, shakeY: 0, zoom: 1 });
    renderer.beginScreenSpace();

    // Subtle ancient courtyard floor border & Bagua center seal
    renderer.drawScreenRect({
      x: 16,
      y: 16,
      width: width - 32,
      height: height - 32,
      fillColor: "#171C28",
      strokeColor: "#B8974A",
      lineWidth: 2,
      alpha: 0.92,
    });
    renderer.drawRing({
      x: width / 2,
      y: height / 2,
      radius: 82 + Math.sin(this.tickCounter * 0.05) * 3,
      strokeColor: "#B8974A",
      lineWidth: 2,
      alpha: 0.28,
    });
    renderer.drawScreenText({
      x: width / 2,
      y: 32,
      text: "宗门洞府 · 五行修仙秘境",
      color: "#F5D042",
      font: "bold 16px ui-monospace, Menlo, Consolas, monospace",
      align: "center",
    });

    const hub = this.metaManager.buildHubSnapshot(this.bundle);
    renderer.drawScreenText({
      x: width / 2,
      y: 56,
      text: `永久道源：${hub.daoEssence}   累计历练：${hub.totalRuns}   最高层数：${hub.bestFloor}`,
      color: "#CBD5E1",
      font: "11px ui-monospace, Menlo, Consolas, monospace",
      align: "center",
    });

    // 4 Character showcase tiles on canvas (cleanly sits behind DOM Hub UI)
    const cardW = 122;
    const gap = 12;
    const startX = Math.round((width - (cardW * hub.characters.length + gap * Math.max(0, hub.characters.length - 1))) / 2);
    hub.characters.forEach((ch, idx) => {
      const cx = startX + idx * (cardW + gap);
      const cy = 92;
      const isSelected = ch.id === hub.selectedCharacterId;
      const pal = WUXING_PALETTE[ch.spiritRoot];
      renderer.drawScreenRect({
        x: cx,
        y: cy,
        width: cardW,
        height: 112,
        fillColor: isSelected ? "#1F2937" : "#131722",
        strokeColor: isSelected ? "#F5D042" : ch.unlocked ? pal.outline : "#334155",
        lineWidth: isSelected ? 2 : 1,
        alpha: ch.unlocked ? 0.95 : 0.6,
      });
      renderer.drawScreenText({
        x: cx + cardW / 2,
        y: cy + 12,
        text: ch.name,
        color: ch.unlocked ? pal.core : "#94A3B8",
        font: "bold 11px ui-monospace, Menlo, Consolas, monospace",
        align: "center",
      });
      renderer.drawScreenText({
        x: cx + cardW / 2,
        y: cy + 32,
        text: ch.sectTitle,
        color: "#94A3B8",
        font: "10px ui-monospace, Menlo, Consolas, monospace",
        align: "center",
      });
      renderer.drawScreenText({
        x: cx + cardW / 2,
        y: cy + 54,
        text: ch.maxHp === 0 ? `纯罡气 ${ch.startingArmor}` : `气血 ${ch.maxHp / 2} / 罡 ${ch.startingArmor}`,
        color: "#E2E8F0",
        font: "10px ui-monospace, Menlo, Consolas, monospace",
        align: "center",
      });
      renderer.drawScreenText({
        x: cx + cardW / 2,
        y: cy + 74,
        text: ch.starterWeaponName,
        color: pal.outline,
        font: "10px ui-monospace, Menlo, Consolas, monospace",
        align: "center",
      });
      renderer.drawScreenText({
        x: cx + cardW / 2,
        y: cy + 92,
        text: isSelected ? "【已选定】" : ch.unlocked ? "已解锁" : "未解锁",
        color: isSelected ? "#F5D042" : ch.unlocked ? "#4ADE80" : "#F87171",
        font: "bold 10px ui-monospace, Menlo, Consolas, monospace",
        align: "center",
      });
    });

    renderer.endFrame();
  }

  private handleActiveItemPress(): void {
    let targetLockedChest: SpiritChestRuntime | null = null;

    const act = this.activeItemSystem.tryActivate({
      playerX: this.player.x,
      playerY: this.player.y,
      projectilePool: this.projectilePool,
      canActivateEffect: (effectType, params) => {
        if (effectType === "lockpick_chest") {
          const rangePx = typeof params.rangePx === "number" ? params.rangePx : 56;
          let bestDist = rangePx;
          for (const chest of this.currentRoom.chests) {
            if (chest.opened || !chest.locked || chest.jammed) continue;
            const d = Math.hypot(this.player.x - chest.x, this.player.y - chest.y);
            if (d <= bestDist) {
              bestDist = d;
              targetLockedChest = chest;
            }
          }
          if (!targetLockedChest) {
            this.setBanner("附近无已上锁的灵宝匣", 1600);
            return false;
          }
        }
        return true;
      },
    });

    if (!act.activated) {
      return;
    }

    if (act.effectType === "lockpick_chest" && act.lockpick && targetLockedChest) {
      const chest = targetLockedChest as SpiritChestRuntime;
      const roll = this.rng.next();
      if (roll < act.lockpick.successChance) {
        chest.locked = false;
        chest.opened = true;
        this.emitAudioEvent({ type: "chest_open" });
        this.spawnChestReward(this.currentRoom, chest);
        this.gameFeel.spawnShockwave(chest.x, chest.y, 48, WUXING_PALETTE.wood.outline, 220);
        this.setBanner("玄机破禁符显灵！免费解封灵宝匣（未耗玉钥）", 2400);
      } else {
        chest.jammed = true;
        this.emitAudioEvent({ type: "player_hurt", armorBroken: false });
        this.gameFeel.spawnShockwave(chest.x, chest.y, 34, "#EF4444", 180);
        this.setBanner("玄机破禁符反噬！该灵宝匣已锁死无法再启", 2400);
      }
      return;
    }

    if (act.effectType === "time_slow_field" && act.slowField) {
      this.slowFields.push({
        id: `slow_${this.nextZoneId++}`,
        x: this.player.x,
        y: this.player.y,
        radiusPx: act.slowField.radiusPx,
        remainingMs: act.slowField.durationMs,
        durationMs: act.slowField.durationMs,
        enemySlowMultiplier: act.slowField.enemySlowMultiplier,
        bulletSlowMultiplier: act.slowField.bulletSlowMultiplier,
      });
      this.emitAudioEvent({ type: "blank" });
      this.gameFeel.spawnShockwave(
        this.player.x,
        this.player.y,
        act.slowField.radiusPx,
        WUXING_PALETTE.earth.outline,
        260,
      );
      if (act.bannerText) {
        this.setBanner(act.bannerText, 2200);
      }
      return;
    }

    if (act.fireCrowBurst) {
      const burst = act.fireCrowBurst;
      const cx = this.player.x;
      const cy = this.player.y;

      // Ensure fire crow familiar exists & reveal any disguised mimics in the room
      if (!this.fireCrow) {
        this.fireCrow = {
          x: cx - 16,
          y: cy - 12,
          orbitAngleRad: 0,
          warnedMimicId: null,
        };
      }
      for (const enemy of this.enemySystem.allEnemies) {
        if (enemy.alive && enemy.isMimicDisguised) {
          enemy.warnedByFamiliar = true;
          this.fireCrow.warnedMimicId = enemy.id;
        }
      }

      // Deal AoE flame burst damage + apply elemental status mark + awaken mimics in range
      for (const enemy of this.enemySystem.allEnemies) {
        if (!enemy.alive) continue;
        const dist = Math.hypot(enemy.x - cx, enemy.y - cy);
        if (dist > burst.radiusPx + Math.max(enemy.halfW, enemy.halfH)) {
          continue;
        }
        let killed = enemy.takeDamage(burst.damage);
        if (!killed && enemy.alive && burst.applyElement !== "none") {
          const statusRes = this.elementEngine.processElementStatus({
            targetState: enemy.elementState,
            incoming: {
              element: burst.applyElement,
              durationMs: 4200,
              stacks: 1,
            },
            triggerDamage: burst.damage,
            attackerBonuses: this.getEffectiveElementalBonuses(),
            reactionModifiers: this.reactionModifiers,
          });
          if (statusRes.action === "reacted" && statusRes.reaction) {
            if (this.executeReactionEffect(enemy, statusRes.reaction)) {
              killed = true;
            }
          }
        }
        if (killed) {
          this.onEnemyDefeated(enemy);
        }
      }

      if (burst.applyElement === "fire") {
        this.currentRoom.terrainSystem.igniteSpiritOilInRadius(cx, cy, burst.radiusPx);
        const detonations = this.currentRoom.terrainSystem.detonatePoisonMistInRadius(
          cx,
          cy,
          burst.radiusPx,
        );
        for (const det of detonations) {
          if (det.center) {
            this.applyPoisonDetonationBurst(det.center.x, det.center.y, det.radiusPx, det.damage);
          }
        }
      }

      this.emitAudioEvent({ type: "element_reaction", reactionId: "fire_crow_burst" });
      this.gameFeel.spawnShockwave(cx, cy, burst.radiusPx, WUXING_PALETTE.fire.outline, 260);
      this.gameFeel.triggerDirectionalShake(0, -1, 3.5, 110);
      if (act.bannerText) {
        this.setBanner(act.bannerText, 2400);
      }
      return;
    }

    this.emitAudioEvent({ type: "blank" });
    this.gameFeel.spawnShockwave(
      this.player.x,
      this.player.y,
      Math.max(48, act.clearRadiusPx),
      WUXING_PALETTE.metal.outline,
      240,
    );
    this.gameFeel.triggerDirectionalShake(0, -1, 3, 100);
    if (act.bannerText) {
      this.setBanner(act.bannerText, 2200);
    }
  }

  private stepSlowFields(dtMs: number): void {
    // Reset external slow multiplier on all enemies first
    for (const enemy of this.enemySystem.allEnemies) {
      enemy.externalSlowMultiplier = 1;
    }

    for (let i = this.slowFields.length - 1; i >= 0; i--) {
      const field = this.slowFields[i]!;
      field.remainingMs -= dtMs;
      if (field.remainingMs <= 0) {
        this.slowFields.splice(i, 1);
        continue;
      }
      for (const enemy of this.enemySystem.allEnemies) {
        if (!enemy.alive) continue;
        if (Math.hypot(enemy.x - field.x, enemy.y - field.y) <= field.radiusPx + Math.max(enemy.halfW, enemy.halfH)) {
          enemy.externalSlowMultiplier = Math.min(
            enemy.externalSlowMultiplier,
            field.enemySlowMultiplier,
          );
        }
      }
    }
  }

  private stepTerrainSystem(dtMs: number): void {
    const events = this.currentRoom.terrainSystem.step(dtMs, {
      playerX: this.player.x,
      playerY: this.player.y,
      playerInvulnerable: this.dodgeRoll.isInvulnerable,
      playerAirborne: this.dodgeRoll.isAirborne,
      spikesExtended: this.spikesExtended,
      enemies: this.enemySystem.allEnemies,
    });

    if (events.poisonPlayerDamage > 0 && !this.dodgeRoll.isInvulnerable && this.player.hurtInvulnMs <= 0) {
      this.applyPlayerDamage(
        Math.max(1, Math.round(events.poisonPlayerDamage * this.anomalyModifiers.hazardDamageMultiplier)),
      );
      this.setBanner("毒瘴侵体！气血受损", 1500);
    }

    // Spirit Pool wets enemies: extinguishes active fire burns and refreshes water mark
    for (const enemy of events.poolWetEnemies) {
      if (!enemy.alive) continue;
      if (enemy.elementState.activeDots.length > 0) {
        enemy.elementState.activeDots.length = 0;
      }
      if (!enemy.elementState.activeMark || enemy.elementState.activeMark.element === "water") {
        enemy.elementState.activeMark = { element: "water", stacks: 1, remainingMs: 2200 };
      }
    }

    const hazardMult = this.anomalyModifiers.hazardDamageMultiplier;

    // Burning Spirit Oil ticks fire damage + attaches fire mark
    for (const hit of events.oilBurnHits) {
      if (!hit.enemy.alive) continue;
      const dmg = hit.damage * hazardMult;
      const died = hit.enemy.takeDamage(dmg);
      this.activeItemSystem.addDamageCharge(dmg);
      if (died) {
        this.onEnemyDefeated(hit.enemy);
      } else {
        const st = this.elementEngine.processElementStatus({
          targetState: hit.enemy.elementState,
          incoming: { element: "fire", durationMs: 3000, stacks: 1 },
          triggerDamage: dmg,
          attackerBonuses: this.getEffectiveElementalBonuses(),
          reactionModifiers: this.reactionModifiers,
        });
        if (st.action === "reacted" && st.reaction) {
          const rk = this.executeReactionEffect(hit.enemy, st.reaction);
          if (rk) this.onEnemyDefeated(hit.enemy);
        }
      }
    }

    // Poison Mist & Spike Array enemy hits
    for (const hit of [...events.poisonEnemyHits, ...events.spikeEnemyHits]) {
      if (!hit.enemy.alive) continue;
      const died = hit.enemy.takeDamage(hit.damage * hazardMult);
      if (died) {
        this.onEnemyDefeated(hit.enemy);
      }
    }
  }

  private triggerSpiritPoolConduction(
    wx: number,
    wy: number,
    triggerElement: "water" | "metal",
    baseDamage: number,
  ): void {
    const res = this.currentRoom.terrainSystem.conductSpiritPoolAtWorld(
      wx,
      wy,
      triggerElement,
      baseDamage,
    );
    if (!res.triggered || res.clusterId === null) {
      return;
    }

    this.emitAudioEvent({ type: "element_reaction", reactionId: "react_hanfeng" });
    this.gameFeel.spawnShockwave(wx, wy, 48, "#38BDF8", 220);

    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive) continue;
      if (!this.currentRoom.terrainSystem.isEnemyInCluster(enemy, res.clusterId)) continue;
      this.elementEngine.applySlow(enemy.elementState, res.slowMultiplier, res.slowDurationMs);
      const died = enemy.takeDamage(res.damage);
      this.activeItemSystem.addDamageCharge(res.damage);
      if (died) {
        this.onEnemyDefeated(enemy);
      } else {
        const st = this.elementEngine.processElementStatus({
          targetState: enemy.elementState,
          incoming: { element: triggerElement, durationMs: 2600, stacks: 1 },
          triggerDamage: res.damage,
          attackerBonuses: this.getEffectiveElementalBonuses(),
          reactionModifiers: this.reactionModifiers,
        });
        if (st.action === "reacted" && st.reaction) {
          const rk = this.executeReactionEffect(enemy, st.reaction);
          if (rk) this.onEnemyDefeated(enemy);
        }
      }
    }
  }

  private stepFireCrow(dtSec: number): void {
    if (!this.fireCrow) return;
    this.fireCrow.orbitAngleRad += dtSec * 2.6;

    // If a disguised mimic is in the room, hover near it to warn player; otherwise follow player
    let targetX = this.player.x + Math.cos(this.fireCrow.orbitAngleRad) * 20;
    let targetY = this.player.y + Math.sin(this.fireCrow.orbitAngleRad) * 14 - 12;

    const disguisedMimic = this.enemySystem.allEnemies.find(
      (e) => e.alive && e.isMimicDisguised,
    );
    if (disguisedMimic) {
      if (!disguisedMimic.warnedByFamiliar) {
        disguisedMimic.warnedByFamiliar = true;
        this.fireCrow.warnedMimicId = disguisedMimic.id;
        this.setBanner("灵宠火鸦示警：前方宝箱暗藏妖气！", 2400);
      }
      targetX = disguisedMimic.x + Math.cos(this.fireCrow.orbitAngleRad * 1.4) * 16;
      targetY = disguisedMimic.y - 18;
    } else {
      this.fireCrow.warnedMimicId = null;
    }

    const lerp = Math.min(1, dtSec * 8);
    this.fireCrow.x += (targetX - this.fireCrow.x) * lerp;
    this.fireCrow.y += (targetY - this.fireCrow.y) * lerp;
  }

  public updateFireCrowMimicScan(): boolean {
    if (!this.fireCrow) return false;
    let warned = false;
    for (const enemy of this.enemySystem.allEnemies) {
      if (enemy.alive && enemy.isMimicDisguised) {
        enemy.warnedByFamiliar = true;
        this.fireCrow.warnedMimicId = enemy.id;
        warned = true;
      }
    }
    if (warned) {
      this.setBanner("灵宠火鸦示警：前方宝箱暗藏妖气！", 2400);
    }
    return warned;
  }

  private tryFireCrowRoomClearDig(room: RoomRuntimeState): boolean {
    if (!this.fireCrow) return false;
    if (this.rng.next() >= 0.45) {
      return false;
    }
    const supplyPool = [
      "item_spirit_heart_half",
      "item_qi_armor",
      "item_jade_key",
      "item_blank_talisman",
      "item_ammo_pouch",
    ] as const;
    const pickedId = supplyPool[this.rng.int(0, supplyPool.length - 1)]!;
    const dropX = Math.max(36, Math.min(room.world.widthPx - 36, this.fireCrow.x));
    const dropY = Math.max(36, Math.min(room.world.heightPx - 36, this.fireCrow.y + 8));
    this.spawnPickup(room, pickedId, dropX, dropY, 1);
    this.gameFeel.spawnShockwave(dropX, dropY, 32, WUXING_PALETTE.fire.outline, 200);
    return true;
  }

  public updatePetMimicScan(): boolean {
    const pet = this.petSystem?.activePet;
    const stageCfg = this.petSystem?.currentStageConfig;
    if (!pet || !stageCfg || pet.abilityType !== "homing_ember_scout") {
      return false;
    }
    const syn = this.petSystem.getSynergyMultipliers();
    const detectRadius = (stageCfg.detectMimicRadiusPx ?? 240) * syn.effectMultiplier;
    let warned = false;
    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive || !enemy.isMimicDisguised) continue;
      const dist = Math.hypot(enemy.x - this.player.x, enemy.y - this.player.y);
      if (dist <= detectRadius && !enemy.warnedByFamiliar) {
        enemy.warnedByFamiliar = true;
        warned = true;
      }
    }
    if (warned) {
      this.setBanner(`灵宠「${pet.name}」示警：前方宝箱暗藏妖气！`, 2400);
    }
    return warned;
  }

  private stepActivePet(dtSec: number, dtMs: number): void {
    if (!this.petSystem?.activePet) {
      return;
    }
    this.syncPetSynergy();

    const room = this.currentRoom;
    const inCombat =
      this.runMode !== "training" && !room.cleared && this.enemySystem.aliveCount > 0;
    const activeEnemyProjectiles = this.projectilePool
      .getActiveList()
      .filter((p) => p.faction === "enemy");

    const events = this.petSystem.step({
      dtSec,
      dtMs,
      playerX: this.player.x,
      playerY: this.player.y,
      inCombat,
      hasFireCrowFamiliar: Boolean(this.fireCrow),
      enemies: this.enemySystem.allEnemies,
      enemyProjectiles: activeEnemyProjectiles,
      pickups: room.pickups,
      roomWidthPx: room.world.widthPx,
      roomHeightPx: room.world.heightPx,
    });

    // Compose pet vine/frost slow debuffs with any active Xumi slow fields
    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive) continue;
      const petSlow = this.petSystem.getEnemySlowMultiplier(enemy.id);
      if (petSlow < 1) {
        enemy.externalSlowMultiplier = Math.min(enemy.externalSlowMultiplier, petSlow);
      }
    }

    // 1. Mimic alerts from 离火灵鸦 (coexisting cleanly with Fire Talisman's built-in fireCrow)
    for (const mimic of events.detectedMimics) {
      if (!mimic.warnedByFamiliar) {
        mimic.warnedByFamiliar = true;
        this.setBanner(`灵宠「${this.petSystem.activePet.name}」示警：前方宝箱暗藏妖气！`, 2400);
      }
    }

    // 2. Enemy projectile blocks from 玄水灵龟
    for (const blocked of events.blockedProjectiles) {
      const bx = blocked.x;
      const by = blocked.y;
      if (this.projectilePool.release(blocked)) {
        this.gameFeel.spawnShockwave(bx, by, 26, "#38BDF8", 180);
        this.gameFeel.spawnFloatingText({
          x: bx,
          y: by - 8,
          text: "格挡!",
          kind: "armor_heal",
          color: "#38BDF8",
          rng: () => this.rng.next(),
        });
      }
    }

    // 3. Companion pet fired projectiles (庚金剑灵 sword qi / 离火灵鸦 homing embers)
    for (const req of events.projectileRequests) {
      const cfg = req.isCrit
        ? { ...req.config, damage: Math.max(1, Math.floor(req.damage * 0.8)) }
        : req.config;
      for (const angleRad of req.anglesRad) {
        this.projectilePool.acquire({
          config: cfg,
          ownerId: "pet",
          x: req.x,
          y: req.y,
          angleRad,
          damageOverride: req.damage,
          forgeShieldBreakBonus: req.shieldBreakBonus,
        });
      }
    }

    // 4. Companion pet area effects (青木藤精 vine snare / 玄水灵龟 frost pulse / 厚土石傀 earth quake)
    const effectiveElementBonuses = this.getEffectiveElementalBonuses();
    for (const hit of events.areaHits) {
      const enemy = hit.enemy;
      if (!enemy.alive) continue;
      if (hit.damage > 0 || (hit.knockbackVx ?? 0) !== 0 || (hit.knockbackVy ?? 0) !== 0) {
        const killed = enemy.takeDamage(
          hit.damage,
          hit.knockbackVx ?? 0,
          hit.knockbackVy ?? 0,
        );
        if (hit.damage > 0) {
          this.activeItemSystem.addDamageCharge(hit.damage);
          this.recordTrainingDamage(enemy, hit.damage);
          this.gameFeel.spawnDamageNumber({
            x: enemy.x,
            y: enemy.y - enemy.halfH - 4,
            damage: hit.damage,
            isCrit: false,
            isCounter: false,
            attackElement: hit.element,
            rng: () => this.rng.next(),
          });
        }
        if (enemy.alive) {
          const markRes = this.elementEngine.processElementStatus({
            targetState: enemy.elementState,
            incoming: { element: hit.element, durationMs: 3600, stacks: 1 },
            triggerDamage: Math.max(1, hit.damage),
            attackerBonuses: effectiveElementBonuses,
            reactionModifiers: this.reactionModifiers,
          });
          if (markRes.action === "reacted" && markRes.reaction) {
            const rk = this.executeReactionEffect(enemy, markRes.reaction);
            if (rk) {
              this.onEnemyDefeated(enemy);
              continue;
            }
          }
        }
        if (killed) {
          this.onEnemyDefeated(enemy);
        }
      }
    }

    if (events.pulseColor && events.pulseRadiusPx > 0) {
      this.gameFeel.spawnShockwave(
        events.pulseOriginX,
        events.pulseOriginY,
        events.pulseRadiusPx,
        events.pulseColor,
        240,
      );
    }
  }

  private tryPetRoomClearReward(room: RoomRuntimeState): string | null {
    if (!this.petSystem?.activePet) {
      return null;
    }
    const ev = this.petSystem.onRoomCleared(() => this.rng.next());
    if (!ev) {
      return null;
    }
    const dropX = Math.max(36, Math.min(room.world.widthPx - 36, ev.x));
    const dropY = Math.max(36, Math.min(room.world.heightPx - 36, ev.y + 8));

    if (ev.kind === "wood_heal_or_herb") {
      if (!this.characterConfig.stats.armorOnly && this.player.halfHearts < this.player.maxHalfHearts) {
        this.player.halfHearts = Math.min(this.player.maxHalfHearts, this.player.halfHearts + 1);
        this.gameFeel.spawnHealNumber(
          this.player.x,
          this.player.y - 14,
          1,
          false,
          () => this.rng.next(),
        );
        this.gameFeel.spawnShockwave(this.player.x, this.player.y, 38, "#34D399", 240);
        return `灵宠「${ev.petName}」回春疗伤 +0.5 心！`;
      }
      const herbId = this.characterConfig.stats.armorOnly
        ? "item_qi_armor"
        : "item_spirit_heart_half";
      this.spawnPickup(room, herbId, dropX, dropY, 1);
      this.gameFeel.spawnShockwave(dropX, dropY, 34, "#34D399", 220);
      return `灵宠「${ev.petName}」寻得灵药补给！`;
    }

    // fire_supply_dig (离火灵鸦)
    if (this.rng.next() < 0.5) {
      const stones = this.rng.int(5, 9);
      this.spawnPickup(room, "item_spirit_stone", dropX, dropY, stones);
      this.gameFeel.spawnShockwave(dropX, dropY, 34, WUXING_PALETTE.fire.outline, 220);
      return `灵宠「${ev.petName}」掘出灵石 ×${stones}！`;
    }
    const supplyPool = [
      "item_spirit_heart_half",
      "item_qi_armor",
      "item_jade_key",
      "item_blank_talisman",
      "item_ammo_pouch",
    ] as const;
    const pickedId = supplyPool[this.rng.int(0, supplyPool.length - 1)]!;
    this.spawnPickup(room, pickedId, dropX, dropY, 1);
    this.gameFeel.spawnShockwave(dropX, dropY, 34, WUXING_PALETTE.fire.outline, 220);
    return `灵宠「${ev.petName}」寻得秘境灵宝！`;
  }

  private recalculateSynergies(showBanner: boolean): void {
    const result = this.synergyEngine.recalculate({
      weapons: this.weaponSystem.allSlots.map((s) => s.config),
      passiveItems: this.ownedPassiveItems,
      activeItems: this.activeItemSystem.allEquippedItems,
    });

    // Apply synergy + cultivation cooldown reductions to active items & dodge roll
    this.activeItemSystem.setCooldownReductionRatio(result.effects.activeCooldownReductionRatio);
    this.syncCultivationDerivedSystems();
    this.recomputeCurseLevel();

    for (const syn of result.newlyActivated) {
      if (!this.activatedSynergyIdsThisRun.has(syn.id)) {
        this.activatedSynergyIdsThisRun.add(syn.id);
        this.recordCodexAndNotify("synergy", syn.id);
        this.incrementAchievementAndNotify("synergies_activated_total", 1);
      }
    }

    if (showBanner && result.newlyActivated.length > 0) {
      const names = result.newlyActivated.map((s) => s.name).join(" / ");
      this.emitAudioEvent({ type: "chest_open" });
      this.setBanner(`法宝羁绊激活 · ${names}`, 2800);
    }
    if (this.rooms && this.currentRoomId && this.rooms.has(this.currentRoomId)) {
      this.tryActivateChaosRift(this.currentRoom, showBanner);
    }
  }

  private recomputeCurseLevel(): void {
    let itemCurse = 0;
    for (const it of this.ownedPassiveItems) {
      itemCurse += it.curseDelta ?? 0;
    }
    const synCurse = this.synergyEngine?.effects.curseDelta ?? 0;
    const anomalyCurse = this.anomalyModifiers?.curseDelta ?? 0;
    this.curseLevel = Math.max(0, Math.round(this.baseCurseLevel + itemCurse + synCurse + anomalyCurse));
  }

  private renderExitFormation(renderer: IRenderer): void {
    const exit = this.currentRoom.exitFormation;
    if (!exit) return;

    renderer.drawSprite({
      spriteId: "spr_prop_realm_fixtures",
      animation: "exit_formation",
      frameIndex: 0,
      x: exit.x,
      y: exit.y,
      alpha: exit.active ? 1 : 0.35,
      fallbackOverride: {
        shape: "circle",
        fillColor: exit.active
          ? this.isSecretFloor
            ? "#9333EA"
            : "#38BDF8"
          : "#334155",
        outlineColor: exit.active ? "#F5D042" : "#64748B",
        widthPx: 24,
        heightPx: 24,
      },
    });
    if (exit.active) {
      const pulse = 13 + Math.sin(this.tickCounter * 0.14) * 3;
      renderer.drawRing({
        x: exit.x,
        y: exit.y,
        radius: pulse,
        strokeColor: "#F5D042",
        lineWidth: 2,
        alpha: 0.85,
      });
      if (this.isSecretFloor) {
        renderer.drawRing({
          x: exit.x,
          y: exit.y,
          radius: pulse + 4.5,
          strokeColor: "#C084FC",
          lineWidth: 1.5,
          alpha: 0.8,
        });
      }
    }
  }

  private renderChaosRift(renderer: IRenderer): void {
    const rift = this.currentRoom.chaosRift;
    if (!rift || !rift.active) return;

    const frame = Math.floor(this.tickCounter / 8) % 4;
    const near = Math.hypot(this.player.x - rift.x, this.player.y - rift.y) <= 34;
    const outerPulse = 15 + Math.sin(this.tickCounter * 0.16) * 3.2;
    const innerPulse = 10 + Math.cos(this.tickCounter * 0.22) * 2.2;

    renderer.drawRing({
      x: rift.x,
      y: rift.y,
      radius: outerPulse,
      strokeColor: "#C084FC",
      lineWidth: 2,
      alpha: 0.88,
    });
    renderer.drawRing({
      x: rift.x,
      y: rift.y,
      radius: innerPulse,
      strokeColor: "#F5D042",
      lineWidth: 1.5,
      alpha: 0.82,
    });
    renderer.drawSprite({
      spriteId: "spr_prop_chaos_rift",
      animation: "idle",
      frameIndex: frame,
      x: rift.x,
      y: rift.y,
      outlineOverride: near ? "#F5D042" : "#C084FC",
      fallbackOverride: {
        shape: "diamond",
        fillColor: "#6B21A8",
        outlineColor: near ? "#F5D042" : "#C084FC",
        widthPx: 26,
        heightPx: 26,
      },
    });
    if (near) {
      renderer.drawRing({
        x: rift.x,
        y: rift.y,
        radius: 20 + Math.sin(this.tickCounter * 0.25) * 2,
        strokeColor: "#F5D042",
        lineWidth: 2,
        alpha: 0.95,
      });
    }
  }

  private renderRoomProps(renderer: IRenderer): void {
    const room = this.currentRoom;

    // Pillars
    for (const pillar of room.pillars) {
      renderer.drawSprite({
        spriteId: "spr_prop_realm_fixtures",
        animation: "pillar",
        frameIndex: 0,
        x: pillar.x + pillar.widthPx / 2,
        y: pillar.y + pillar.heightPx / 2,
        fallbackOverride: {
          shape: "rect",
          fillColor: this.currentFloorTheme.tilePalette.wallTop,
          outlineColor: this.currentFloorTheme.tilePalette.wallBorder,
          widthPx: pillar.widthPx,
          heightPx: pillar.heightPx,
        },
      });
    }

    // Flippable stone tables & talisman screens (real PNG sprites!)
    const nearestTable = room.tableSystem.findNearestFlippable({
      x: this.player.x,
      y: this.player.y,
    });
    for (const table of room.tableSystem.allTables) {
      const isScreen = table.propType === "talisman_screen";
      const spriteId = isScreen ? "spr_prop_talisman_screen" : "spr_prop_stone_table";
      const ratio = table.durability / Math.max(1, table.maxDurability);

      let animation = "intact";
      let flipX = false;
      if (table.state === "DESTROYED") {
        animation = "destroyed";
      } else if (table.state === "FLIPPED_COVER") {
        if (isScreen) {
          animation = "flipped";
        } else if (ratio <= 0.45) {
          animation = "damaged";
        } else if (table.flipDirection === "north") {
          animation = "flipped_north";
        } else if (table.flipDirection === "south") {
          animation = "flipped_south";
        } else {
          animation = "flipped_side";
          flipX = table.flipDirection === "west";
        }
      }

      renderer.drawSprite({
        spriteId,
        animation,
        frameIndex: 0,
        x: table.x,
        y: table.y,
        flipX,
        alpha: table.state === "DESTROYED" ? 0.65 : 1,
        flashWhite: table.hitFlashMs > 0,
        outlineOverride: nearestTable?.id === table.id ? PALETTE.ui.accent : undefined,
        fallbackOverride: {
          shape: "rect",
          fillColor:
            table.state === "DESTROYED"
              ? PALETTE.actor.tableOutline
              : table.state === "FLIPPED_COVER"
                ? PALETTE.actor.tableFlipped
                : PALETTE.actor.table,
          outlineColor:
            nearestTable?.id === table.id ? PALETTE.ui.accent : PALETTE.actor.tableOutline,
          widthPx: table.widthPx,
          heightPx: table.heightPx,
        },
      });

      if (table.state === "FLIPPED_COVER") {
        const rect = getTableRect(table);
        const barW = Math.max(16, rect.width - 4);
        const barX = table.x - barW / 2;
        const barY = rect.y - 5;
        renderer.drawRect({ x: barX, y: barY, width: barW, height: 3, fillColor: "#0F172A" });
        renderer.drawRect({
          x: barX,
          y: barY,
          width: Math.max(1, Math.round(barW * ratio)),
          height: 3,
          fillColor: ratio > 0.4 ? PALETTE.ui.accent : "#EF4444",
        });
      }
    }

    // Alchemy furnaces
    const furnaceFrame = Math.floor(this.tickCounter / 10) % 2;
    for (const f of room.furnaces) {
      renderer.drawSprite({
        spriteId: "spr_prop_alchemy_furnace",
        animation: f.destroyed ? "destroyed" : "idle",
        frameIndex: f.destroyed ? 0 : furnaceFrame,
        x: f.x,
        y: f.y,
        flashWhite: f.hitFlashMs > 0,
        alpha: f.destroyed ? 0.65 : 1,
        fallbackOverride: {
          shape: "circle",
          fillColor: f.destroyed ? "#334155" : "#B45309",
          outlineColor: WUXING_PALETTE.fire.outline,
          widthPx: 22,
          heightPx: 22,
        },
      });
    }

    // Spirit chests
    for (const chest of room.chests) {
      const anim =
        chest.propType === "chest_artifact"
          ? chest.opened
            ? "artifact_open"
            : "artifact_closed"
          : chest.opened
            ? "treasure_open"
            : "treasure_closed";
      const near =
        !chest.opened && Math.hypot(this.player.x - chest.x, this.player.y - chest.y) <= 34;

      renderer.drawSprite({
        spriteId: "spr_prop_spirit_chest",
        animation: anim,
        frameIndex: 0,
        x: chest.x,
        y: chest.y,
        outlineOverride: near ? PALETTE.ui.accent : undefined,
        fallbackOverride: {
          shape: "rect",
          fillColor: chest.propType === "chest_artifact" ? "#D97706" : "#059669",
          outlineColor: near ? PALETTE.ui.accent : "#0F172A",
          widthPx: 22,
          heightPx: 20,
        },
      });
    }

    // Shop pedestals & items
    for (const offer of room.shopOffers) {
      renderer.drawSprite({
        spriteId: "spr_prop_realm_fixtures",
        animation: "shop_pedestal",
        frameIndex: 0,
        x: offer.x,
        y: offer.y,
        fallbackOverride: {
          shape: "rect",
          fillColor: "#475569",
          outlineColor: "#0F172A",
          widthPx: 24,
          heightPx: 24,
        },
      });
      if (!offer.sold) {
        const bob = Math.sin(this.tickCounter * 0.1 + offer.x) * 1.5;
        renderer.drawSprite({
          spriteId: offer.spriteId,
          animation: "idle",
          frameIndex: Math.floor(this.tickCounter / 10) % 2,
          x: offer.x,
          y: offer.y - 8 + bob,
          fallbackOverride: {
            shape: "diamond",
            fillColor: PALETTE.ui.accent,
            outlineColor: "#0F172A",
            widthPx: 14,
            heightPx: 14,
          },
        });
      }
    }

    // Dao Altars
    for (const altar of room.altars) {
      renderer.drawSprite({
        spriteId: "spr_prop_realm_fixtures",
        animation: "dao_altar",
        frameIndex: 0,
        x: altar.x,
        y: altar.y,
        alpha: altar.used ? 0.55 : 1,
        fallbackOverride: {
          shape: "diamond",
          fillColor: altar.used ? "#475569" : "#34D399",
          outlineColor: "#F5D042",
          widthPx: 24,
          heightPx: 24,
        },
      });
    }

    // Nine-Heavens Spirit Forges (九霄炼器炉)
    const forgeFrame = Math.floor(this.tickCounter / 10) % 2;
    for (const forge of room.forges) {
      const near = Math.hypot(this.player.x - forge.x, this.player.y - forge.y) <= 36;
      renderer.drawCircle({
        x: forge.x,
        y: forge.y,
        radius: 14 + Math.sin(this.tickCounter * 0.14) * 2,
        fillColor: "#F97316",
        alpha: near ? 0.3 : 0.16,
      });
      renderer.drawSprite({
        spriteId: "spr_prop_spirit_forge",
        animation: "idle",
        frameIndex: forgeFrame,
        x: forge.x,
        y: forge.y,
        outlineOverride: near ? PALETTE.ui.accent : undefined,
        fallbackOverride: {
          shape: "circle",
          fillColor: "#D97706",
          outlineColor: near ? "#F5D042" : "#FB7128",
          widthPx: 24,
          heightPx: 24,
        },
      });
      if (near) {
        renderer.drawRing({
          x: forge.x,
          y: forge.y,
          radius: 16 + Math.sin(this.tickCounter * 0.2) * 2,
          strokeColor: "#F5D042",
          lineWidth: 1.5,
          alpha: 0.9,
        });
      }
    }

    // Encounter Shrines (奇遇神龛)
    const shrineFrame = Math.floor(this.tickCounter / 12) % 2;
    for (const shrine of room.encounters) {
      const near = !shrine.used && Math.hypot(this.player.x - shrine.x, this.player.y - shrine.y) <= 36;
      if (!shrine.used) {
        renderer.drawCircle({
          x: shrine.x,
          y: shrine.y,
          radius: 14 + Math.sin(this.tickCounter * 0.12) * 2,
          fillColor: "#A855F7",
          alpha: near ? 0.3 : 0.16,
        });
      }
      renderer.drawSprite({
        spriteId: "spr_prop_encounter_shrine",
        animation: shrine.used ? "used" : "idle",
        frameIndex: shrine.used ? 0 : shrineFrame,
        x: shrine.x,
        y: shrine.y,
        alpha: shrine.used ? 0.5 : 1,
        outlineOverride: near ? PALETTE.ui.accent : undefined,
        fallbackOverride: {
          shape: "diamond",
          fillColor: shrine.used ? "#475569" : "#7C3AED",
          outlineColor: near ? "#F5D042" : "#C084FC",
          widthPx: 24,
          heightPx: 24,
        },
      });
      if (near) {
        renderer.drawRing({
          x: shrine.x,
          y: shrine.y,
          radius: 16 + Math.sin(this.tickCounter * 0.2) * 2,
          strokeColor: "#F5D042",
          lineWidth: 1.5,
          alpha: 0.9,
        });
      }
    }
  }

  private renderPickups(renderer: IRenderer): void {
    const frame = Math.floor(this.tickCounter / 10) % 2;
    for (const p of this.currentRoom.pickups) {
      const bob = Math.sin(this.tickCounter * 0.12 + p.x * 0.1) * 2;
      renderer.drawCircle({
        x: p.x,
        y: p.y + 6,
        radius: 5,
        fillColor: "#000000",
        alpha: 0.3,
      });
      renderer.drawSprite({
        spriteId: p.spriteId,
        animation: "idle",
        frameIndex: frame,
        x: p.x,
        y: p.y + bob,
        fallbackOverride: {
          shape: "diamond",
          fillColor:
            p.itemId !== null && p.itemId.startsWith("item_dao_fruit_") ? "#F5D042" : "#38BDF8",
          outlineColor: "#0F172A",
          widthPx: 14,
          heightPx: 14,
        },
      });
    }
  }

  private renderEnemies(renderer: IRenderer): void {
    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive && enemy.deathAnimRemainingMs <= 0) continue;

      // Ground marker telegraph (Boss summon / Formation Controller hazard_zone / Summoner)
      if (
        enemy.alive &&
        enemy.aiState === "TELEGRAPH" &&
        enemy.activePattern?.telegraphStyle === "ground_marker"
      ) {
        const markerPos =
          enemy.activePattern.patternType === "hazard_zone" && enemy.hazardZoneTargetPos
            ? enemy.hazardZoneTargetPos
            : { x: enemy.x, y: enemy.y };
        renderer.drawRing({
          x: markerPos.x,
          y: markerPos.y,
          radius: 36 + Math.sin(this.tickCounter * 0.3) * 4,
          strokeColor:
            enemy.activePattern.patternType === "hazard_zone"
              ? "#EF4444"
              : WUXING_PALETTE[enemy.element].outline,
          lineWidth: 2,
          alpha: 0.85,
        });
      }

      // Disguised Mimic renders as a chest; Fire Crow adds pulsing crimson alert ring!
      if (enemy.alive && enemy.isMimicDisguised) {
        renderer.drawSprite({
          spriteId: "spr_prop_spirit_chest",
          animation: "treasure_closed",
          frameIndex: 0,
          x: enemy.x,
          y: enemy.y,
          outlineOverride: enemy.warnedByFamiliar ? "#EF4444" : undefined,
          fallbackOverride: {
            shape: "rect",
            fillColor: "#059669",
            outlineColor: enemy.warnedByFamiliar ? "#EF4444" : "#0F172A",
            widthPx: 22,
            heightPx: 20,
          },
        });
        if (enemy.warnedByFamiliar) {
          renderer.drawRing({
            x: enemy.x,
            y: enemy.y,
            radius: 16 + Math.sin(this.tickCounter * 0.28) * 3,
            strokeColor: "#EF4444",
            lineWidth: 2,
            alpha: 0.9,
          });
          renderer.drawRect({ x: enemy.x - 1, y: enemy.y - 22, width: 2, height: 6, fillColor: "#EF4444" });
          renderer.drawRect({ x: enemy.x - 1, y: enemy.y - 14, width: 2, height: 2, fillColor: "#FEF08A" });
        }
        continue;
      }

      // Cursed elite crimson-violet aura ring
      if (enemy.alive && enemy.isCursedElite) {
        renderer.drawRing({
          x: enemy.x,
          y: enemy.y,
          radius: Math.max(enemy.halfW, enemy.halfH) + 7,
          strokeColor: "#A855F7",
          lineWidth: 1.5,
          alpha: 0.8,
        });
      }

      // Sniper / Boss Dash red telegraph laser sight line
      const laser = enemy.getTelegraphLaserLine(480);
      if (laser) {
        const imminent = laser.progress > 0.75;
        renderer.drawLine({
          x1: laser.x1,
          y1: laser.y1,
          x2: laser.x2,
          y2: laser.y2,
          color: imminent ? "#FFF3D6" : PALETTE.enemyProjectile.telegraphLine,
          lineWidth: imminent ? 2 : 1,
          dashed: !imminent,
          alpha: 0.9,
        });
      }

      // Chaos Sovereign 3-phase cosmic aura rings (P1 void violet -> P2 WuXing chaos -> P3 cataclysm gold-magenta)
      const isChaosBoss = isChaosSovereignBoss(enemy);
      if (enemy.alive && isChaosBoss) {
        const phaseIdx = enemy.phaseIndex;
        const baseR = Math.max(enemy.halfW, enemy.halfH) + 8;
        const auraPulse = Math.sin(this.tickCounter * (0.14 + phaseIdx * 0.06)) * 2.8;
        renderer.drawRing({
          x: enemy.x,
          y: enemy.y,
          radius: baseR + auraPulse,
          strokeColor: phaseIdx >= 2 ? "#F5D042" : "#C084FC",
          lineWidth: phaseIdx >= 2 ? 2.5 : 1.8,
          alpha: phaseIdx >= 2 ? 0.92 : 0.72,
        });
        if (phaseIdx >= 1) {
          renderer.drawRing({
            x: enemy.x,
            y: enemy.y,
            radius: baseR + 5 - auraPulse * 0.7,
            strokeColor: phaseIdx >= 2 ? "#E879F9" : "#F5D042",
            lineWidth: 1.5,
            alpha: 0.78,
          });
        }
      }

      // Active WuXing elemental shield ring
      if (enemy.alive && enemy.shieldHp > 0 && enemy.shieldElement) {
        const shieldColor = WUXING_PALETTE[enemy.shieldElement].mark;
        renderer.drawRing({
          x: enemy.x,
          y: enemy.y,
          radius: Math.max(enemy.halfW, enemy.halfH) + 5,
          strokeColor: shieldColor,
          lineWidth: isChaosBoss ? 2.5 : 2,
          alpha: 0.88,
        });
      }

      const animState = enemy.getAnimationState();
      const flipX = Math.cos(enemy.facingAngleRad) < 0;

      renderer.drawSprite({
        spriteId: enemy.config.spriteId,
        animation: animState.animation,
        frameIndex: animState.frameIndex,
        x: enemy.x,
        y: enemy.y,
        flipX,
        alpha: enemy.alive ? 1 : Math.max(0.2, enemy.deathAnimRemainingMs / 240),
        flashWhite: enemy.hitFlashMs > 0,
        facingAngleRad: enemy.facingAngleRad,
        fallbackOverride: isChaosBoss
          ? {
              shape: "diamond",
              fillColor: enemy.phaseIndex >= 2 ? "#581C87" : "#3B0764",
              outlineColor: enemy.phaseIndex >= 2 ? "#F5D042" : "#C084FC",
              widthPx: 48,
              heightPx: 48,
            }
          : undefined,
      });

      if (!enemy.alive) continue;

      // Overhead WuXing mark diamond
      const mark = enemy.elementState.activeMark;
      if (mark) {
        const markColor = WUXING_PALETTE[mark.element].mark;
        renderer.drawCircle({
          x: enemy.x,
          y: enemy.y - enemy.halfH - 12,
          radius: 3.5,
          fillColor: markColor,
          strokeColor: "#0F172A",
          lineWidth: 1,
        });
      }

      // Regular enemy overhead HP/shield bar (Boss uses HUD Boss bar)
      if (!enemy.config.isBoss) {
        this.renderEnemyBars(renderer, enemy);
      }
    }
  }

  private renderEnemyBars(renderer: IRenderer, enemy: EnemyEntity): void {
    const barW = 22;
    const x = enemy.x - barW / 2;
    const y = enemy.y - enemy.halfH - 7;

    if (enemy.hp < enemy.maxHp || enemy.shieldHp > 0) {
      const hpRatio = enemy.hp / Math.max(1, enemy.maxHp);
      renderer.drawRect({ x, y, width: barW, height: 3, fillColor: "#0F172A" });
      renderer.drawRect({
        x,
        y,
        width: Math.max(1, Math.round(barW * hpRatio)),
        height: 3,
        fillColor: enemy.isCursedElite ? "#C084FC" : "#EF4444",
      });
    }

    if (enemy.shieldHp > 0 && enemy.maxShieldHp > 0 && enemy.shieldElement) {
      const shRatio = enemy.shieldHp / enemy.maxShieldHp;
      renderer.drawRect({ x, y: y - 4, width: barW, height: 2, fillColor: "#0F172A" });
      renderer.drawRect({
        x,
        y: y - 4,
        width: Math.max(1, Math.round(barW * shRatio)),
        height: 2,
        fillColor: WUXING_PALETTE[enemy.shieldElement].mark,
      });
    }
  }

  private resolvePlayerAnimation(): {
    animation: string;
    frameIndex: number;
    flipX: boolean;
  } {
    const facingLeft = Math.cos(this.player.facingAngleRad) < 0;
    const facingUp = Math.sin(this.player.facingAngleRad) < -0.5;

    if (this.dodgeRoll.isRolling) {
      const rollFrame = this.dodgeRoll.state === "ROLL_INVULNERABLE"
        ? Math.floor(this.playerAnimTimeMs / 75) % 2
        : 2 + (Math.floor(this.playerAnimTimeMs / 90) % 2);
      return {
        animation: "roll_down",
        frameIndex: rollFrame,
        flipX: this.dodgeRoll.direction.x < 0,
      };
    }

    if (this.player.hitFlashMs > 0) {
      return {
        animation: "hurt",
        frameIndex: Math.floor(this.playerAnimTimeMs / 80) % 2,
        flipX: facingLeft,
      };
    }

    if (this.playerIsMoving) {
      const horiz = Math.abs(this.player.lastMoveDir.x) >= Math.abs(this.player.lastMoveDir.y);
      return {
        animation: horiz ? "run_side" : "run_down",
        frameIndex: Math.floor(this.playerAnimTimeMs / 100) % 4,
        flipX: horiz ? this.player.lastMoveDir.x < 0 : facingLeft,
      };
    }

    if (facingUp) {
      return {
        animation: "idle_up",
        frameIndex: Math.floor(this.playerAnimTimeMs / 170) % 2,
        flipX: false,
      };
    }

    return {
      animation: "idle_down",
      frameIndex: Math.floor(this.playerAnimTimeMs / 170) % 4,
      flipX: facingLeft,
    };
  }

  private renderPlayer(renderer: IRenderer): void {
    const isInvulnRoll = this.dodgeRoll.state === "ROLL_INVULNERABLE";
    const isRecoveryRoll = this.dodgeRoll.state === "ROLL_RECOVERY";
    const hurtBlink =
      this.player.hurtInvulnMs > 0 && Math.floor(this.tickCounter / 4) % 2 === 0;

    // Ground shadow
    renderer.drawCircle({
      x: this.player.x,
      y: this.player.y + 9,
      radius: isInvulnRoll ? 5 : 7,
      fillColor: "#000000",
      alpha: 0.35,
    });

    // Active WuXing Generation Link underfoot pulse ring
    const activeGenLink = this.generationEngine.activeLinkConfig;
    if (activeGenLink) {
      const genColor = activeGenLink.color ?? WUXING_PALETTE[activeGenLink.toElement].outline;
      renderer.drawRing({
        x: this.player.x,
        y: this.player.y + 4,
        radius: 17 + Math.sin(this.tickCounter * 0.3) * 2.5,
        strokeColor: genColor,
        lineWidth: 2,
        alpha: 0.85,
      });
    }

    // Sword Ward active aura ring
    if (this.activeItemSystem.isBuffActive) {
      renderer.drawRing({
        x: this.player.x,
        y: this.player.y,
        radius: 15 + Math.sin(this.tickCounter * 0.25) * 2,
        strokeColor: WUXING_PALETTE.metal.outline,
        lineWidth: 2,
        alpha: 0.75,
      });
    }

    const alpha = isInvulnRoll ? 0.65 : hurtBlink ? 0.5 : 1;
    const anim = this.resolvePlayerAnimation();

    renderer.drawSprite({
      spriteId: this.characterConfig.spriteId,
      animation: anim.animation,
      frameIndex: anim.frameIndex,
      x: this.player.x,
      y: isInvulnRoll ? this.player.y - 3 : this.player.y,
      flipX: anim.flipX,
      alpha,
      flashWhite: this.player.hitFlashMs > 0,
      facingAngleRad: this.player.facingAngleRad,
      outlineOverride: isInvulnRoll
        ? PALETTE.actor.playerRollOutline
        : isRecoveryRoll
          ? "#64748B"
          : undefined,
    });

    const activeSlot = this.weaponSystem.activeSlot;
    const wt = computeWeaponTransform(
      { x: this.player.x, y: this.player.y },
      this.characterConfig.weaponMountOffset,
      activeSlot.config,
      this.aimWorldPos,
      activeSlot.recoilKickPx,
    );

    const wpnAnim = this.weaponSystem.isReloading
      ? "reload"
      : activeSlot.castAnimRemainingMs > 0
        ? "cast"
        : "idle";
    const wpnFrame =
      wpnAnim === "reload"
        ? Math.floor(this.weaponSystem.reloadProgress * 4) % 4
        : wpnAnim === "cast"
          ? Math.floor((140 - activeSlot.castAnimRemainingMs) / 70) % 2
          : Math.floor(this.tickCounter / 10) % 2;

    renderer.drawWeapon({
      mountX: wt.mountX,
      mountY: isInvulnRoll ? wt.mountY - 3 : wt.mountY,
      rotationRad: wt.aimAngleRad,
      flipY: wt.flipY,
      recoilKickPx: activeSlot.recoilKickPx,
      weapon: activeSlot.config,
      animation: wpnAnim,
      frameIndex: wpnFrame,
      alpha: this.dodgeRoll.isRolling ? 0.45 : 1,
      flashWhite: this.player.hitFlashMs > 0,
    });

    if (this.weaponSystem.isReloading) {
      const barW = TILE_SIZE;
      const bx = this.player.x - barW / 2;
      const by = this.player.y - 18;
      renderer.drawRect({ x: bx, y: by, width: barW, height: 3, fillColor: "#0F172A" });
      renderer.drawRect({
        x: bx,
        y: by,
        width: Math.round(barW * this.weaponSystem.reloadProgress),
        height: 3,
        fillColor: PALETTE.ui.accent,
      });
    } else if (activeSlot.isOverheatWeapon && activeSlot.heat > 0) {
      const barW = TILE_SIZE;
      const bx = this.player.x - barW / 2;
      const by = this.player.y - 18;
      renderer.drawRect({ x: bx, y: by, width: barW, height: 3, fillColor: "#0F172A" });
      renderer.drawRect({
        x: bx,
        y: by,
        width: Math.max(1, Math.round(barW * (activeSlot.heat / 100))),
        height: 3,
        fillColor: activeSlot.overheated ? "#EF4444" : "#F59E0B",
      });
    } else if (activeSlot.config.fireMode === "charge" && activeSlot.chargeMs > 0) {
      const progress = this.weaponSystem.getChargeProgress01();
      const barW = TILE_SIZE;
      const bx = this.player.x - barW / 2;
      const by = this.player.y - 18;
      renderer.drawRect({ x: bx, y: by, width: barW, height: 3, fillColor: "#0F172A" });
      renderer.drawRect({
        x: bx,
        y: by,
        width: Math.max(1, Math.round(barW * progress)),
        height: 3,
        fillColor: progress >= 1 ? "#FDE047" : WUXING_PALETTE.fire.outline,
      });
    }
  }

  private renderDebugOverlay(renderer: IRenderer): void {
    const snap = this.buildHudSnapshot();
    const { width, height } = renderer.getViewportSize();
    const activeWpn = snap.weapons.find((w) => w.isActive) ?? snap.weapons[0]!;

    renderer.beginScreenSpace();

    renderer.drawScreenRect({
      x: 6,
      y: 6,
      width: 280,
      height: 52,
      fillColor: PALETTE.ui.panelBg,
      strokeColor: PALETTE.ui.panelBorder,
      alpha: 0.84,
    });
    renderer.drawScreenText({
      x: 12,
      y: 10,
      text: `[F2 DEBUG] Seed:${this.seed} Room:${this.currentRoom.node.roomType}(${this.currentRoom.node.gridX},${this.currentRoom.node.gridY})`,
      color: PALETTE.ui.accent,
      font: "10px ui-monospace, Menlo, Consolas, monospace",
    });
    renderer.drawScreenText({
      x: 12,
      y: 24,
      text: `HP:${snap.hp}/${snap.maxHp} Arm:${snap.armor} Blk:${snap.blanks} Key:${snap.keys} Coin:${snap.coins} Wpn:${activeWpn.name}`,
      color: PALETTE.ui.white,
      font: "10px ui-monospace, Menlo, Consolas, monospace",
    });
    renderer.drawScreenText({
      x: 12,
      y: 38,
      text: `Enemies:${this.enemySystem.aliveCount} Bullets:${this.projectilePool.activeCount} Cleared:${snap.runStats.roomsCleared}/${snap.runStats.totalRooms} Phase:${snap.gamePhase}`,
      color: PALETTE.ui.muted,
      font: "10px ui-monospace, Menlo, Consolas, monospace",
    });

    renderer.drawScreenRect({
      x: 6,
      y: height - 20,
      width: width - 12,
      height: 15,
      fillColor: PALETTE.ui.panelBg,
      alpha: 0.8,
    });
    renderer.drawScreenText({
      x: 10,
      y: height - 17,
      text: "WASD:移动 左键:施法 1-3/滚轮:切宝 R:调息 Space/右键:翻滚 Q:破阵符 E:交互 F:护身剑罡 Esc:暂停 F2:调试",
      color: PALETTE.ui.muted,
      font: "9px ui-monospace, Menlo, Consolas, monospace",
    });
  }
}

export function isElementCounter(
  engine: ElementReactionEngine,
  atk: ElementType,
  def: ElementType,
): boolean {
  return engine.resolveCounterRelation(atk, def) === "counter";
}

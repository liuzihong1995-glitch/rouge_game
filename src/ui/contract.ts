/**
 * FROZEN UI ↔ ENGINE INTERFACE CONTRACT (v1.6.0 · 1.3.0 WuXing Spirit Pets & God Weapon Fusion Baseline)
 *
 * Ownership & Freeze Policy:
 * - This file is owned and frozen by Lead (小猪).
 * - Neither Engine-Dev (小陈) nor Content-Art-Dev (小刘) may modify this file
 *   without explicit Lead approval and synchronized version review.
 * - Pure TypeScript type definitions only; zero runtime code or side effects.
 * - Backward-compatible with v1.1 (P1/P2), v1.2 (P3 / 1.0.0), v1.3 (1.1.0 Sprint 1),
 *   v1.4 (1.1.0 Sprint 2), v1.5 (1.2.0 Sprint 1), and v1.5.1 (1.2.0 Sprint 2): all 1.3.0
 *   WuXing Spirit Pet evolution and Spirit Forge God Weapon Fusion additions are additive
 *   enum members or optional fields/callbacks.
 * - See `docs/ui-contract.md`, `docs/v1.2-s2-contract.md`, and `docs/v1.3-contract.md`
 *   for full semantics.
 */

export type WuXingElement = "metal" | "wood" | "water" | "fire" | "earth" | "none";

export type ArtifactForm =
  | "flying_sword"
  | "talisman"
  | "staff"
  | "fan"
  | "formation_disc"
  | "spirit_bow"
  | "bell";

export type RoomType =
  | "start"
  | "combat"
  | "treasure"
  | "shop"
  | "special"
  | "secret"
  | "boss";

export type DoorDirection = "north" | "south" | "east" | "west";

export interface WeaponSlotSnapshot {
  readonly id: string;
  readonly name: string;
  readonly element: WuXingElement;
  readonly artifactForm: ArtifactForm;
  readonly spriteId: string;
  readonly magAmmo: number;
  readonly magSize: number;
  readonly reserveAmmo: number;
  readonly infiniteAmmo: boolean;
  readonly isReloading: boolean;
  readonly reloadProgress01: number;
  readonly isActive: boolean;
  // v1.1.0 Sprint 2 backward-compatible optional extensions (Spirit Forge infusion & affixes)
  readonly infusedElement?: WuXingElement | null;
  readonly affixCount?: number;
}

export interface ActiveItemSnapshot {
  readonly id: string;
  readonly name: string;
  readonly spriteId: string;
  readonly cooldownProgress01: number;
  readonly ready: boolean;
}

export interface ReactionBadgeSnapshot {
  readonly id: string;
  readonly name: string;
  readonly remainingMs: number;
  readonly durationMs: number;
}

export interface BossHudSnapshot {
  readonly id: string;
  readonly name: string;
  readonly element: WuXingElement;
  readonly hp: number;
  readonly maxHp: number;
  readonly shieldHp: number;
  readonly shieldMaxHp: number;
  readonly shieldElement: WuXingElement | null;
  readonly phaseIndex: number;
  readonly totalPhases: number;
}

export interface MinimapRoomSnapshot {
  readonly id: string;
  readonly gridX: number;
  readonly gridY: number;
  readonly roomType: RoomType;
  readonly visited: boolean;
  readonly cleared: boolean;
  readonly isCurrent: boolean;
  readonly doors: ReadonlyArray<DoorDirection>;
}

export interface RunStatsSnapshot {
  readonly floor: number;
  readonly roomsCleared: number;
  readonly totalRooms: number;
  readonly enemiesDefeated: number;
  readonly elapsedSec: number;
  readonly flawlessBoss: boolean;
  // v1.2.0 Sprint 2 backward-compatible optional extensions (Secret Floor 4 & True Ending)
  readonly trueEnding?: boolean;
  readonly secretFloorEntered?: boolean;
}

export type MetaUnlockCategory = "weapon" | "item" | "character" | "blessing";

export interface HubCharacterOption {
  readonly id: string;
  readonly name: string;
  readonly sectTitle: string;
  readonly spiritRoot: WuXingElement;
  readonly spriteId: string;
  readonly starterWeaponName: string;
  readonly activeItemName: string;
  readonly passiveSummary: string;
  readonly maxHp: number;
  readonly startingArmor: number;
  readonly unlocked: boolean;
}

export interface MetaUnlockOption {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly cost: number;
  readonly category: MetaUnlockCategory;
  readonly spriteId: string;
  readonly unlocked: boolean;
  readonly canAfford: boolean;
}

export interface HubStateSnapshot {
  readonly characters: ReadonlyArray<HubCharacterOption>;
  readonly selectedCharacterId: string;
  readonly daoEssence: number;
  readonly metaUnlocks: ReadonlyArray<MetaUnlockOption>;
  readonly totalRuns: number;
  readonly bestFloor: number;
  // v1.1.0 Sprint 2 backward-compatible optional extensions (Run Mode / Endless / Daily Trial)
  readonly selectedRunMode?: RunMode;
  readonly dailyDateKey?: string;
  readonly dailySeed?: number;
  readonly dailyAnomalies?: ReadonlyArray<TowerAnomalySnapshot>;
  readonly endlessBestFloor?: number;
  readonly dailyRecords?: ReadonlyArray<DailyRecordSnapshot>;
  // v1.2.0 Sprint 1 backward-compatible optional extensions (Sect NPC Blessings / Codex / Achievements)
  readonly hubNpcs?: ReadonlyArray<HubNpcBlessingSnapshot>;
  readonly codexEntries?: ReadonlyArray<CodexEntrySnapshot>;
  readonly achievements?: ReadonlyArray<AchievementSnapshot>;
  readonly unclaimedAchievementCount?: number;
  // v1.2.0 Sprint 2 backward-compatible optional extension (True Ending Clear Counter)
  readonly trueEndingClearedCount?: number;
  // v1.3.0 backward-compatible optional extensions (WuXing Spirit Pets)
  readonly pets?: ReadonlyArray<HubPetOption>;
  readonly selectedPetId?: string | null;
}

export interface SynergyBadgeSnapshot {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly elements: ReadonlyArray<WuXingElement>;
}

export type TouchActionKind =
  | "dodge"
  | "blank"
  | "interact"
  | "active_item"
  | "reload"
  | "cycle_weapon";

export interface TouchVector {
  readonly x: number;
  readonly y: number;
}

export type InteractableKind =
  | "table"
  | "chest"
  | "shop_item"
  | "shrine"
  | "forge"
  | "encounter"
  | "exit"
  | "chaos_rift"
  | "pickup";

export interface InteractableHintSnapshot {
  readonly kind: InteractableKind;
  readonly label: string;
  readonly costCoins?: number;
}

export type CultivationRealmId =
  | "qi_refining"
  | "foundation"
  | "golden_core"
  | "nascent_soul"
  | "deity_transformation";

export type CultivationArtRarity =
  | "white"
  | "green"
  | "blue"
  | "purple"
  | "gold";

export interface CultivationArtChoiceSnapshot {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly rarity: CultivationArtRarity;
  readonly element: WuXingElement;
  readonly spriteId: string;
  readonly currentStacks: number;
  readonly maxStacks: number;
  readonly tagLabel: string;
}

export interface AcquiredCultivationArtSnapshot {
  readonly id: string;
  readonly name: string;
  readonly element: WuXingElement;
  readonly stacks: number;
  readonly spriteId: string;
}

export interface CultivationProgressSnapshot {
  readonly realmId: CultivationRealmId;
  readonly realmName: string;
  readonly level: number;
  readonly exp: number;
  readonly nextLevelExp: number;
  readonly isMaxRealm: boolean;
  readonly acquiredArts: ReadonlyArray<AcquiredCultivationArtSnapshot>;
}

export interface BreakthroughStateSnapshot {
  readonly targetRealmId: CultivationRealmId;
  readonly targetRealmName: string;
  readonly level: number;
  readonly choices: ReadonlyArray<CultivationArtChoiceSnapshot>;
}

export type RunMode = "standard" | "endless" | "daily" | "training";

export interface GenerationLinkSnapshot {
  readonly id: string;
  readonly name: string;
  readonly fromElement: WuXingElement;
  readonly toElement: WuXingElement;
  readonly remainingMs: number;
  readonly durationMs: number;
  readonly summary: string;
}

export type TowerAnomalySeverity = "mild" | "moderate" | "extreme";

export interface TowerAnomalySnapshot {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly element: WuXingElement;
  readonly severity: TowerAnomalySeverity;
  readonly spriteId: string;
}

export type ForgeOptionKind = "infuse_orb" | "reforge_affix" | "expand_ammo";

export interface ForgeOptionSnapshot {
  readonly id: string;
  readonly kind: ForgeOptionKind;
  readonly name: string;
  readonly description: string;
  readonly element: WuXingElement;
  readonly costCoins: number;
  readonly canAfford: boolean;
  readonly applied: boolean;
  readonly spriteId: string;
}

export interface ForgeFusionOptionSnapshot {
  readonly recipeId: string;
  readonly resultWeaponId: string;
  readonly resultWeaponName: string;
  readonly primaryElement: WuXingElement;
  readonly secondaryElement: WuXingElement;
  readonly ingredientWeaponIds: readonly [string, string];
  readonly ingredientWeaponNames: readonly [string, string];
  readonly costCoins: number;
  readonly canAfford: boolean;
  readonly hasIngredients: boolean;
  readonly description: string;
  readonly spriteId: string;
}

export interface ForgeStateSnapshot {
  readonly weaponId: string;
  readonly weaponName: string;
  readonly weaponElement: WuXingElement;
  readonly infusedElement: WuXingElement | null;
  readonly appliedAffixNames: ReadonlyArray<string>;
  readonly coins: number;
  readonly options: ReadonlyArray<ForgeOptionSnapshot>;
  readonly rerollCostCoins: number;
  // v1.3.0 backward-compatible optional extension (God Weapon Fusion)
  readonly fusionOptions?: ReadonlyArray<ForgeFusionOptionSnapshot>;
}

export interface DailyRecordSnapshot {
  readonly dateKey: string;
  readonly characterId: string;
  readonly floorReached: number;
  readonly enemiesDefeated: number;
  readonly elapsedSec: number;
  readonly cleared: boolean;
}

export interface EncounterChoiceSnapshot {
  readonly id: string;
  readonly label: string;
  readonly costText: string;
  readonly rewardText: string;
  readonly riskTag: string;
  readonly available: boolean;
  readonly disabledReason?: string;
}

export interface EncounterStateSnapshot {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly npcName?: string;
  readonly spriteId: string;
  readonly resolved: boolean;
  readonly outcomeText?: string;
  readonly choices: ReadonlyArray<EncounterChoiceSnapshot>;
}

export interface HubNpcBlessingSnapshot {
  readonly npcId: string;
  readonly npcName: string;
  readonly title: string;
  readonly spriteId: string;
  readonly rescued: boolean;
  readonly blessingId: string;
  readonly blessingName: string;
  readonly blessingDescription: string;
  readonly selected: boolean;
}

export type PetStage = 1 | 2 | 3;

export interface HubPetOption {
  readonly id: string;
  readonly name: string;
  readonly element: WuXingElement;
  readonly spriteId: string;
  readonly costDaoEssence: number;
  readonly unlocked: boolean;
  readonly selected: boolean;
  readonly canAfford: boolean;
  readonly abilitySummary: string;
  readonly stageNames: readonly [string, string, string];
}

export interface ActivePetHudSnapshot {
  readonly id: string;
  readonly name: string;
  readonly element: WuXingElement;
  readonly spriteId: string;
  readonly stage: PetStage;
  readonly stageName: string;
  readonly exp: number;
  readonly nextStageExp: number;
  readonly isMaxStage: boolean;
  readonly abilityCooldown01: number;
  readonly synergyActive: boolean;
}

export type CodexCategory =
  | "weapon"
  | "enemy"
  | "boss"
  | "synergy"
  | "art"
  | "anomaly"
  | "pet";

export interface CodexEntrySnapshot {
  readonly id: string;
  readonly category: CodexCategory;
  readonly name: string;
  readonly element: WuXingElement;
  readonly spriteId: string;
  readonly discovered: boolean;
  readonly summary: string;
  readonly count?: number;
}

export interface AchievementSnapshot {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly rewardDaoEssence: number;
  readonly progress: number;
  readonly target: number;
  readonly unlocked: boolean;
  readonly claimed: boolean;
  readonly spriteId: string;
}

export interface TrainingWeaponOption {
  readonly id: string;
  readonly name: string;
  readonly element: WuXingElement;
  readonly active: boolean;
}

export interface TrainingDpsSnapshot {
  readonly currentDps: number;
  readonly peakDps: number;
  readonly lastHitDamage: number;
  readonly totalDamage: number;
  readonly dummyElement: WuXingElement;
  readonly availableWeapons: ReadonlyArray<TrainingWeaponOption>;
}

export type GamePhase =
  | "hub"
  | "playing"
  | "breakthrough"
  | "forge"
  | "encounter"
  | "paused"
  | "victory"
  | "gameover";

export interface HudStateSnapshot {
  readonly hp: number;
  readonly maxHp: number;
  readonly armor: number;
  readonly blanks: number;
  readonly keys: number;
  readonly coins: number;
  readonly characterId: string;
  readonly characterName: string;
  readonly spiritRoot: WuXingElement;
  readonly weapons: ReadonlyArray<WeaponSlotSnapshot>;
  readonly activeItem: ActiveItemSnapshot | null;
  readonly activeReactions: ReadonlyArray<ReactionBadgeSnapshot>;
  readonly bannerText: string | null;
  readonly boss: BossHudSnapshot | null;
  readonly minimap: {
    readonly rooms: ReadonlyArray<MinimapRoomSnapshot>;
    readonly currentRoomId: string;
  };
  readonly gamePhase: GamePhase;
  readonly runStats: RunStatsSnapshot;
  // P3-A backward-compatible optional extensions (Hub / Synergy / Curse / Audio / Mobile Touch)
  readonly hub?: HubStateSnapshot | null;
  readonly activeSynergies?: ReadonlyArray<SynergyBadgeSnapshot>;
  readonly curseLevel?: number;
  readonly audioMuted?: boolean;
  readonly isTouchLayout?: boolean;
  readonly autoAimEnabled?: boolean;
  readonly nearbyInteractable?: InteractableHintSnapshot | null;
  // v1.1.0 Sprint 1 backward-compatible optional extensions (Multi-Floor & Breakthrough)
  readonly floorName?: string;
  readonly totalFloors?: number;
  readonly cultivation?: CultivationProgressSnapshot | null;
  readonly breakthrough?: BreakthroughStateSnapshot | null;
  // v1.1.0 Sprint 2 backward-compatible optional extensions (Generation / Forge / Endless & Daily Tower)
  readonly runMode?: RunMode;
  readonly activeGenerationLink?: GenerationLinkSnapshot | null;
  readonly activeAnomalies?: ReadonlyArray<TowerAnomalySnapshot>;
  readonly forge?: ForgeStateSnapshot | null;
  // v1.2.0 Sprint 1 backward-compatible optional extensions (Encounter / Training DPS / Gamepad)
  readonly encounter?: EncounterStateSnapshot | null;
  readonly trainingDps?: TrainingDpsSnapshot | null;
  readonly gamepadConnected?: boolean;
  // v1.2.0 Sprint 2 backward-compatible optional extensions (Secret Floor 4 & Chaos Rift)
  readonly isSecretFloor?: boolean;
  readonly chaosRiftAvailable?: boolean;
  // v1.3.0 backward-compatible optional extension (Active Companion Pet HUD)
  readonly activePet?: ActivePetHudSnapshot | null;
}

export interface UiCallbacks {
  readonly onResume: () => void;
  readonly onRestart: () => void;
  readonly onSelectWeapon: (slotIndex: number) => void;
  readonly onTogglePause: () => void;
  // P3-A backward-compatible optional callbacks (Hub / Audio / Mobile Touch)
  readonly onSelectCharacter?: (characterId: string) => void;
  readonly onStartRun?: () => void;
  readonly onPurchaseMetaUnlock?: (unlockId: string) => void;
  readonly onToggleMute?: () => void;
  readonly onReturnToHub?: () => void;
  readonly onTouchMove?: (vec: TouchVector) => void;
  readonly onTouchAim?: (vec: TouchVector, firing: boolean) => void;
  readonly onTouchAction?: (action: TouchActionKind) => void;
  readonly onToggleAutoAim?: () => void;
  // v1.1.0 Sprint 1 backward-compatible optional callback (Breakthrough Art Selection)
  readonly onSelectBreakthroughArt?: (artId: string) => void;
  // v1.1.0 Sprint 2 backward-compatible optional callbacks (Run Mode & Spirit Forge Workshop)
  readonly onSelectRunMode?: (mode: RunMode) => void;
  readonly onForgeSelectOption?: (optionId: string) => void;
  readonly onForgeReroll?: () => void;
  readonly onForgeClose?: () => void;
  // v1.2.0 Sprint 1 backward-compatible optional callbacks (Encounter / NPC Blessing / Achievements / Training)
  readonly onEncounterSelectChoice?: (choiceId: string) => void;
  readonly onEncounterClose?: () => void;
  readonly onSelectNpcBlessing?: (blessingId: string | null) => void;
  readonly onClaimAchievement?: (achievementId: string) => void;
  readonly onStartTraining?: () => void;
  readonly onTrainingResetDps?: () => void;
  readonly onTrainingCycleDummyElement?: () => void;
  readonly onTrainingEquipWeapon?: (weaponId: string) => void;
  // v1.3.0 backward-compatible optional callbacks (WuXing Spirit Pets & God Weapon Fusion)
  readonly onSelectPet?: (petId: string | null) => void;
  readonly onUnlockPet?: (petId: string) => void;
  readonly onForgeFuseWeapon?: (recipeId: string) => void;
}

export interface GameUiHandle {
  update(snapshot: HudStateSnapshot): void;
  unmount(): void;
}

export type MountGameUiFn = (
  rootEl: HTMLElement,
  callbacks: UiCallbacks,
) => GameUiHandle;

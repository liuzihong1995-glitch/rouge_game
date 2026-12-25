/**
 * FROZEN UI ↔ ENGINE INTERFACE CONTRACT (v1.2 · P3-A Mobile & Hub Baseline)
 *
 * Ownership & Freeze Policy:
 * - This file is owned and frozen by Lead (小猪).
 * - Neither Engine-Dev (小陈) nor Content-Art-Dev (小刘) may modify this file
 *   without explicit Lead approval and synchronized version review.
 * - Pure TypeScript type definitions only; zero runtime code or side effects.
 * - Backward-compatible with v1.1 (P1/P2): all P3 Hub, Synergy, Meta, Audio,
 *   and Mobile Touch additions are additive types or optional fields/callbacks.
 * - See `docs/ui-contract.md` and `docs/p3-contract.md` for full semantics.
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
  | "exit"
  | "pickup";

export interface InteractableHintSnapshot {
  readonly kind: InteractableKind;
  readonly label: string;
  readonly costCoins?: number;
}

export type GamePhase = "hub" | "playing" | "paused" | "victory" | "gameover";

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
}

export interface GameUiHandle {
  update(snapshot: HudStateSnapshot): void;
  unmount(): void;
}

export type MountGameUiFn = (
  rootEl: HTMLElement,
  callbacks: UiCallbacks,
) => GameUiHandle;

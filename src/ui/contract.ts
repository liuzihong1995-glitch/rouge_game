/**
 * FROZEN UI ↔ ENGINE INTERFACE CONTRACT (v1.1 · P1/P2 Baseline)
 *
 * Ownership & Freeze Policy:
 * - This file is owned and frozen by Lead (小猪).
 * - Neither Engine-Dev (小陈) nor Content-Art-Dev (小刘) may modify this file
 *   without explicit Lead approval and synchronized version review.
 * - Pure TypeScript type definitions only; zero runtime code or side effects.
 * - See `docs/ui-contract.md` for full field semantics and integration rules.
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

export type GamePhase = "playing" | "paused" | "victory" | "gameover";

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
}

export interface UiCallbacks {
  readonly onResume: () => void;
  readonly onRestart: () => void;
  readonly onSelectWeapon: (slotIndex: number) => void;
  readonly onTogglePause: () => void;
}

export interface GameUiHandle {
  update(snapshot: HudStateSnapshot): void;
  unmount(): void;
}

export type MountGameUiFn = (
  rootEl: HTMLElement,
  callbacks: UiCallbacks,
) => GameUiHandle;

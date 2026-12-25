import type {
  GameUiHandle,
  HudStateSnapshot,
  MountGameUiFn,
  UiCallbacks,
} from "./contract.js";

export type {
  ActiveItemSnapshot,
  ArtifactForm,
  BossHudSnapshot,
  DoorDirection,
  GamePhase,
  GameUiHandle,
  HudStateSnapshot,
  MinimapRoomSnapshot,
  MountGameUiFn,
  ReactionBadgeSnapshot,
  RoomType,
  RunStatsSnapshot,
  UiCallbacks,
  WeaponSlotSnapshot,
  WuXingElement,
} from "./contract.js";

/**
 * Minimal side-effect-free placeholder UI entry for parallel P1/P2 integration.
 *
 * - Engine-Dev (小陈) imports `mountGameUi` from `src/ui/index.ts` in `src/main.ts`
 *   and pushes a read-only `HudStateSnapshot` every render frame.
 * - Content-Art-Dev (小刘) replaces this placeholder implementation in `UI-01`
 *   within `src/ui/index.ts` and sibling modules under `src/ui/*` without altering
 *   the frozen contract in `src/ui/contract.ts`.
 */
export const mountGameUi: MountGameUiFn = (
  _rootEl: HTMLElement,
  _callbacks: UiCallbacks,
): GameUiHandle => ({
  update(_snapshot: HudStateSnapshot): void {
    // No-op placeholder until UI-01 replaces src/ui/index.ts.
  },
  unmount(): void {
    // No-op placeholder until UI-01 replaces src/ui/index.ts.
  },
});

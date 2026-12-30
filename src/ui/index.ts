import type {
  GameUiHandle,
  MountGameUiFn,
  UiCallbacks,
} from "./contract.js";
import { GameHudController } from "./hud.js";

export type {
  AchievementSnapshot,
  AcquiredCultivationArtSnapshot,
  ActiveItemSnapshot,
  ActivePetHudSnapshot,
  ArtifactForm,
  BossHudSnapshot,
  BreakthroughStateSnapshot,
  CodexCategory,
  CodexEntrySnapshot,
  CultivationArtChoiceSnapshot,
  CultivationArtRarity,
  CultivationProgressSnapshot,
  CultivationRealmId,
  DailyRecordSnapshot,
  DoorDirection,
  EncounterChoiceSnapshot,
  EncounterStateSnapshot,
  ForgeFusionOptionSnapshot,
  ForgeOptionKind,
  ForgeOptionSnapshot,
  ForgeStateSnapshot,
  GamePhase,
  GameUiHandle,
  GenerationLinkSnapshot,
  HubCharacterOption,
  HubNpcBlessingSnapshot,
  HubPetOption,
  HubStateSnapshot,
  HudStateSnapshot,
  InteractableHintSnapshot,
  InteractableKind,
  MetaUnlockCategory,
  MetaUnlockOption,
  MinimapRoomSnapshot,
  MountGameUiFn,
  PetStage,
  ReactionBadgeSnapshot,
  RoomType,
  RunMode,
  RunStatsSnapshot,
  SynergyBadgeSnapshot,
  TouchActionKind,
  TouchVector,
  TowerAnomalySeverity,
  TowerAnomalySnapshot,
  TrainingDpsSnapshot,
  TrainingWeaponOption,
  UiCallbacks,
  WeaponSlotSnapshot,
  WuXingElement,
} from "./contract.js";

/**
 * Mounts the pure ancient Chinese WuXing Xianxia pixel HUD & modal overlays into `rootEl`.
 *
 * - Strictly consumes read-only `HudStateSnapshot` via `handle.update(snapshot)`.
 * - Performs field-level dirty checking at 60Hz without rebuilding DOM trees.
 * - Keeps root overlay `pointer-events: none` during combat so mouse aiming/firing is never blocked.
 * - Completely cleans up DOM nodes, event listeners, preloaders, and injected `<style>` tags on `handle.unmount()`.
 */
export const mountGameUi: MountGameUiFn = (
  rootEl: HTMLElement,
  callbacks: UiCallbacks,
): GameUiHandle => new GameHudController(rootEl, callbacks);

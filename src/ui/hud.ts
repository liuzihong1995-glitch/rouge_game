import type {
  AcquiredCultivationArtSnapshot,
  ActiveItemSnapshot,
  ActivePetHudSnapshot,
  BossHudSnapshot,
  CultivationProgressSnapshot,
  CultivationRealmId,
  GamePhase,
  GameUiHandle,
  GenerationLinkSnapshot,
  HudStateSnapshot,
  PetStage,
  ReactionBadgeSnapshot,
  RunMode,
  SynergyBadgeSnapshot,
  TowerAnomalySeverity,
  TowerAnomalySnapshot,
  TrainingDpsSnapshot,
  TrainingWeaponOption,
  UiCallbacks,
  WeaponSlotSnapshot,
  WuXingElement,
} from "./contract.js";
import {
  ANOMALY_SEVERITY_META,
  ARTIFACT_FORM_META,
  clamp01,
  CULTIVATION_REALM_META,
  formatBossPhaseLabel,
  formatFloorHeaderLabel,
  PET_STAGE_META,
  resolveReactionVisual,
  WUXING_THEMES,
} from "./constants.js";
import { BreakthroughOverlayController } from "./breakthrough.js";
import { EncounterOverlayController } from "./encounter.js";
import { ForgeOverlayController } from "./forge.js";
import { HubOverlayController } from "./hub.js";
import { MinimapController } from "./minimap.js";
import { ModalController } from "./modals.js";
import {
  applySpriteSlice,
  ELEMENT_TO_ORB_COL,
  HudSpritePreloader,
  resolveAnomalyIcon,
  resolveCultivationArtIcon,
  resolvePetSprite,
  resolveSpriteDescriptor,
  UI_SPRITE_SHEETS,
} from "./sprites.js";
import { acquireHudStyles } from "./styles.js";
import { TouchControlsController } from "./touchControls.js";

type HeartVisualState = "full" | "half" | "empty";

interface HeartNode {
  readonly el: HTMLSpanElement;
  readonly fallbackEl: HTMLSpanElement;
  state: HeartVisualState | null;
}

interface ReactionNode {
  readonly rootEl: HTMLDivElement;
  readonly glyphEl: HTMLSpanElement;
  readonly nameEl: HTMLSpanElement;
  readonly pairEl: HTMLSpanElement;
  readonly timeEl: HTMLSpanElement;
  readonly barFillEl: HTMLDivElement;
  id: string;
  name: string;
  timeText: string;
  barPct: number;
}

interface WeaponSlotNode {
  readonly buttonEl: HTMLButtonElement;
  readonly keyEl: HTMLSpanElement;
  readonly elIconEl: HTMLSpanElement;
  readonly elFallbackEl: HTMLSpanElement;
  readonly elLabelEl: HTMLSpanElement;
  readonly infusedBadgeEl: HTMLSpanElement;
  readonly infusedIconEl: HTMLSpanElement;
  readonly infusedFallbackEl: HTMLSpanElement;
  readonly affixBadgeEl: HTMLSpanElement;
  readonly thumbEl: HTMLSpanElement;
  readonly thumbFallbackEl: HTMLSpanElement;
  readonly nameEl: HTMLDivElement;
  readonly magEl: HTMLSpanElement;
  readonly reserveEl: HTMLSpanElement;
  readonly reloadFillEl: HTMLDivElement;
  readonly onClick: () => void;
  unwatchThumb: (() => void) | null;
  slotIndex: number;
  id: string;
  name: string;
  element: WuXingElement | null;
  infusedElement: WuXingElement | null | undefined;
  affixCount: number;
  artifactForm: string;
  spriteId: string;
  magText: string;
  lowMag: boolean;
  reserveText: string;
  infiniteAmmo: boolean | null;
  isReloading: boolean | null;
  reloadPct: number;
  isActive: boolean | null;
}

interface AnomalyBadgeNode {
  readonly badgeEl: HTMLDivElement;
  readonly iconEl: HTMLSpanElement;
  readonly fallbackEl: HTMLSpanElement;
  readonly nameEl: HTMLSpanElement;
  unwatchIcon: (() => void) | null;
  id: string;
  name: string;
  description: string;
  severity: TowerAnomalySeverity | null;
  spriteKey: string;
}

interface SynergyNode {
  readonly badgeEl: HTMLDivElement;
  readonly dotsEl: HTMLSpanElement;
  readonly nameEl: HTMLSpanElement;
  id: string;
  name: string;
  description: string;
  elementsKey: string;
}

interface AcquiredArtNode {
  readonly badgeEl: HTMLDivElement;
  readonly iconEl: HTMLSpanElement;
  readonly fallbackEl: HTMLSpanElement;
  readonly stackEl: HTMLSpanElement;
  unwatchIcon: (() => void) | null;
  id: string;
  name: string;
  element: WuXingElement | null;
  stacks: number;
  spriteKey: string;
}

interface TrainingWeaponNode {
  readonly buttonEl: HTMLButtonElement;
  readonly dotEl: HTMLSpanElement;
  readonly nameEl: HTMLSpanElement;
  readonly onClick: () => void;
  weaponId: string;
  name: string;
  element: WuXingElement | null;
  active: boolean | null;
}

function formatDpsMetric(value: number): string {
  if (!Number.isFinite(value) || value <= 0) {
    return "0";
  }
  return value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace(/\.0$/, "");
}

const MAX_VISIBLE_ARMOR_ICONS = 8;

function formatCurseValue(level: number): string {
  const rounded = Math.round(level * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export class GameHudController implements GameUiHandle {
  private readonly doc: Document;
  private readonly win: Window | null;
  private readonly callbacks: UiCallbacks;
  private readonly releaseStyles: () => void;
  private readonly preloader: HudSpritePreloader;
  private readonly rootWrapper: HTMLDivElement;

  private readonly cornerEls: HTMLSpanElement[] = [];
  private readonly heartIconEls = new Set<HTMLElement>();
  private readonly armorIconEls = new Set<HTMLElement>();
  private readonly resourceIconEls: HTMLElement[] = [];
  private readonly wuxingIconEls = new Set<HTMLElement>();
  private readonly forgeOrbIconEls = new Set<HTMLElement>();
  private readonly ornamentIconEls: HTMLElement[] = [];

  private heartsLoaded = false;
  private wuxingLoaded = false;
  private forgeSheetLoaded = false;
  private ornamentsLoaded = false;

  // 1. Top-Left Cultivator Status
  private readonly rootEmblemWrapEl: HTMLDivElement;
  private readonly rootEmblemEl: HTMLSpanElement;
  private readonly rootEmblemFallbackEl: HTMLSpanElement;
  private readonly charNameEl: HTMLDivElement;
  private readonly charRootTagEl: HTMLDivElement;
  private readonly heartsGroupEl: HTMLDivElement;
  private readonly armorGroupEl: HTMLDivElement;
  private readonly armorOverflowEl: HTMLSpanElement;
  private readonly blanksValEl: HTMLSpanElement;
  private readonly keysValEl: HTMLSpanElement;
  private readonly coinsValEl: HTMLSpanElement;
  private readonly curseBadgeEl: HTMLDivElement;
  private readonly curseValEl: HTMLSpanElement;
  private readonly cultivationBlockEl: HTMLDivElement;
  private readonly cultRealmBadgeEl: HTMLSpanElement;
  private readonly cultRealmGlyphEl: HTMLSpanElement;
  private readonly cultRealmNameEl: HTMLSpanElement;
  private readonly cultExpTextEl: HTMLSpanElement;
  private readonly cultBarFillEl: HTMLDivElement;
  private readonly acquiredArtsStripEl: HTMLDivElement;
  private readonly synergiesStripEl: HTMLDivElement;

  private readonly heartPool: HeartNode[] = [];
  private readonly armorPool: HTMLSpanElement[] = [];
  private readonly acquiredArtPool: AcquiredArtNode[] = [];
  private readonly synergyPool: SynergyNode[] = [];

  private lastCharName = "";
  private lastSpiritRoot: WuXingElement | null = null;
  private lastHp = -1;
  private lastMaxHp = -1;
  private lastArmor = -1;
  private lastBlanks = -1;
  private lastKeys = -1;
  private lastCoins = -1;
  private lastCurseLevel = -1;
  private lastCultVisible: boolean | null = null;
  private lastCultRealmId: CultivationRealmId | null = null;
  private lastCultRealmName = "";
  private lastCultLevel = -1;
  private lastCultExp = -1;
  private lastCultNextExp = -1;
  private lastCultMaxRealm: boolean | null = null;
  private lastCultArtsEmpty: boolean | null = null;
  private lastSynergiesEmpty: boolean | null = null;

  // 2. Bottom-Left Active Treasure & Reactions
  private readonly reactionsListEl: HTMLDivElement;
  private readonly reactionPool: ReactionNode[] = [];
  private readonly activePanelEl: HTMLElement;
  private readonly activeIconEl: HTMLSpanElement;
  private readonly activeIconFallbackEl: HTMLSpanElement;
  private readonly activeNameEl: HTMLDivElement;
  private readonly activeStatusEl: HTMLSpanElement;
  private readonly activeCdFillEl: HTMLDivElement;
  private unwatchActiveSprite: (() => void) | null = null;

  private lastActivePresent: boolean | null = null;
  private lastActiveId = "";
  private lastActiveName = "";
  private lastActiveSpriteId = "";
  private lastActiveReady: boolean | null = null;
  private lastActiveCdPct = -1;

  // 2b. Bottom-Left Active Companion Pet Micro-Card (V13-UI-01)
  private readonly petPanelEl: HTMLElement;
  private readonly petAvatarEl: HTMLSpanElement;
  private readonly petAvatarFallbackEl: HTMLSpanElement;
  private readonly petNameEl: HTMLSpanElement;
  private readonly petStageBadgeEl: HTMLSpanElement;
  private readonly petSynergyBadgeEl: HTMLSpanElement;
  private readonly petExpFillEl: HTMLDivElement;
  private readonly petExpTextEl: HTMLSpanElement;
  private readonly petCdFillEl: HTMLDivElement;
  private readonly petCdTextEl: HTMLSpanElement;
  private unwatchPetSprite: (() => void) | null = null;

  private lastPetVisible: boolean | null = null;
  private lastPetId = "";
  private lastPetName = "";
  private lastPetElement: WuXingElement | null = null;
  private lastPetStage: PetStage | null = null;
  private lastPetStageName = "";
  private lastPetSpriteKey = "";
  private lastPetExp = -1;
  private lastPetNextExp = -1;
  private lastPetIsMax: boolean | null = null;
  private lastPetCdPct = -1;
  private lastPetSynergy: boolean | null = null;

  // 3. Bottom-Right Weapon Bar
  private readonly weaponsBarEl: HTMLDivElement;
  private readonly weaponPool: WeaponSlotNode[] = [];

  // 4. Top-Right Minimap, Anomalies, Utility Buttons & Pause Button
  private readonly floorPillEl: HTMLDivElement;
  private readonly floorLabelEl: HTMLSpanElement;
  private readonly floorRoomsEl: HTMLSpanElement;
  private readonly chaosRiftBadgeEl: HTMLDivElement;
  private readonly chaosRiftIconEl: HTMLSpanElement;
  private readonly anomaliesStripEl: HTMLDivElement;
  private readonly anomalyPool: AnomalyBadgeNode[] = [];
  private readonly gamepadBadgeEl: HTMLDivElement;
  private readonly autoAimBtnEl: HTMLButtonElement;
  private readonly autoAimIconEl: HTMLSpanElement;
  private readonly autoAimFallbackEl: HTMLSpanElement;
  private readonly autoAimLabelEl: HTMLSpanElement;
  private readonly muteBtnEl: HTMLButtonElement;
  private readonly muteIconEl: HTMLSpanElement;
  private readonly muteFallbackEl: HTMLSpanElement;
  private readonly pauseBtnEl: HTMLButtonElement;
  private readonly onPauseClick: () => void;
  private readonly onMuteClick: () => void;
  private readonly onAutoAimClick: () => void;
  private readonly minimap: MinimapController;

  private lastTopFloor = -1;
  private lastTopTotalFloors: number | undefined = undefined;
  private lastTopFloorName: string | undefined = undefined;
  private lastTopRunMode: RunMode | undefined = undefined;
  private lastTopIsSecretFloor: boolean | null = null;
  private lastChaosRiftAvailable: boolean | null = null;
  private lastTopRoomsCleared = -1;
  private lastTopTotalRooms = -1;
  private lastAnomaliesEmpty: boolean | null = null;
  private lastGamepadConnected: boolean | null = null;
  private lastAudioMuted: boolean | null = null;
  private lastAutoAimEnabled: boolean | null = null;

  // 5. Top-Center Boss Bar, Generation Link Burst Bar & Banner
  private readonly bossPanelEl: HTMLElement;
  private readonly bossElIconEl: HTMLSpanElement;
  private readonly bossElFallbackEl: HTMLSpanElement;
  private readonly bossNameEl: HTMLDivElement;
  private readonly bossPhaseTextEl: HTMLSpanElement;
  private readonly bossPhasePipsEl: HTMLDivElement;
  private readonly bossHpFillEl: HTMLDivElement;
  private readonly bossPhaseTicksEl: HTMLDivElement;
  private readonly bossHpTextEl: HTMLDivElement;
  private readonly bossShieldRowEl: HTMLDivElement;
  private readonly bossShieldElIconEl: HTMLSpanElement;
  private readonly bossShieldElFallbackEl: HTMLSpanElement;
  private readonly bossShieldFillEl: HTMLDivElement;
  private readonly bossShieldTextEl: HTMLDivElement;
  private readonly genLinkBarEl: HTMLDivElement;
  private readonly genFromGlyphEl: HTMLSpanElement;
  private readonly genToGlyphEl: HTMLSpanElement;
  private readonly genTitleEl: HTMLSpanElement;
  private readonly genSummaryEl: HTMLSpanElement;
  private readonly genTimeEl: HTMLSpanElement;
  private readonly genFillEl: HTMLDivElement;
  private readonly trainingPanelEl: HTMLElement;
  private readonly trainCurrentDpsEl: HTMLSpanElement;
  private readonly trainPeakDpsEl: HTMLSpanElement;
  private readonly trainLastHitEl: HTMLSpanElement;
  private readonly trainTotalDmgEl: HTMLSpanElement;
  private readonly trainDummyBadgeEl: HTMLSpanElement;
  private readonly trainDummyElIconEl: HTMLSpanElement;
  private readonly trainDummyElFallbackEl: HTMLSpanElement;
  private readonly trainDummyElLabelEl: HTMLSpanElement;
  private readonly trainCycleElBtn: HTMLButtonElement;
  private readonly trainResetBtn: HTMLButtonElement;
  private readonly trainReturnHubBtn: HTMLButtonElement;
  private readonly trainWeaponsStripEl: HTMLDivElement;
  private readonly trainWeaponPool: TrainingWeaponNode[] = [];
  private readonly onTrainCycleElClick: () => void;
  private readonly onTrainResetClick: () => void;
  private readonly onTrainReturnHubClick: () => void;
  private readonly bannerEl: HTMLDivElement;

  private lastBossVisible: boolean | null = null;
  private lastBossId = "";
  private lastBossName = "";
  private lastBossElement: WuXingElement | null = null;
  private lastBossHp = -1;
  private lastBossMaxHp = -1;
  private lastBossShieldVisible: boolean | null = null;
  private lastBossShieldHp = -1;
  private lastBossShieldMaxHp = -1;
  private lastBossShieldElement: WuXingElement | null = null;
  private lastBossPhaseIndex = -1;
  private lastBossTotalPhases = -1;
  private lastBossTickCount = -1;
  private lastGenVisible: boolean | null = null;
  private lastGenId = "";
  private lastGenName = "";
  private lastGenFrom: WuXingElement | null = null;
  private lastGenTo: WuXingElement | null = null;
  private lastGenSummary = "";
  private lastGenTimeText = "";
  private lastGenBarPct = -1;
  private lastTrainingVisible: boolean | null = null;
  private lastTrainCurrentDps = "";
  private lastTrainPeakDps = "";
  private lastTrainLastHit = "";
  private lastTrainTotalDmg = "";
  private lastTrainDummyElement: WuXingElement | null = null;
  private lastBannerText: string | null | undefined = undefined;

  // 6. Hub, Breakthrough, Forge, Encounter, Modals, Touch Controls & Portrait Guide Overlay
  private readonly hubOverlay: HubOverlayController;
  private readonly breakthroughOverlay: BreakthroughOverlayController;
  private readonly forgeOverlay: ForgeOverlayController;
  private readonly encounterOverlay: EncounterOverlayController;
  private readonly modals: ModalController;
  private readonly touchControls: TouchControlsController;
  private readonly portraitOverlayEl: HTMLDivElement;
  private readonly onViewportOrientationChange: () => void;

  private lastGamePhase: GamePhase = "playing";
  private lastIsTouchLayout: boolean | null = null;
  private isPortraitViewport = false;
  private lastPortraitOverlayVisible: boolean | null = null;
  private unmounted = false;

  public constructor(rootEl: HTMLElement, callbacks: UiCallbacks) {
    this.doc = rootEl.ownerDocument;
    this.win = this.doc.defaultView;
    this.callbacks = callbacks;
    this.releaseStyles = acquireHudStyles(this.doc);
    this.preloader = new HudSpritePreloader();

    this.rootWrapper = this.doc.createElement("div");
    this.rootWrapper.className = "rg-hud-root";
    this.rootWrapper.dataset.phase = "playing";
    this.rootWrapper.dataset.touchLayout = "false";
    this.rootWrapper.dataset.secretFloor = "false";

    const attachCorners = (panel: HTMLElement): void => {
      const positions = ["tl", "tr", "bl", "br"] as const;
      for (const pos of positions) {
        const corner = this.doc.createElement("span");
        corner.className = `rg-corner rg-corner-${pos}`;
        applySpriteSlice(corner, UI_SPRITE_SHEETS.ornaments, 0, 0);
        if (this.ornamentsLoaded) {
          corner.classList.add("rg-spr-loaded");
        }
        this.cornerEls.push(corner);
        panel.appendChild(corner);
      }
    };

    // ==================== 1. Top-Left Cultivator Status ====================
    const topLeft = this.doc.createElement("div");
    topLeft.className = "rg-top-left";

    const cultivatorPanel = this.doc.createElement("section");
    cultivatorPanel.className = "rg-panel rg-cultivator-panel";
    cultivatorPanel.setAttribute("aria-label", "修士状态");
    attachCorners(cultivatorPanel);

    const header = this.doc.createElement("div");
    header.className = "rg-cultivator-header";

    this.rootEmblemWrapEl = this.doc.createElement("div");
    this.rootEmblemWrapEl.className = "rg-root-emblem-wrap";

    this.rootEmblemEl = this.doc.createElement("span");
    this.rootEmblemEl.className = "rg-spr rg-root-emblem";
    this.rootEmblemFallbackEl = this.doc.createElement("span");
    this.rootEmblemFallbackEl.className = "rg-spr-fallback";
    this.rootEmblemEl.appendChild(this.rootEmblemFallbackEl);
    this.wuxingIconEls.add(this.rootEmblemEl);
    this.rootEmblemWrapEl.appendChild(this.rootEmblemEl);

    const meta = this.doc.createElement("div");
    meta.className = "rg-cultivator-meta";

    this.charNameEl = this.doc.createElement("div");
    this.charNameEl.className = "rg-cultivator-name";
    this.charNameEl.textContent = "修士";

    this.charRootTagEl = this.doc.createElement("div");
    this.charRootTagEl.className = "rg-cultivator-root-tag";

    meta.append(this.charNameEl, this.charRootTagEl);

    this.curseBadgeEl = this.doc.createElement("div");
    this.curseBadgeEl.className = "rg-curse-badge";
    this.curseBadgeEl.dataset.visible = "false";
    this.curseBadgeEl.setAttribute("role", "status");
    this.curseBadgeEl.setAttribute("aria-label", "心魔煞气");

    const curseGlyph = this.doc.createElement("span");
    curseGlyph.className = "rg-curse-glyph";
    curseGlyph.textContent = "煞";

    this.curseValEl = this.doc.createElement("span");
    this.curseValEl.className = "rg-curse-val";
    this.curseValEl.textContent = "0";

    this.curseBadgeEl.append(curseGlyph, this.curseValEl);

    header.append(this.rootEmblemWrapEl, meta, this.curseBadgeEl);

    const vitalsRow = this.doc.createElement("div");
    vitalsRow.className = "rg-vitals-row";

    this.heartsGroupEl = this.doc.createElement("div");
    this.heartsGroupEl.className = "rg-hearts-group";
    this.heartsGroupEl.setAttribute("aria-label", "气血");

    this.armorGroupEl = this.doc.createElement("div");
    this.armorGroupEl.className = "rg-armor-group";
    this.armorGroupEl.dataset.empty = "true";
    this.armorGroupEl.setAttribute("aria-label", "护体罡气");

    this.armorOverflowEl = this.doc.createElement("span");
    this.armorOverflowEl.className = "rg-armor-overflow";
    this.armorGroupEl.appendChild(this.armorOverflowEl);

    vitalsRow.append(this.heartsGroupEl, this.armorGroupEl);

    const resourcesRow = this.doc.createElement("div");
    resourcesRow.className = "rg-resources-row";

    const blanksChip = this.createResourceChip("blanks", 0, "符", "破阵符（Q 清弹）");
    this.blanksValEl = blanksChip.valEl;
    const keysChip = this.createResourceChip("keys", 1, "钥", "秘境玉钥");
    this.keysValEl = keysChip.valEl;
    const coinsChip = this.createResourceChip("coins", 2, "石", "灵石");
    this.coinsValEl = coinsChip.valEl;

    resourcesRow.append(blanksChip.chipEl, keysChip.chipEl, coinsChip.chipEl);

    // Cultivation realm & slim golden exp progress bar (v1.1.0 Sprint 1)
    this.cultivationBlockEl = this.doc.createElement("div");
    this.cultivationBlockEl.className = "rg-cultivation-block";
    this.cultivationBlockEl.dataset.visible = "false";
    this.cultivationBlockEl.dataset.maxRealm = "false";
    this.cultivationBlockEl.setAttribute("aria-label", "修仙境界与修为");

    const cultTopRow = this.doc.createElement("div");
    cultTopRow.className = "rg-cult-row";

    this.cultRealmBadgeEl = this.doc.createElement("span");
    this.cultRealmBadgeEl.className = "rg-cult-realm-badge";

    this.cultRealmGlyphEl = this.doc.createElement("span");
    this.cultRealmGlyphEl.className = "rg-cult-realm-glyph";
    this.cultRealmGlyphEl.textContent = "气";

    this.cultRealmNameEl = this.doc.createElement("span");
    this.cultRealmNameEl.className = "rg-cult-realm-name";
    this.cultRealmNameEl.textContent = "炼气境";

    this.cultRealmBadgeEl.append(this.cultRealmGlyphEl, this.cultRealmNameEl);

    this.cultExpTextEl = this.doc.createElement("span");
    this.cultExpTextEl.className = "rg-cult-exp-text";
    this.cultExpTextEl.textContent = "0 / 100";

    cultTopRow.append(this.cultRealmBadgeEl, this.cultExpTextEl);

    const cultBarTrack = this.doc.createElement("div");
    cultBarTrack.className = "rg-cult-bar-track";

    this.cultBarFillEl = this.doc.createElement("div");
    this.cultBarFillEl.className = "rg-cult-bar-fill";
    cultBarTrack.appendChild(this.cultBarFillEl);

    this.cultivationBlockEl.append(cultTopRow, cultBarTrack);

    cultivatorPanel.append(header, vitalsRow, resourcesRow, this.cultivationBlockEl);

    this.acquiredArtsStripEl = this.doc.createElement("div");
    this.acquiredArtsStripEl.className = "rg-arts-strip";
    this.acquiredArtsStripEl.dataset.empty = "true";
    this.acquiredArtsStripEl.setAttribute("aria-label", "已习得本命心法");

    this.synergiesStripEl = this.doc.createElement("div");
    this.synergiesStripEl.className = "rg-synergies-strip";
    this.synergiesStripEl.dataset.empty = "true";
    this.synergiesStripEl.setAttribute("aria-label", "已激活法宝羁绊");

    topLeft.append(cultivatorPanel, this.acquiredArtsStripEl, this.synergiesStripEl);

    // ==================== 2. Bottom-Left Active Treasure & Reactions ====================
    const bottomLeft = this.doc.createElement("div");
    bottomLeft.className = "rg-bottom-left";

    this.reactionsListEl = this.doc.createElement("div");
    this.reactionsListEl.className = "rg-reactions-list";
    this.reactionsListEl.dataset.empty = "true";
    this.reactionsListEl.setAttribute("aria-label", "五行反应");

    this.activePanelEl = this.doc.createElement("section");
    this.activePanelEl.className = "rg-panel rg-active-item-panel";
    this.activePanelEl.dataset.empty = "true";
    this.activePanelEl.dataset.ready = "false";
    this.activePanelEl.setAttribute("aria-label", "主动法宝");
    attachCorners(this.activePanelEl);

    const activeIconBox = this.doc.createElement("div");
    activeIconBox.className = "rg-active-icon-box";

    this.activeIconEl = this.doc.createElement("span");
    this.activeIconEl.className = "rg-spr rg-active-icon";
    this.activeIconFallbackEl = this.doc.createElement("span");
    this.activeIconFallbackEl.className = "rg-spr-fallback";
    this.activeIconFallbackEl.textContent = "宝";
    this.activeIconEl.appendChild(this.activeIconFallbackEl);

    const activeSpark = this.doc.createElement("span");
    activeSpark.className = "rg-spr rg-active-spark";
    applySpriteSlice(activeSpark, UI_SPRITE_SHEETS.ornaments, 3, 0);
    const sparkFallback = this.doc.createElement("span");
    sparkFallback.className = "rg-spr-fallback";
    sparkFallback.textContent = "✦";
    activeSpark.appendChild(sparkFallback);
    this.ornamentIconEls.push(activeSpark);

    const activeHotkey = this.doc.createElement("span");
    activeHotkey.className = "rg-active-hotkey";
    activeHotkey.textContent = "F";

    activeIconBox.append(this.activeIconEl, activeSpark, activeHotkey);

    const activeInfo = this.doc.createElement("div");
    activeInfo.className = "rg-active-info";

    const activeTitleRow = this.doc.createElement("div");
    activeTitleRow.className = "rg-active-title-row";

    this.activeNameEl = this.doc.createElement("div");
    this.activeNameEl.className = "rg-active-name";

    this.activeStatusEl = this.doc.createElement("span");
    this.activeStatusEl.className = "rg-active-status";

    activeTitleRow.append(this.activeNameEl, this.activeStatusEl);

    const activeCdTrack = this.doc.createElement("div");
    activeCdTrack.className = "rg-active-cd-track";

    this.activeCdFillEl = this.doc.createElement("div");
    this.activeCdFillEl.className = "rg-active-cd-fill";
    activeCdTrack.appendChild(this.activeCdFillEl);

    activeInfo.append(activeTitleRow, activeCdTrack);
    this.activePanelEl.append(activeIconBox, activeInfo);

    // V13-UI-01: Active Companion Pet Micro-Card (compact, pointer-events: none, touch-safe)
    this.petPanelEl = this.doc.createElement("section");
    this.petPanelEl.className = "rg-panel rg-pet-hud-card";
    this.petPanelEl.dataset.visible = "false";
    this.petPanelEl.dataset.stage = "1";
    this.petPanelEl.dataset.synergy = "false";
    this.petPanelEl.dataset.ready = "false";
    this.petPanelEl.setAttribute("aria-label", "随行五行灵宠状态");
    attachCorners(this.petPanelEl);

    const petAvatarBox = this.doc.createElement("div");
    petAvatarBox.className = "rg-pet-hud-avatar-box";

    this.petAvatarEl = this.doc.createElement("span");
    this.petAvatarEl.className = "rg-spr rg-pet-hud-avatar";
    this.petAvatarFallbackEl = this.doc.createElement("span");
    this.petAvatarFallbackEl.className = "rg-spr-fallback";
    this.petAvatarFallbackEl.textContent = "宠";
    this.petAvatarEl.appendChild(this.petAvatarFallbackEl);
    petAvatarBox.appendChild(this.petAvatarEl);

    const petInfo = this.doc.createElement("div");
    petInfo.className = "rg-pet-hud-info";

    const petTitleRow = this.doc.createElement("div");
    petTitleRow.className = "rg-pet-hud-title-row";

    this.petNameEl = this.doc.createElement("span");
    this.petNameEl.className = "rg-pet-hud-name";
    this.petNameEl.textContent = "灵宠";

    this.petStageBadgeEl = this.doc.createElement("span");
    this.petStageBadgeEl.className = "rg-pet-hud-stage";
    this.petStageBadgeEl.textContent = "幼灵";

    this.petSynergyBadgeEl = this.doc.createElement("span");
    this.petSynergyBadgeEl.className = "rg-pet-hud-synergy";
    this.petSynergyBadgeEl.dataset.active = "false";
    this.petSynergyBadgeEl.textContent = "羁绊";

    petTitleRow.append(this.petNameEl, this.petStageBadgeEl, this.petSynergyBadgeEl);

    const petBarsCol = this.doc.createElement("div");
    petBarsCol.className = "rg-pet-hud-bars";

    const petExpRow = this.doc.createElement("div");
    petExpRow.className = "rg-pet-hud-meter-row";

    const petExpTrack = this.doc.createElement("div");
    petExpTrack.className = "rg-pet-hud-exp-track";
    this.petExpFillEl = this.doc.createElement("div");
    this.petExpFillEl.className = "rg-pet-hud-exp-fill";
    petExpTrack.appendChild(this.petExpFillEl);

    this.petExpTextEl = this.doc.createElement("span");
    this.petExpTextEl.className = "rg-pet-hud-meter-text rg-pet-hud-exp-text";
    this.petExpTextEl.textContent = "0/120";

    petExpRow.append(petExpTrack, this.petExpTextEl);

    const petCdRow = this.doc.createElement("div");
    petCdRow.className = "rg-pet-hud-meter-row";

    const petCdTrack = this.doc.createElement("div");
    petCdTrack.className = "rg-pet-hud-cd-track";
    this.petCdFillEl = this.doc.createElement("div");
    this.petCdFillEl.className = "rg-pet-hud-cd-fill";
    petCdTrack.appendChild(this.petCdFillEl);

    this.petCdTextEl = this.doc.createElement("span");
    this.petCdTextEl.className = "rg-pet-hud-meter-text rg-pet-hud-cd-text";
    this.petCdTextEl.textContent = "0%";

    petCdRow.append(petCdTrack, this.petCdTextEl);

    petBarsCol.append(petExpRow, petCdRow);
    petInfo.append(petTitleRow, petBarsCol);
    this.petPanelEl.append(petAvatarBox, petInfo);

    bottomLeft.append(this.reactionsListEl, this.petPanelEl, this.activePanelEl);

    // ==================== 3. Bottom-Right Weapon Bar ====================
    const bottomRight = this.doc.createElement("div");
    bottomRight.className = "rg-bottom-right";

    this.weaponsBarEl = this.doc.createElement("div");
    this.weaponsBarEl.className = "rg-weapons-bar";
    this.weaponsBarEl.setAttribute("role", "toolbar");
    this.weaponsBarEl.setAttribute("aria-label", "法器切换栏");
    bottomRight.appendChild(this.weaponsBarEl);

    // ==================== 4. Top-Right Minimap & Pause ====================
    const topRight = this.doc.createElement("div");
    topRight.className = "rg-top-right";

    const topRightBar = this.doc.createElement("div");
    topRightBar.className = "rg-top-right-bar";

    this.floorPillEl = this.doc.createElement("div");
    this.floorPillEl.className = "rg-panel rg-floor-pill";
    this.floorPillEl.dataset.secretFloor = "false";

    this.floorLabelEl = this.doc.createElement("span");
    this.floorLabelEl.textContent = "第一重秘境";

    this.floorRoomsEl = this.doc.createElement("span");
    this.floorRoomsEl.className = "rg-floor-rooms";
    this.floorRoomsEl.textContent = "0/0";

    this.floorPillEl.append(this.floorLabelEl, this.floorRoomsEl);

    // Gamepad connected badge (v1.2.0 Sprint 1)
    this.gamepadBadgeEl = this.doc.createElement("div");
    this.gamepadBadgeEl.className = "rg-gamepad-badge";
    this.gamepadBadgeEl.dataset.visible = "false";
    this.gamepadBadgeEl.setAttribute("role", "status");
    this.gamepadBadgeEl.setAttribute("aria-label", "手柄已连接就绪");
    this.gamepadBadgeEl.title = "标准手柄已就绪（左摇杆移动 / 右摇杆瞄准 / RT施法 / A翻滚 / B破阵 / X交互 / Y切宝）";

    const gpGlyph = this.doc.createElement("span");
    gpGlyph.className = "rg-gamepad-glyph";
    gpGlyph.textContent = "柄";

    const gpText = this.doc.createElement("span");
    gpText.className = "rg-gamepad-text";
    gpText.textContent = "手柄就绪";

    this.gamepadBadgeEl.append(gpGlyph, gpText);

    // Auto-aim toggle button (touch layout exclusive)
    this.autoAimBtnEl = this.doc.createElement("button");
    this.autoAimBtnEl.type = "button";
    this.autoAimBtnEl.className = "rg-util-btn rg-autoaim-btn";
    this.autoAimBtnEl.dataset.visible = "false";
    this.autoAimBtnEl.dataset.enabled = "true";
    this.autoAimBtnEl.setAttribute("aria-pressed", "true");
    this.autoAimBtnEl.setAttribute("aria-label", "自动锁敌：开");
    this.autoAimBtnEl.title = "自动锁敌开关";

    this.autoAimIconEl = this.doc.createElement("span");
    this.autoAimIconEl.className = "rg-spr rg-util-icon";
    applySpriteSlice(this.autoAimIconEl, UI_SPRITE_SHEETS.ornaments, 7, 0);
    this.autoAimFallbackEl = this.doc.createElement("span");
    this.autoAimFallbackEl.className = "rg-spr-fallback";
    this.autoAimFallbackEl.textContent = "锁";
    this.autoAimIconEl.appendChild(this.autoAimFallbackEl);
    this.ornamentIconEls.push(this.autoAimIconEl);

    this.autoAimLabelEl = this.doc.createElement("span");
    this.autoAimLabelEl.className = "rg-util-text";
    this.autoAimLabelEl.textContent = "锁敌";

    this.autoAimBtnEl.append(this.autoAimIconEl, this.autoAimLabelEl);
    this.onAutoAimClick = () => this.callbacks.onToggleAutoAim?.();
    this.autoAimBtnEl.addEventListener("click", this.onAutoAimClick);

    // Mute toggle button (available on both PC & mobile)
    this.muteBtnEl = this.doc.createElement("button");
    this.muteBtnEl.type = "button";
    this.muteBtnEl.className = "rg-util-btn rg-mute-btn";
    this.muteBtnEl.dataset.muted = "false";
    this.muteBtnEl.setAttribute("aria-pressed", "false");
    this.muteBtnEl.setAttribute("aria-label", "静音");
    this.muteBtnEl.title = "静音切换";

    this.muteIconEl = this.doc.createElement("span");
    this.muteIconEl.className = "rg-spr rg-util-icon";
    applySpriteSlice(this.muteIconEl, UI_SPRITE_SHEETS.ornaments, 5, 0);
    this.muteFallbackEl = this.doc.createElement("span");
    this.muteFallbackEl.className = "rg-spr-fallback";
    this.muteFallbackEl.textContent = "音";
    this.muteIconEl.appendChild(this.muteFallbackEl);
    this.ornamentIconEls.push(this.muteIconEl);

    this.muteBtnEl.appendChild(this.muteIconEl);
    this.onMuteClick = () => this.callbacks.onToggleMute?.();
    this.muteBtnEl.addEventListener("click", this.onMuteClick);

    this.pauseBtnEl = this.doc.createElement("button");
    this.pauseBtnEl.type = "button";
    this.pauseBtnEl.className = "rg-pause-btn";
    this.pauseBtnEl.title = "暂停修仙（Esc）";
    this.pauseBtnEl.setAttribute("aria-label", "暂停（Esc）");

    const pauseIcon = this.doc.createElement("span");
    pauseIcon.className = "rg-spr rg-pause-icon";
    applySpriteSlice(pauseIcon, UI_SPRITE_SHEETS.ornaments, 1, 0);
    const pauseFallback = this.doc.createElement("span");
    pauseFallback.className = "rg-spr-fallback";
    pauseFallback.textContent = "Ⅱ";
    pauseIcon.appendChild(pauseFallback);
    this.ornamentIconEls.push(pauseIcon);

    const pauseText = this.doc.createElement("span");
    pauseText.className = "rg-pause-text";
    pauseText.textContent = "暂停";

    const pauseHotkey = this.doc.createElement("span");
    pauseHotkey.className = "rg-pause-hotkey";
    pauseHotkey.textContent = "Esc";

    this.pauseBtnEl.append(pauseIcon, pauseText, pauseHotkey);
    this.onPauseClick = () => this.callbacks.onTogglePause();
    this.pauseBtnEl.addEventListener("click", this.onPauseClick);

    topRightBar.append(
      this.gamepadBadgeEl,
      this.floorPillEl,
      this.autoAimBtnEl,
      this.muteBtnEl,
      this.pauseBtnEl,
    );

    // Chaos Rift Available lightweight purple-gold hint badge (V12-UI-02)
    this.chaosRiftBadgeEl = this.doc.createElement("div");
    this.chaosRiftBadgeEl.className = "rg-chaos-rift-badge";
    this.chaosRiftBadgeEl.dataset.visible = "false";
    this.chaosRiftBadgeEl.setAttribute("role", "status");
    this.chaosRiftBadgeEl.setAttribute("aria-live", "polite");
    this.chaosRiftBadgeEl.setAttribute("aria-label", "太初混沌裂隙已现");

    this.chaosRiftIconEl = this.doc.createElement("span");
    this.chaosRiftIconEl.className = "rg-spr rg-chaos-rift-icon";
    applySpriteSlice(this.chaosRiftIconEl, UI_SPRITE_SHEETS.chaosRiftProp, 0, 0);
    const riftFallback = this.doc.createElement("span");
    riftFallback.className = "rg-spr-fallback";
    riftFallback.textContent = "裂";
    this.chaosRiftIconEl.appendChild(riftFallback);

    const riftText = this.doc.createElement("span");
    riftText.className = "rg-chaos-rift-text";
    riftText.textContent = "太初混沌裂隙已现";

    this.chaosRiftBadgeEl.append(this.chaosRiftIconEl, riftText);

    const minimapPanel = this.doc.createElement("section");
    minimapPanel.className = "rg-panel rg-minimap-panel";
    minimapPanel.setAttribute("aria-label", "秘境小地图");
    attachCorners(minimapPanel);

    const minimapHeader = this.doc.createElement("div");
    minimapHeader.className = "rg-minimap-header";

    const minimapTitle = this.doc.createElement("span");
    minimapTitle.textContent = "秘境舆图";

    const minimapRoomLabel = this.doc.createElement("span");
    minimapRoomLabel.className = "rg-minimap-room-label";
    minimapRoomLabel.textContent = "引灵台";

    minimapHeader.append(minimapTitle, minimapRoomLabel);

    const minimapViewport = this.doc.createElement("div");
    minimapViewport.className = "rg-minimap-viewport";

    const minimapStage = this.doc.createElement("div");
    minimapStage.className = "rg-minimap-stage";
    minimapViewport.appendChild(minimapStage);

    minimapPanel.append(minimapHeader, minimapViewport);

    this.anomaliesStripEl = this.doc.createElement("div");
    this.anomaliesStripEl.className = "rg-anomalies-strip";
    this.anomaliesStripEl.dataset.empty = "true";
    this.anomaliesStripEl.setAttribute("aria-label", "当前天地异象");

    topRight.append(topRightBar, this.chaosRiftBadgeEl, this.anomaliesStripEl, minimapPanel);

    this.minimap = new MinimapController(
      this.doc,
      minimapStage,
      minimapRoomLabel,
      this.preloader,
    );

    // ==================== 5. Top-Center Boss Bar & Banner ====================
    const topCenter = this.doc.createElement("div");
    topCenter.className = "rg-top-center";

    this.bossPanelEl = this.doc.createElement("section");
    this.bossPanelEl.className = "rg-panel rg-boss-panel";
    this.bossPanelEl.dataset.visible = "false";
    this.bossPanelEl.setAttribute("aria-label", "镇殿妖尊血条");
    attachCorners(this.bossPanelEl);

    const bossHeader = this.doc.createElement("div");
    bossHeader.className = "rg-boss-header";

    const bossTitleGroup = this.doc.createElement("div");
    bossTitleGroup.className = "rg-boss-title-group";

    const bossCrest = this.doc.createElement("span");
    bossCrest.className = "rg-spr rg-boss-crest";
    applySpriteSlice(bossCrest, UI_SPRITE_SHEETS.ornaments, 2, 0);
    const bossCrestFallback = this.doc.createElement("span");
    bossCrestFallback.className = "rg-spr-fallback";
    bossCrestFallback.textContent = "尊";
    bossCrest.appendChild(bossCrestFallback);
    this.ornamentIconEls.push(bossCrest);

    this.bossElIconEl = this.doc.createElement("span");
    this.bossElIconEl.className = "rg-spr rg-boss-el-icon";
    this.bossElFallbackEl = this.doc.createElement("span");
    this.bossElFallbackEl.className = "rg-spr-fallback";
    this.bossElIconEl.appendChild(this.bossElFallbackEl);
    this.wuxingIconEls.add(this.bossElIconEl);

    this.bossNameEl = this.doc.createElement("div");
    this.bossNameEl.className = "rg-boss-name";

    bossTitleGroup.append(bossCrest, this.bossElIconEl, this.bossNameEl);

    const bossPhaseGroup = this.doc.createElement("div");
    bossPhaseGroup.className = "rg-boss-phase-group";

    this.bossPhaseTextEl = this.doc.createElement("span");
    this.bossPhaseTextEl.className = "rg-boss-phase-text";

    this.bossPhasePipsEl = this.doc.createElement("div");
    this.bossPhasePipsEl.className = "rg-boss-phase-pips";

    bossPhaseGroup.append(this.bossPhaseTextEl, this.bossPhasePipsEl);
    bossHeader.append(bossTitleGroup, bossPhaseGroup);

    const bossBarWrap = this.doc.createElement("div");
    bossBarWrap.className = "rg-boss-bar-wrap";

    this.bossHpFillEl = this.doc.createElement("div");
    this.bossHpFillEl.className = "rg-boss-hp-fill";

    this.bossPhaseTicksEl = this.doc.createElement("div");
    this.bossPhaseTicksEl.className = "rg-boss-phase-ticks";

    this.bossHpTextEl = this.doc.createElement("div");
    this.bossHpTextEl.className = "rg-boss-hp-text";

    bossBarWrap.append(this.bossHpFillEl, this.bossPhaseTicksEl, this.bossHpTextEl);

    this.bossShieldRowEl = this.doc.createElement("div");
    this.bossShieldRowEl.className = "rg-boss-shield-row";
    this.bossShieldRowEl.dataset.visible = "false";

    this.bossShieldElIconEl = this.doc.createElement("span");
    this.bossShieldElIconEl.className = "rg-spr rg-boss-shield-el";
    this.bossShieldElFallbackEl = this.doc.createElement("span");
    this.bossShieldElFallbackEl.className = "rg-spr-fallback";
    this.bossShieldElIconEl.appendChild(this.bossShieldElFallbackEl);
    this.wuxingIconEls.add(this.bossShieldElIconEl);

    const shieldTrack = this.doc.createElement("div");
    shieldTrack.className = "rg-boss-shield-track";

    this.bossShieldFillEl = this.doc.createElement("div");
    this.bossShieldFillEl.className = "rg-boss-shield-fill";

    this.bossShieldTextEl = this.doc.createElement("div");
    this.bossShieldTextEl.className = "rg-boss-shield-text";

    shieldTrack.append(this.bossShieldFillEl, this.bossShieldTextEl);
    this.bossShieldRowEl.append(this.bossShieldElIconEl, shieldTrack);

    this.bossPanelEl.append(bossHeader, bossBarWrap, this.bossShieldRowEl);

    // WuXing Generation Link Burst Bar (V11-UI-02)
    this.genLinkBarEl = this.doc.createElement("div");
    this.genLinkBarEl.className = "rg-panel rg-gen-link-bar";
    this.genLinkBarEl.dataset.visible = "false";
    this.genLinkBarEl.setAttribute("role", "status");
    this.genLinkBarEl.setAttribute("aria-label", "五行相生连携爆发");

    const genTopRow = this.doc.createElement("div");
    genTopRow.className = "rg-gen-link-top";

    const genPairEl = this.doc.createElement("span");
    genPairEl.className = "rg-gen-link-pair";

    this.genFromGlyphEl = this.doc.createElement("span");
    this.genFromGlyphEl.className = "rg-gen-glyph rg-gen-glyph-from";

    const genArrowEl = this.doc.createElement("span");
    genArrowEl.className = "rg-gen-arrow";
    genArrowEl.textContent = "生";

    this.genToGlyphEl = this.doc.createElement("span");
    this.genToGlyphEl.className = "rg-gen-glyph rg-gen-glyph-to";

    genPairEl.append(this.genFromGlyphEl, genArrowEl, this.genToGlyphEl);

    this.genTitleEl = this.doc.createElement("span");
    this.genTitleEl.className = "rg-gen-link-title";

    this.genSummaryEl = this.doc.createElement("span");
    this.genSummaryEl.className = "rg-gen-link-summary";

    this.genTimeEl = this.doc.createElement("span");
    this.genTimeEl.className = "rg-gen-link-time";

    genTopRow.append(genPairEl, this.genTitleEl, this.genSummaryEl, this.genTimeEl);

    const genTrack = this.doc.createElement("div");
    genTrack.className = "rg-gen-link-track";

    this.genFillEl = this.doc.createElement("div");
    this.genFillEl.className = "rg-gen-link-fill";
    genTrack.appendChild(this.genFillEl);

    this.genLinkBarEl.append(genTopRow, genTrack);

    // Training Range Real-time DPS Panel (V12-UI-01)
    this.trainingPanelEl = this.doc.createElement("section");
    this.trainingPanelEl.className = "rg-panel rg-training-panel";
    this.trainingPanelEl.dataset.visible = "false";
    this.trainingPanelEl.setAttribute("aria-label", "宗门演武场木桩实时秒伤面板");
    attachCorners(this.trainingPanelEl);

    const trainTopRow = this.doc.createElement("div");
    trainTopRow.className = "rg-training-top";

    const trainMetrics = this.doc.createElement("div");
    trainMetrics.className = "rg-training-metrics";

    const makeMetric = (label: string, accentClass?: string): { box: HTMLDivElement; val: HTMLSpanElement } => {
      const box = this.doc.createElement("div");
      box.className = "rg-training-metric";
      const lbl = this.doc.createElement("span");
      lbl.className = "rg-training-metric-label";
      lbl.textContent = label;
      const val = this.doc.createElement("span");
      val.className = accentClass
        ? `rg-training-metric-val ${accentClass}`
        : "rg-training-metric-val";
      val.textContent = "0";
      box.append(lbl, val);
      return { box, val };
    };

    const curDpsM = makeMetric("实时秒伤", "rg-training-dps-main");
    this.trainCurrentDpsEl = curDpsM.val;
    const peakDpsM = makeMetric("峰值秒伤", "rg-training-dps-peak");
    this.trainPeakDpsEl = peakDpsM.val;
    const lastHitM = makeMetric("末击伤害");
    this.trainLastHitEl = lastHitM.val;
    const totalDmgM = makeMetric("累计总伤");
    this.trainTotalDmgEl = totalDmgM.val;

    trainMetrics.append(curDpsM.box, peakDpsM.box, lastHitM.box, totalDmgM.box);

    this.trainDummyBadgeEl = this.doc.createElement("span");
    this.trainDummyBadgeEl.className = "rg-training-dummy-badge";
    this.trainDummyElIconEl = this.doc.createElement("span");
    this.trainDummyElIconEl.className = "rg-spr rg-training-dummy-el-icon";
    this.trainDummyElFallbackEl = this.doc.createElement("span");
    this.trainDummyElFallbackEl.className = "rg-spr-fallback";
    this.trainDummyElFallbackEl.textContent = "无";
    this.trainDummyElIconEl.appendChild(this.trainDummyElFallbackEl);
    this.wuxingIconEls.add(this.trainDummyElIconEl);

    this.trainDummyElLabelEl = this.doc.createElement("span");
    this.trainDummyElLabelEl.className = "rg-training-dummy-el-label";
    this.trainDummyElLabelEl.textContent = "无相木桩";

    this.trainDummyBadgeEl.append(this.trainDummyElIconEl, this.trainDummyElLabelEl);
    trainTopRow.append(trainMetrics, this.trainDummyBadgeEl);

    const trainActionsRow = this.doc.createElement("div");
    trainActionsRow.className = "rg-training-actions";

    this.trainCycleElBtn = this.doc.createElement("button");
    this.trainCycleElBtn.type = "button";
    this.trainCycleElBtn.className = "rg-training-btn rg-training-btn-el";
    this.trainCycleElBtn.textContent = "切木桩五行";

    this.trainResetBtn = this.doc.createElement("button");
    this.trainResetBtn.type = "button";
    this.trainResetBtn.className = "rg-training-btn rg-training-btn-reset";
    this.trainResetBtn.textContent = "重置统计";

    this.trainReturnHubBtn = this.doc.createElement("button");
    this.trainReturnHubBtn.type = "button";
    this.trainReturnHubBtn.className = "rg-training-btn rg-training-btn-hub";
    this.trainReturnHubBtn.textContent = "返回大厅";

    this.onTrainCycleElClick = () => this.callbacks.onTrainingCycleDummyElement?.();
    this.onTrainResetClick = () => this.callbacks.onTrainingResetDps?.();
    this.onTrainReturnHubClick = () => this.callbacks.onReturnToHub?.();
    this.trainCycleElBtn.addEventListener("click", this.onTrainCycleElClick);
    this.trainResetBtn.addEventListener("click", this.onTrainResetClick);
    this.trainReturnHubBtn.addEventListener("click", this.onTrainReturnHubClick);

    trainActionsRow.append(this.trainCycleElBtn, this.trainResetBtn, this.trainReturnHubBtn);

    this.trainWeaponsStripEl = this.doc.createElement("div");
    this.trainWeaponsStripEl.className = "rg-training-weapons";
    this.trainWeaponsStripEl.setAttribute("role", "toolbar");
    this.trainWeaponsStripEl.setAttribute("aria-label", "已解锁法器一键切换栏");

    this.trainingPanelEl.append(trainTopRow, trainActionsRow, this.trainWeaponsStripEl);

    this.bannerEl = this.doc.createElement("div");
    this.bannerEl.className = "rg-banner";
    this.bannerEl.dataset.visible = "false";
    this.bannerEl.setAttribute("role", "status");
    this.bannerEl.setAttribute("aria-live", "polite");

    topCenter.append(this.bossPanelEl, this.trainingPanelEl, this.genLinkBarEl, this.bannerEl);

    // ==================== 6. Sect Hub, Breakthrough, Forge, Encounter & Three-State Modals ====================
    this.hubOverlay = new HubOverlayController(
      this.doc,
      callbacks,
      this.preloader,
      attachCorners,
    );

    this.breakthroughOverlay = new BreakthroughOverlayController(
      this.doc,
      callbacks,
      this.preloader,
      attachCorners,
    );

    this.forgeOverlay = new ForgeOverlayController(
      this.doc,
      callbacks,
      this.preloader,
      attachCorners,
    );

    this.encounterOverlay = new EncounterOverlayController(
      this.doc,
      callbacks,
      this.preloader,
      attachCorners,
    );

    this.modals = new ModalController(
      this.doc,
      callbacks,
      this.preloader,
      attachCorners,
    );

    // ==================== 7. Mobile Touch Controls ====================
    this.touchControls = new TouchControlsController(
      this.doc,
      callbacks,
      this.preloader,
    );

    // ==================== 8. Portrait Orientation Rotation Guide ====================
    this.portraitOverlayEl = this.createPortraitOverlay(attachCorners);

    this.isPortraitViewport = this.evaluatePortraitViewport();
    this.onViewportOrientationChange = () => {
      if (this.unmounted) {
        return;
      }
      this.isPortraitViewport = this.evaluatePortraitViewport();
      this.syncOrientationAndTouchEnv();
    };
    if (this.win) {
      this.win.addEventListener("resize", this.onViewportOrientationChange);
      this.win.addEventListener("orientationchange", this.onViewportOrientationChange);
    }

    this.rootWrapper.append(
      topLeft,
      topCenter,
      topRight,
      bottomLeft,
      bottomRight,
      this.touchControls.layerEl,
      this.hubOverlay.overlayEl,
      this.breakthroughOverlay.overlayEl,
      this.forgeOverlay.overlayEl,
      this.encounterOverlay.overlayEl,
      this.modals.backdropEl,
      this.portraitOverlayEl,
    );
    rootEl.appendChild(this.rootWrapper);

    // Preload shared UI sprite sheets once
    this.watchSharedSheets();
  }

  public update(snapshot: HudStateSnapshot): void {
    if (this.unmounted) {
      return;
    }

    if (snapshot.gamePhase !== this.lastGamePhase) {
      this.lastGamePhase = snapshot.gamePhase;
      this.rootWrapper.dataset.phase = snapshot.gamePhase;
      // Ensure mobile touch controls are immediately hidden & zeroed on non-playing phases (e.g. encounter/forge/breakthrough)
      if (snapshot.gamePhase !== "playing") {
        this.touchControls.releaseAll();
      }
    }

    const isTouchLayout = Boolean(snapshot.isTouchLayout);
    if (isTouchLayout !== this.lastIsTouchLayout) {
      this.lastIsTouchLayout = isTouchLayout;
      this.rootWrapper.classList.toggle("rg-touch-layout", isTouchLayout);
      this.rootWrapper.dataset.touchLayout = isTouchLayout ? "true" : "false";
      this.autoAimBtnEl.dataset.visible = isTouchLayout ? "true" : "false";
      this.isPortraitViewport = this.evaluatePortraitViewport();
    }

    this.syncOrientationAndTouchEnv();
    this.hubOverlay.update(
      snapshot.gamePhase,
      snapshot.hub ?? null,
      Boolean(snapshot.audioMuted),
    );
    this.updateUtilityButtons(snapshot, isTouchLayout);
    this.updateCultivatorStatus(snapshot);
    this.updateCultivation(snapshot.cultivation ?? null);
    this.updateSynergies(snapshot.activeSynergies ?? []);
    this.updateActivePet(snapshot.activePet ?? null);
    this.updateActiveItem(snapshot.activeItem);
    this.updateReactions(snapshot.activeReactions);
    this.updateWeapons(snapshot.weapons);
    this.updateTopRightHeader(snapshot);
    this.updateAnomalies(snapshot.activeAnomalies ?? []);
    this.minimap.update(snapshot.minimap.rooms, snapshot.minimap.currentRoomId);
    this.updateBoss(snapshot.boss);
    this.updateTrainingDps(snapshot.trainingDps ?? null);
    this.updateGenerationLink(snapshot.activeGenerationLink ?? null);
    this.updateBanner(snapshot.bannerText);
    this.touchControls.updateSnapshot(snapshot);
    this.breakthroughOverlay.update(
      snapshot.gamePhase,
      snapshot.breakthrough ?? null,
      isTouchLayout,
    );
    this.forgeOverlay.update(
      snapshot.gamePhase,
      snapshot.forge ?? null,
      isTouchLayout,
    );
    this.encounterOverlay.update(
      snapshot.gamePhase,
      snapshot.encounter ?? null,
      isTouchLayout,
    );
    this.modals.update(
      snapshot.gamePhase,
      snapshot.runStats,
      isTouchLayout,
      snapshot.floorName,
      snapshot.totalFloors,
      snapshot.cultivation ?? null,
      Boolean(snapshot.gamepadConnected),
    );
  }

  public unmount(): void {
    if (this.unmounted) {
      return;
    }
    this.unmounted = true;

    this.pauseBtnEl.removeEventListener("click", this.onPauseClick);
    this.muteBtnEl.removeEventListener("click", this.onMuteClick);
    this.autoAimBtnEl.removeEventListener("click", this.onAutoAimClick);
    this.trainCycleElBtn.removeEventListener("click", this.onTrainCycleElClick);
    this.trainResetBtn.removeEventListener("click", this.onTrainResetClick);
    this.trainReturnHubBtn.removeEventListener("click", this.onTrainReturnHubClick);
    if (this.win) {
      this.win.removeEventListener("resize", this.onViewportOrientationChange);
      this.win.removeEventListener("orientationchange", this.onViewportOrientationChange);
    }

    if (this.unwatchActiveSprite) {
      this.unwatchActiveSprite();
      this.unwatchActiveSprite = null;
    }

    if (this.unwatchPetSprite) {
      this.unwatchPetSprite();
      this.unwatchPetSprite = null;
    }

    for (const slot of this.weaponPool) {
      slot.buttonEl.removeEventListener("click", slot.onClick);
      if (slot.unwatchThumb) {
        slot.unwatchThumb();
        slot.unwatchThumb = null;
      }
    }
    for (const artNode of this.acquiredArtPool) {
      if (artNode.unwatchIcon) {
        artNode.unwatchIcon();
        artNode.unwatchIcon = null;
      }
    }
    this.acquiredArtPool.length = 0;

    for (const anomNode of this.anomalyPool) {
      if (anomNode.unwatchIcon) {
        anomNode.unwatchIcon();
        anomNode.unwatchIcon = null;
      }
    }
    this.anomalyPool.length = 0;

    for (const twNode of this.trainWeaponPool) {
      twNode.buttonEl.removeEventListener("click", twNode.onClick);
    }
    this.trainWeaponPool.length = 0;

    this.weaponPool.length = 0;
    this.heartPool.length = 0;
    this.armorPool.length = 0;
    this.reactionPool.length = 0;
    this.synergyPool.length = 0;
    this.heartIconEls.clear();
    this.armorIconEls.clear();
    this.wuxingIconEls.clear();
    this.forgeOrbIconEls.clear();

    this.hubOverlay.dispose();
    this.breakthroughOverlay.dispose();
    this.forgeOverlay.dispose();
    this.encounterOverlay.dispose();
    this.touchControls.dispose();
    this.minimap.dispose();
    this.modals.dispose();
    this.preloader.dispose();

    this.rootWrapper.remove();
    this.releaseStyles();
  }

  private watchSharedSheets(): void {
    this.preloader.watch(UI_SPRITE_SHEETS.hearts.relativePath, (ok) => {
      this.heartsLoaded = ok;
      if (ok) {
        for (const el of this.heartIconEls) el.classList.add("rg-spr-loaded");
        for (const el of this.armorIconEls) el.classList.add("rg-spr-loaded");
      }
    });

    this.preloader.watch(UI_SPRITE_SHEETS.resources.relativePath, (ok) => {
      if (ok) {
        for (const el of this.resourceIconEls) el.classList.add("rg-spr-loaded");
      }
    });

    this.preloader.watch(UI_SPRITE_SHEETS.wuxing.relativePath, (ok) => {
      this.wuxingLoaded = ok;
      if (ok) {
        for (const el of this.wuxingIconEls) {
          if (el.dataset.hasSprite === "true") {
            el.classList.add("rg-spr-loaded");
          }
        }
      }
    });

    this.preloader.watch(UI_SPRITE_SHEETS.forgeAndAnomalies.relativePath, (ok) => {
      this.forgeSheetLoaded = ok;
      if (ok) {
        for (const el of this.forgeOrbIconEls) {
          if (el.dataset.hasSprite === "true") {
            el.classList.add("rg-spr-loaded");
          }
        }
      }
    });

    this.preloader.watch(UI_SPRITE_SHEETS.ornaments.relativePath, (ok) => {
      this.ornamentsLoaded = ok;
      if (ok) {
        for (const el of this.ornamentIconEls) el.classList.add("rg-spr-loaded");
        for (const el of this.cornerEls) el.classList.add("rg-spr-loaded");
      }
    });

    this.preloader.watch(UI_SPRITE_SHEETS.chaosRiftProp.relativePath, (ok) => {
      if (ok) {
        this.chaosRiftIconEl.classList.add("rg-spr-loaded");
      }
    });
  }

  private createPortraitOverlay(
    attachCorners: (panel: HTMLElement) => void,
  ): HTMLDivElement {
    const overlay = this.doc.createElement("div");
    overlay.className = "rg-portrait-overlay";
    overlay.dataset.visible = "false";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "请横屏执剑游历秘境");

    const card = this.doc.createElement("div");
    card.className = "rg-panel rg-portrait-card";
    attachCorners(card);

    const diagram = this.doc.createElement("div");
    diagram.className = "rg-rotate-diagram";
    diagram.setAttribute("aria-hidden", "true");

    const devicePortrait = this.doc.createElement("span");
    devicePortrait.className = "rg-rotate-device rg-rotate-device-v";

    const rotateArc = this.doc.createElement("span");
    rotateArc.className = "rg-rotate-arc";
    rotateArc.textContent = "↻";

    const deviceLandscape = this.doc.createElement("span");
    deviceLandscape.className = "rg-rotate-device rg-rotate-device-h";
    const screenGlyph = this.doc.createElement("span");
    screenGlyph.className = "rg-rotate-glyph";
    screenGlyph.textContent = "剑";
    deviceLandscape.appendChild(screenGlyph);

    diagram.append(devicePortrait, rotateArc, deviceLandscape);

    const subtitle = this.doc.createElement("div");
    subtitle.className = "rg-portrait-subtitle";
    subtitle.textContent = "LANDSCAPE REALM · 灵镜横置";

    const title = this.doc.createElement("div");
    title.className = "rg-portrait-title";
    title.textContent = "请横屏执剑游历秘境";

    const hint = this.doc.createElement("div");
    hint.className = "rg-portrait-hint";
    hint.textContent = "旋转设备至横屏即可开启双摇杆御器战斗";

    card.append(diagram, subtitle, title, hint);
    overlay.appendChild(card);
    return overlay;
  }

  private evaluatePortraitViewport(): boolean {
    if (!this.win) {
      return false;
    }
    const width = this.win.innerWidth;
    const height = this.win.innerHeight;
    return Number.isFinite(width) && Number.isFinite(height) && width > 0 && height > width;
  }

  private syncOrientationAndTouchEnv(): void {
    const isTouch = Boolean(this.lastIsTouchLayout);
    if (isTouch) {
      this.isPortraitViewport = this.evaluatePortraitViewport();
    }
    const portraitBlocked = isTouch && this.isPortraitViewport;

    if (portraitBlocked !== this.lastPortraitOverlayVisible) {
      this.lastPortraitOverlayVisible = portraitBlocked;
      this.portraitOverlayEl.dataset.visible = portraitBlocked ? "true" : "false";
    }

    this.touchControls.setEnvironment(isTouch, this.lastGamePhase, portraitBlocked);
  }

  private updateUtilityButtons(
    snapshot: HudStateSnapshot,
    isTouchLayout: boolean,
  ): void {
    const gamepadConnected = Boolean(snapshot.gamepadConnected);
    if (gamepadConnected !== this.lastGamepadConnected) {
      this.lastGamepadConnected = gamepadConnected;
      this.gamepadBadgeEl.dataset.visible = gamepadConnected ? "true" : "false";
    }

    const muted = Boolean(snapshot.audioMuted);
    if (muted !== this.lastAudioMuted) {
      this.lastAudioMuted = muted;
      this.muteBtnEl.dataset.muted = muted ? "true" : "false";
      this.muteBtnEl.setAttribute("aria-pressed", muted ? "true" : "false");
      this.muteBtnEl.setAttribute("aria-label", muted ? "取消静音" : "静音");
      this.muteBtnEl.title = muted ? "音效已静音（点击开启）" : "静音切换";
      applySpriteSlice(
        this.muteIconEl,
        UI_SPRITE_SHEETS.ornaments,
        muted ? 6 : 5,
        0,
      );
      if (this.ornamentsLoaded) {
        this.muteIconEl.classList.add("rg-spr-loaded");
      }
      this.muteFallbackEl.textContent = muted ? "静" : "音";
    }

    if (isTouchLayout) {
      const autoAimEnabled = snapshot.autoAimEnabled ?? true;
      if (autoAimEnabled !== this.lastAutoAimEnabled) {
        this.lastAutoAimEnabled = autoAimEnabled;
        this.autoAimBtnEl.dataset.enabled = autoAimEnabled ? "true" : "false";
        this.autoAimBtnEl.setAttribute("aria-pressed", autoAimEnabled ? "true" : "false");
        this.autoAimBtnEl.setAttribute(
          "aria-label",
          autoAimEnabled ? "自动锁敌：开" : "自动锁敌：关",
        );
        this.autoAimBtnEl.title = autoAimEnabled
          ? "自动锁敌已开启（点击关闭）"
          : "自动锁敌已关闭（点击开启）";
        applySpriteSlice(
          this.autoAimIconEl,
          UI_SPRITE_SHEETS.ornaments,
          autoAimEnabled ? 7 : 8,
          0,
        );
        if (this.ornamentsLoaded) {
          this.autoAimIconEl.classList.add("rg-spr-loaded");
        }
        this.autoAimFallbackEl.textContent = autoAimEnabled ? "锁" : "手";
        this.autoAimLabelEl.textContent = autoAimEnabled ? "锁敌" : "手瞄";
      }
    }
  }

  private createResourceChip(
    kind: "blanks" | "keys" | "coins",
    col: number,
    fallbackText: string,
    title: string,
  ): { chipEl: HTMLDivElement; valEl: HTMLSpanElement } {
    const chipEl = this.doc.createElement("div");
    chipEl.className = "rg-res-chip";
    chipEl.dataset.kind = kind;
    chipEl.title = title;

    const iconEl = this.doc.createElement("span");
    iconEl.className = "rg-spr rg-res-icon";
    iconEl.dataset.kind = kind;
    applySpriteSlice(iconEl, UI_SPRITE_SHEETS.resources, col, 0);

    const fallbackEl = this.doc.createElement("span");
    fallbackEl.className = "rg-spr-fallback";
    fallbackEl.textContent = fallbackText;
    iconEl.appendChild(fallbackEl);
    this.resourceIconEls.push(iconEl);

    const valEl = this.doc.createElement("span");
    valEl.className = "rg-res-val";
    valEl.textContent = "0";

    chipEl.append(iconEl, valEl);
    return { chipEl, valEl };
  }

  private applyWuXingIcon(
    iconEl: HTMLSpanElement,
    fallbackEl: HTMLSpanElement,
    element: WuXingElement,
  ): void {
    const theme = WUXING_THEMES[element];
    fallbackEl.textContent = theme.shortLabel;
    if (theme.spriteCol !== null) {
      iconEl.dataset.hasSprite = "true";
      applySpriteSlice(iconEl, UI_SPRITE_SHEETS.wuxing, theme.spriteCol, 0);
      if (this.wuxingLoaded) {
        iconEl.classList.add("rg-spr-loaded");
      } else {
        iconEl.classList.remove("rg-spr-loaded");
      }
    } else {
      iconEl.dataset.hasSprite = "false";
      iconEl.style.backgroundImage = "";
      iconEl.classList.remove("rg-spr-loaded");
    }
  }

  private updateCultivatorStatus(snapshot: HudStateSnapshot): void {
    if (snapshot.characterName !== this.lastCharName) {
      this.lastCharName = snapshot.characterName;
      this.charNameEl.textContent = snapshot.characterName;
    }

    if (snapshot.spiritRoot !== this.lastSpiritRoot) {
      this.lastSpiritRoot = snapshot.spiritRoot;
      const theme = WUXING_THEMES[snapshot.spiritRoot];
      this.rootEmblemWrapEl.style.setProperty("--rg-el-outline", theme.outlineColor);
      this.charRootTagEl.style.setProperty("--rg-el-outline", theme.outlineColor);
      this.charRootTagEl.textContent = `${theme.label}根`;
      this.applyWuXingIcon(
        this.rootEmblemEl,
        this.rootEmblemFallbackEl,
        snapshot.spiritRoot,
      );
    }

    const safeMaxHp = Math.max(0, Math.floor(snapshot.maxHp));
    const safeHp = Math.max(0, Math.min(safeMaxHp, Math.floor(snapshot.hp)));

    if (safeHp !== this.lastHp || safeMaxHp !== this.lastMaxHp) {
      this.lastHp = safeHp;
      this.lastMaxHp = safeMaxHp;
      const totalHearts = Math.ceil(safeMaxHp / 2);

      // Grow or shrink heart pool only when maxHp changes container count
      while (this.heartPool.length < totalHearts) {
        const el = this.doc.createElement("span");
        el.className = this.heartsLoaded
          ? "rg-spr rg-heart-icon rg-spr-loaded"
          : "rg-spr rg-heart-icon";
        const fallbackEl = this.doc.createElement("span");
        fallbackEl.className = "rg-spr-fallback";
        fallbackEl.textContent = "♥";
        el.appendChild(fallbackEl);
        this.heartIconEls.add(el);
        this.heartsGroupEl.appendChild(el);
        this.heartPool.push({ el, fallbackEl, state: null });
      }
      while (this.heartPool.length > totalHearts) {
        const popped = this.heartPool.pop()!;
        this.heartIconEls.delete(popped.el);
        popped.el.remove();
      }

      for (let i = 0; i < totalHearts; i++) {
        const node = this.heartPool[i]!;
        const rem = safeHp - i * 2;
        const nextState: HeartVisualState =
          rem >= 2 ? "full" : rem === 1 ? "half" : "empty";
        if (node.state !== nextState) {
          node.state = nextState;
          node.el.dataset.state = nextState;
          const col = nextState === "full" ? 0 : nextState === "half" ? 1 : 2;
          applySpriteSlice(node.el, UI_SPRITE_SHEETS.hearts, col, 0);
          node.fallbackEl.textContent =
            nextState === "full" ? "♥" : nextState === "half" ? "◐" : "♡";
        }
      }
    }

    const safeArmor = Math.max(0, Math.floor(snapshot.armor));
    if (safeArmor !== this.lastArmor) {
      this.lastArmor = safeArmor;
      this.armorGroupEl.dataset.empty = safeArmor === 0 ? "true" : "false";
      const visibleCount = Math.min(safeArmor, MAX_VISIBLE_ARMOR_ICONS);

      while (this.armorPool.length < visibleCount) {
        const el = this.doc.createElement("span");
        el.className = this.heartsLoaded
          ? "rg-spr rg-armor-icon rg-spr-loaded"
          : "rg-spr rg-armor-icon";
        applySpriteSlice(el, UI_SPRITE_SHEETS.hearts, 3, 0);
        const fallback = this.doc.createElement("span");
        fallback.className = "rg-spr-fallback";
        fallback.textContent = "罡";
        el.appendChild(fallback);
        this.armorIconEls.add(el);
        this.armorGroupEl.insertBefore(el, this.armorOverflowEl);
        this.armorPool.push(el);
      }
      while (this.armorPool.length > visibleCount) {
        const popped = this.armorPool.pop()!;
        this.armorIconEls.delete(popped);
        popped.remove();
      }

      this.armorOverflowEl.textContent =
        safeArmor > MAX_VISIBLE_ARMOR_ICONS
          ? `+${safeArmor - MAX_VISIBLE_ARMOR_ICONS}`
          : "";
    }

    const safeBlanks = Math.max(0, Math.floor(snapshot.blanks));
    if (safeBlanks !== this.lastBlanks) {
      this.lastBlanks = safeBlanks;
      this.blanksValEl.textContent = String(safeBlanks);
    }

    const safeKeys = Math.max(0, Math.floor(snapshot.keys));
    if (safeKeys !== this.lastKeys) {
      this.lastKeys = safeKeys;
      this.keysValEl.textContent = String(safeKeys);
    }

    const safeCoins = Math.max(0, Math.floor(snapshot.coins));
    if (safeCoins !== this.lastCoins) {
      this.lastCoins = safeCoins;
      this.coinsValEl.textContent = String(safeCoins);
    }

    const rawCurse =
      typeof snapshot.curseLevel === "number" && Number.isFinite(snapshot.curseLevel)
        ? Math.max(0, Math.round(snapshot.curseLevel * 10) / 10)
        : 0;
    if (rawCurse !== this.lastCurseLevel) {
      this.lastCurseLevel = rawCurse;
      const visible = rawCurse > 0;
      this.curseBadgeEl.dataset.visible = visible ? "true" : "false";
      if (visible) {
        const formatted = formatCurseValue(rawCurse);
        this.curseValEl.textContent = formatted;
        this.curseBadgeEl.title = `心魔煞气 ${formatted} 层：煞气越高，秘境越易现出煞化妖傀`;
      } else {
        this.curseValEl.textContent = "0";
        this.curseBadgeEl.title = "";
      }
    }
  }

  private updateCultivation(
    cultivation: CultivationProgressSnapshot | null,
  ): void {
    const visible = cultivation !== null;
    if (visible !== this.lastCultVisible) {
      this.lastCultVisible = visible;
      this.cultivationBlockEl.dataset.visible = visible ? "true" : "false";
    }

    if (!cultivation) {
      this.updateAcquiredArts([]);
      return;
    }

    if (
      cultivation.realmId !== this.lastCultRealmId ||
      cultivation.realmName !== this.lastCultRealmName ||
      cultivation.level !== this.lastCultLevel
    ) {
      this.lastCultRealmId = cultivation.realmId;
      this.lastCultRealmName = cultivation.realmName;
      this.lastCultLevel = cultivation.level;

      const realmMeta = CULTIVATION_REALM_META[cultivation.realmId];
      const realmLabel =
        cultivation.realmName.trim().length > 0
          ? cultivation.realmName.trim()
          : realmMeta.label;
      this.cultRealmGlyphEl.textContent = realmMeta.glyph;
      this.cultRealmNameEl.textContent = `${realmLabel}境`;
      this.cultRealmBadgeEl.style.setProperty("--rg-realm-accent", realmMeta.accentColor);
      this.cultRealmBadgeEl.style.setProperty("--rg-realm-bg", realmMeta.badgeBg);
    }

    const safeExp = Math.max(0, Math.floor(Number.isFinite(cultivation.exp) ? cultivation.exp : 0));
    const safeNext = Math.max(
      0,
      Math.floor(Number.isFinite(cultivation.nextLevelExp) ? cultivation.nextLevelExp : 0),
    );
    const isMax = Boolean(cultivation.isMaxRealm);

    if (
      safeExp !== this.lastCultExp ||
      safeNext !== this.lastCultNextExp ||
      isMax !== this.lastCultMaxRealm
    ) {
      this.lastCultExp = safeExp;
      this.lastCultNextExp = safeNext;
      this.lastCultMaxRealm = isMax;
      this.cultivationBlockEl.dataset.maxRealm = isMax ? "true" : "false";

      const pct = isMax
        ? 100
        : safeNext > 0
          ? Math.round(clamp01(safeExp / safeNext) * 1000) / 10
          : 0;
      this.cultBarFillEl.style.width = `${pct}%`;
      this.cultExpTextEl.textContent = isMax
        ? `${this.cultRealmNameEl.textContent} · 圆满`
        : `${safeExp} / ${safeNext}`;
    }

    this.updateAcquiredArts(cultivation.acquiredArts);
  }

  private updateAcquiredArts(
    arts: ReadonlyArray<AcquiredCultivationArtSnapshot>,
  ): void {
    const isEmpty = arts.length === 0;
    if (isEmpty !== this.lastCultArtsEmpty) {
      this.lastCultArtsEmpty = isEmpty;
      this.acquiredArtsStripEl.dataset.empty = isEmpty ? "true" : "false";
    }

    while (this.acquiredArtPool.length < arts.length) {
      const badgeEl = this.doc.createElement("div");
      badgeEl.className = "rg-art-badge";

      const iconEl = this.doc.createElement("span");
      iconEl.className = "rg-spr rg-art-icon";

      const fallbackEl = this.doc.createElement("span");
      fallbackEl.className = "rg-spr-fallback";
      fallbackEl.textContent = "诀";
      iconEl.appendChild(fallbackEl);

      const stackEl = this.doc.createElement("span");
      stackEl.className = "rg-art-stack";
      stackEl.dataset.visible = "false";

      badgeEl.append(iconEl, stackEl);
      this.acquiredArtsStripEl.appendChild(badgeEl);

      this.acquiredArtPool.push({
        badgeEl,
        iconEl,
        fallbackEl,
        stackEl,
        unwatchIcon: null,
        id: "",
        name: "",
        element: null,
        stacks: -1,
        spriteKey: "",
      });
    }

    while (this.acquiredArtPool.length > arts.length) {
      const popped = this.acquiredArtPool.pop()!;
      if (popped.unwatchIcon) {
        popped.unwatchIcon();
        popped.unwatchIcon = null;
      }
      popped.badgeEl.remove();
    }

    for (let i = 0; i < arts.length; i++) {
      const art = arts[i]!;
      const node = this.acquiredArtPool[i]!;

      if (art.id !== node.id) {
        node.id = art.id;
        node.badgeEl.dataset.artId = art.id;
      }

      if (art.element !== node.element) {
        node.element = art.element;
        const theme = WUXING_THEMES[art.element];
        node.badgeEl.style.setProperty("--rg-el-outline", theme.outlineColor);
        node.badgeEl.style.setProperty("--rg-el-dark", theme.darkColor);
      }

      const safeStacks = Math.max(1, Math.floor(art.stacks));
      if (art.name !== node.name || safeStacks !== node.stacks) {
        node.name = art.name;
        node.stacks = safeStacks;
        node.fallbackEl.textContent = art.name.length > 0 ? art.name.slice(0, 1) : "诀";
        const tooltip =
          safeStacks > 1 ? `${art.name}（×${safeStacks} 层）` : `${art.name}（1 层）`;
        node.badgeEl.title = tooltip;
        node.badgeEl.setAttribute("aria-label", tooltip);
        node.stackEl.dataset.visible = safeStacks > 1 ? "true" : "false";
        node.stackEl.textContent = safeStacks > 1 ? `×${safeStacks}` : "";
      }

      const spriteKey = `${art.id}|${art.spriteId}`;
      if (spriteKey !== node.spriteKey) {
        node.spriteKey = spriteKey;
        if (node.unwatchIcon) {
          node.unwatchIcon();
          node.unwatchIcon = null;
        }
        node.iconEl.classList.remove("rg-spr-loaded");
        const slice = resolveCultivationArtIcon(art.id, art.spriteId);
        if (slice) {
          applySpriteSlice(node.iconEl, slice.sheet, slice.col, slice.row);
          node.unwatchIcon = this.preloader.watch(slice.sheet.relativePath, (ok) => {
            if (ok && node.spriteKey === spriteKey && !this.unmounted) {
              node.iconEl.classList.add("rg-spr-loaded");
            }
          });
        } else {
          node.iconEl.style.backgroundImage = "";
        }
      }
    }
  }

  private updateSynergies(
    synergies: ReadonlyArray<SynergyBadgeSnapshot>,
  ): void {
    const isEmpty = synergies.length === 0;
    if (isEmpty !== this.lastSynergiesEmpty) {
      this.lastSynergiesEmpty = isEmpty;
      this.synergiesStripEl.dataset.empty = isEmpty ? "true" : "false";
    }

    while (this.synergyPool.length < synergies.length) {
      const badgeEl = this.doc.createElement("div");
      badgeEl.className = "rg-synergy-badge";

      const dotsEl = this.doc.createElement("span");
      dotsEl.className = "rg-synergy-dots";

      const nameEl = this.doc.createElement("span");
      nameEl.className = "rg-synergy-name";

      badgeEl.append(dotsEl, nameEl);
      this.synergiesStripEl.appendChild(badgeEl);

      this.synergyPool.push({
        badgeEl,
        dotsEl,
        nameEl,
        id: "",
        name: "",
        description: "",
        elementsKey: "",
      });
    }

    while (this.synergyPool.length > synergies.length) {
      const popped = this.synergyPool.pop()!;
      popped.badgeEl.remove();
    }

    for (let i = 0; i < synergies.length; i++) {
      const syn = synergies[i]!;
      const node = this.synergyPool[i]!;

      if (syn.id !== node.id) {
        node.id = syn.id;
        node.badgeEl.dataset.synergyId = syn.id;
      }

      const nameChanged = syn.name !== node.name;
      if (nameChanged) {
        node.name = syn.name;
        node.nameEl.textContent = syn.name;
      }

      if (syn.description !== node.description || nameChanged) {
        node.description = syn.description;
        node.badgeEl.title = syn.description
          ? `${syn.name}：${syn.description}`
          : syn.name;
        node.badgeEl.setAttribute("aria-label", node.badgeEl.title);
      }

      const elementsKey = syn.elements.join(",");
      if (elementsKey !== node.elementsKey) {
        node.elementsKey = elementsKey;
        const primaryEl: WuXingElement = syn.elements[0] ?? "none";
        const secondaryEl: WuXingElement = syn.elements[1] ?? primaryEl;
        const primaryTheme = WUXING_THEMES[primaryEl];
        const secondaryTheme = WUXING_THEMES[secondaryEl];
        node.badgeEl.style.setProperty("--rg-syn-c1", primaryTheme.outlineColor);
        node.badgeEl.style.setProperty("--rg-syn-c2", secondaryTheme.outlineColor);
        node.badgeEl.style.setProperty("--rg-syn-dark", primaryTheme.darkColor);

        node.dotsEl.replaceChildren();
        const displayEls = syn.elements.length > 0 ? syn.elements : (["none"] as const);
        for (const el of displayEls) {
          const theme = WUXING_THEMES[el];
          const dot = this.doc.createElement("span");
          dot.className = "rg-synergy-dot";
          dot.style.backgroundColor = theme.outlineColor;
          dot.textContent = theme.shortLabel;
          node.dotsEl.appendChild(dot);
        }
      }
    }
  }

  private updateActiveItem(activeItem: ActiveItemSnapshot | null): void {
    const present = activeItem !== null;
    if (present !== this.lastActivePresent) {
      this.lastActivePresent = present;
      this.activePanelEl.dataset.empty = present ? "false" : "true";
    }
    if (!activeItem) {
      return;
    }

    if (activeItem.name !== this.lastActiveName || activeItem.id !== this.lastActiveId) {
      this.lastActiveId = activeItem.id;
      this.lastActiveName = activeItem.name;
      this.activeNameEl.textContent = activeItem.name;
      this.activeIconFallbackEl.textContent =
        activeItem.name.length > 0 ? activeItem.name.slice(0, 1) : "宝";
    }

    if (activeItem.spriteId !== this.lastActiveSpriteId) {
      this.lastActiveSpriteId = activeItem.spriteId;
      if (this.unwatchActiveSprite) {
        this.unwatchActiveSprite();
        this.unwatchActiveSprite = null;
      }
      this.activeIconEl.classList.remove("rg-spr-loaded");
      const desc = resolveSpriteDescriptor(activeItem.spriteId, "item");
      if (desc) {
        applySpriteSlice(this.activeIconEl, desc, 0, 0);
        this.unwatchActiveSprite = this.preloader.watch(desc.relativePath, (ok) => {
          if (ok && this.lastActiveSpriteId === activeItem.spriteId) {
            this.activeIconEl.classList.add("rg-spr-loaded");
          }
        });
      } else {
        this.activeIconEl.style.backgroundImage = "";
      }
    }

    const cdPct = Math.round(clamp01(activeItem.cooldownProgress01) * 100);
    if (activeItem.ready !== this.lastActiveReady || cdPct !== this.lastActiveCdPct) {
      this.lastActiveReady = activeItem.ready;
      this.lastActiveCdPct = cdPct;
      this.activePanelEl.dataset.ready = activeItem.ready ? "true" : "false";
      this.activeCdFillEl.style.width = `${activeItem.ready ? 100 : cdPct}%`;
      this.activeStatusEl.textContent = activeItem.ready ? "已就绪" : `${cdPct}%`;
    }
  }

  private updateActivePet(pet: ActivePetHudSnapshot | null): void {
    const visible = pet !== null;
    if (visible !== this.lastPetVisible) {
      this.lastPetVisible = visible;
      this.petPanelEl.dataset.visible = visible ? "true" : "false";
    }
    if (!pet) {
      return;
    }

    if (pet.id !== this.lastPetId) {
      this.lastPetId = pet.id;
      this.petPanelEl.dataset.petId = pet.id;
    }

    if (pet.name !== this.lastPetName) {
      this.lastPetName = pet.name;
      this.petNameEl.textContent = pet.name;
      this.petAvatarFallbackEl.textContent =
        pet.name.length > 0 ? pet.name.slice(0, 1) : "宠";
    }

    if (pet.element !== this.lastPetElement) {
      this.lastPetElement = pet.element;
      const theme = WUXING_THEMES[pet.element];
      this.petPanelEl.dataset.element = pet.element;
      this.petPanelEl.style.setProperty("--rg-el-outline", theme.outlineColor);
      this.petPanelEl.style.setProperty("--rg-el-dark", theme.darkColor);
    }

    if (pet.stage !== this.lastPetStage || pet.stageName !== this.lastPetStageName) {
      this.lastPetStage = pet.stage;
      this.lastPetStageName = pet.stageName;
      const stageMeta = PET_STAGE_META[pet.stage];
      this.petPanelEl.dataset.stage = String(pet.stage);
      this.petStageBadgeEl.style.setProperty("--rg-pet-stage-border", stageMeta.borderColor);
      this.petStageBadgeEl.style.setProperty("--rg-pet-stage-bg", stageMeta.badgeBg);
      this.petStageBadgeEl.style.setProperty("--rg-pet-stage-text", stageMeta.textColor);
      const cleanStageName = pet.stageName.trim();
      this.petStageBadgeEl.textContent =
        cleanStageName.length > 0 && cleanStageName !== stageMeta.tierLabel
          ? `${stageMeta.tierLabel} · ${cleanStageName}`
          : stageMeta.tierLabel;
    }

    // Switch pet avatar sprite row dynamically with evolution stage (1 -> row 0, 2 -> row 1, 3 -> row 2)
    const spriteKey = `${pet.spriteId}|${pet.stage}`;
    if (spriteKey !== this.lastPetSpriteKey) {
      this.lastPetSpriteKey = spriteKey;
      if (this.unwatchPetSprite) {
        this.unwatchPetSprite();
        this.unwatchPetSprite = null;
      }
      this.petAvatarEl.classList.remove("rg-spr-loaded");
      const slice = resolvePetSprite(pet.spriteId || `spr_${pet.id}`, pet.stage);
      if (slice) {
        applySpriteSlice(this.petAvatarEl, slice.sheet, slice.col, slice.row);
        this.unwatchPetSprite = this.preloader.watch(slice.sheet.relativePath, (ok) => {
          if (ok && this.lastPetSpriteKey === spriteKey && !this.unmounted) {
            this.petAvatarEl.classList.add("rg-spr-loaded");
          }
        });
      } else {
        this.petAvatarEl.style.backgroundImage = "";
      }
    }

    const safeExp = Math.max(0, Math.floor(Number.isFinite(pet.exp) ? pet.exp : 0));
    const safeNext = Math.max(
      0,
      Math.floor(Number.isFinite(pet.nextStageExp) ? pet.nextStageExp : 0),
    );
    const isMax = Boolean(pet.isMaxStage);
    if (
      safeExp !== this.lastPetExp ||
      safeNext !== this.lastPetNextExp ||
      isMax !== this.lastPetIsMax
    ) {
      this.lastPetExp = safeExp;
      this.lastPetNextExp = safeNext;
      this.lastPetIsMax = isMax;
      this.petPanelEl.dataset.maxStage = isMax ? "true" : "false";
      const expPct = isMax
        ? 100
        : safeNext > 0
          ? Math.round(clamp01(safeExp / safeNext) * 100)
          : 0;
      this.petExpFillEl.style.width = `${expPct}%`;
      this.petExpTextEl.textContent = isMax ? "圣兽圆满" : `${safeExp}/${safeNext}`;
    }

    const cdPct = Math.round(clamp01(pet.abilityCooldown01) * 100);
    if (cdPct !== this.lastPetCdPct) {
      this.lastPetCdPct = cdPct;
      const ready = cdPct >= 100;
      this.petPanelEl.dataset.ready = ready ? "true" : "false";
      this.petCdFillEl.style.width = `${cdPct}%`;
      this.petCdTextEl.textContent = ready ? "特技就绪" : `${cdPct}%`;
    }

    const synergy = Boolean(pet.synergyActive);
    if (synergy !== this.lastPetSynergy) {
      this.lastPetSynergy = synergy;
      this.petPanelEl.dataset.synergy = synergy ? "true" : "false";
      this.petSynergyBadgeEl.dataset.active = synergy ? "true" : "false";
      this.petSynergyBadgeEl.textContent = synergy ? "羁绊共鸣" : "";
    }
  }

  private updateReactions(
    reactions: ReadonlyArray<ReactionBadgeSnapshot>,
  ): void {
    const isEmpty = reactions.length === 0;
    const prevEmpty = this.reactionsListEl.dataset.empty === "true";
    if (isEmpty !== prevEmpty) {
      this.reactionsListEl.dataset.empty = isEmpty ? "true" : "false";
    }

    while (this.reactionPool.length < reactions.length) {
      const rootEl = this.doc.createElement("div");
      rootEl.className = "rg-reaction-badge";

      const topEl = this.doc.createElement("div");
      topEl.className = "rg-reaction-top";

      const leftEl = this.doc.createElement("div");
      leftEl.className = "rg-reaction-left";

      const glyphEl = this.doc.createElement("span");
      glyphEl.className = "rg-reaction-glyph";

      const nameEl = this.doc.createElement("span");
      nameEl.className = "rg-reaction-name";

      const pairEl = this.doc.createElement("span");
      pairEl.className = "rg-reaction-pair";

      leftEl.append(glyphEl, nameEl, pairEl);

      const timeEl = this.doc.createElement("span");
      timeEl.className = "rg-reaction-time";

      topEl.append(leftEl, timeEl);

      const barTrack = this.doc.createElement("div");
      barTrack.className = "rg-reaction-bar-track";

      const barFillEl = this.doc.createElement("div");
      barFillEl.className = "rg-reaction-bar-fill";
      barTrack.appendChild(barFillEl);

      rootEl.append(topEl, barTrack);
      this.reactionsListEl.appendChild(rootEl);

      this.reactionPool.push({
        rootEl,
        glyphEl,
        nameEl,
        pairEl,
        timeEl,
        barFillEl,
        id: "",
        name: "",
        timeText: "",
        barPct: -1,
      });
    }

    while (this.reactionPool.length > reactions.length) {
      const popped = this.reactionPool.pop()!;
      popped.rootEl.remove();
    }

    for (let i = 0; i < reactions.length; i++) {
      const item = reactions[i]!;
      const node = this.reactionPool[i]!;

      if (item.id !== node.id || item.name !== node.name) {
        node.id = item.id;
        node.name = item.name;
        const visual = resolveReactionVisual(item.id, item.name);
        node.rootEl.style.setProperty("--rg-react-color", visual.color);
        node.rootEl.style.setProperty("--rg-react-dark", visual.darkColor);
        node.glyphEl.textContent = visual.glyph;
        node.nameEl.textContent = item.name;
        node.pairEl.textContent = visual.pairLabel;
      }

      const safeRem = Math.max(0, item.remainingMs);
      const safeDur = Math.max(1, item.durationMs);
      const ratioPct = Math.round(clamp01(safeRem / safeDur) * 100);
      const timeText = `${(safeRem / 1000).toFixed(1)}s`;

      if (timeText !== node.timeText) {
        node.timeText = timeText;
        node.timeEl.textContent = timeText;
      }
      if (ratioPct !== node.barPct) {
        node.barPct = ratioPct;
        node.barFillEl.style.width = `${ratioPct}%`;
      }
    }
  }

  private updateWeapons(weapons: ReadonlyArray<WeaponSlotSnapshot>): void {
    while (this.weaponPool.length < weapons.length) {
      const slotIndex = this.weaponPool.length;
      const node = this.createWeaponSlotNode(slotIndex);
      this.weaponsBarEl.appendChild(node.buttonEl);
      this.weaponPool.push(node);
    }

    while (this.weaponPool.length > weapons.length) {
      const popped = this.weaponPool.pop()!;
      popped.buttonEl.removeEventListener("click", popped.onClick);
      if (popped.unwatchThumb) {
        popped.unwatchThumb();
        popped.unwatchThumb = null;
      }
      this.wuxingIconEls.delete(popped.elIconEl);
      this.forgeOrbIconEls.delete(popped.infusedIconEl);
      popped.buttonEl.remove();
    }

    for (let i = 0; i < weapons.length; i++) {
      const w = weapons[i]!;
      const node = this.weaponPool[i]!;

      if (w.isActive !== node.isActive) {
        node.isActive = w.isActive;
        node.buttonEl.dataset.active = w.isActive ? "true" : "false";
        node.buttonEl.setAttribute("aria-pressed", w.isActive ? "true" : "false");
      }

      if (w.element !== node.element) {
        node.element = w.element;
        const theme = WUXING_THEMES[w.element];
        node.buttonEl.style.setProperty("--rg-el-outline", theme.outlineColor);
        node.buttonEl.style.setProperty("--rg-el-core", theme.coreColor);
        node.buttonEl.style.setProperty("--rg-el-dark", theme.darkColor);
        node.elLabelEl.textContent = theme.shortLabel;
        this.applyWuXingIcon(node.elIconEl, node.elFallbackEl, w.element);
      }

      const infused: WuXingElement | null =
        w.infusedElement && w.infusedElement !== "none" ? w.infusedElement : null;
      if (infused !== node.infusedElement) {
        node.infusedElement = infused;
        if (infused) {
          const infusedTheme = WUXING_THEMES[infused];
          const orbCol = ELEMENT_TO_ORB_COL[infused];
          node.infusedBadgeEl.dataset.visible = "true";
          node.infusedBadgeEl.style.setProperty("--rg-infused-outline", infusedTheme.outlineColor);
          node.infusedBadgeEl.style.setProperty("--rg-infused-dark", infusedTheme.darkColor);
          node.infusedBadgeEl.title = `已灌注副灵珠：${infusedTheme.label}`;
          node.infusedFallbackEl.textContent = infusedTheme.shortLabel;
          if (orbCol !== null) {
            node.infusedIconEl.dataset.hasSprite = "true";
            applySpriteSlice(
              node.infusedIconEl,
              UI_SPRITE_SHEETS.forgeAndAnomalies,
              orbCol,
              0,
            );
            if (this.forgeSheetLoaded) {
              node.infusedIconEl.classList.add("rg-spr-loaded");
            } else {
              node.infusedIconEl.classList.remove("rg-spr-loaded");
            }
          }
        } else {
          node.infusedBadgeEl.dataset.visible = "false";
          node.infusedBadgeEl.title = "";
          node.infusedIconEl.dataset.hasSprite = "false";
          node.infusedIconEl.style.backgroundImage = "";
          node.infusedIconEl.classList.remove("rg-spr-loaded");
        }
      }

      const safeAffixCount =
        typeof w.affixCount === "number" && Number.isFinite(w.affixCount)
          ? Math.max(0, Math.floor(w.affixCount))
          : 0;
      if (safeAffixCount !== node.affixCount) {
        node.affixCount = safeAffixCount;
        const hasAffixes = safeAffixCount > 0;
        node.affixBadgeEl.dataset.visible = hasAffixes ? "true" : "false";
        node.affixBadgeEl.textContent = hasAffixes ? `+${safeAffixCount}` : "";
        node.affixBadgeEl.title = hasAffixes
          ? `已铭刻 ${safeAffixCount} 层淬炼词条`
          : "";
      }

      if (w.name !== node.name || w.id !== node.id) {
        node.id = w.id;
        node.name = w.name;
        node.nameEl.textContent = w.name;
        node.buttonEl.title = `[${i + 1}] ${w.name}`;
      }

      if (w.artifactForm !== node.artifactForm) {
        node.artifactForm = w.artifactForm;
        const formMeta = ARTIFACT_FORM_META[w.artifactForm];
        node.thumbFallbackEl.textContent = formMeta.label;
      }

      if (w.spriteId !== node.spriteId) {
        node.spriteId = w.spriteId;
        if (node.unwatchThumb) {
          node.unwatchThumb();
          node.unwatchThumb = null;
        }
        node.thumbEl.classList.remove("rg-spr-loaded");
        const desc = resolveSpriteDescriptor(w.spriteId, "weapon");
        if (desc) {
          // Preserve crisp 2x integer pixel scale inside the 36px weapon art box
          const scale = 2;
          node.thumbEl.style.width = `${desc.frameWidthPx * scale}px`;
          node.thumbEl.style.height = `${desc.frameHeightPx * scale}px`;
          applySpriteSlice(node.thumbEl, desc, 0, 0);
          node.unwatchThumb = this.preloader.watch(desc.relativePath, (ok) => {
            if (ok && node.spriteId === w.spriteId) {
              node.thumbEl.classList.add("rg-spr-loaded");
            }
          });
        } else {
          node.thumbEl.style.backgroundImage = "";
        }
      }

      const magText = `${w.magAmmo}/${w.magSize}`;
      const lowMag = w.magSize > 0 && w.magAmmo <= Math.ceil(w.magSize * 0.25);
      if (magText !== node.magText) {
        node.magText = magText;
        node.magEl.textContent = magText;
      }
      if (lowMag !== node.lowMag) {
        node.lowMag = lowMag;
        node.magEl.dataset.low = lowMag ? "true" : "false";
      }

      const reserveText = w.infiniteAmmo ? "∞" : String(Math.max(0, w.reserveAmmo));
      if (reserveText !== node.reserveText || w.infiniteAmmo !== node.infiniteAmmo) {
        node.reserveText = reserveText;
        node.infiniteAmmo = w.infiniteAmmo;
        node.reserveEl.textContent = reserveText;
        node.reserveEl.dataset.infinite = w.infiniteAmmo ? "true" : "false";
      }

      const reloadPct = w.isReloading
        ? Math.round(clamp01(w.reloadProgress01) * 100)
        : 0;
      if (w.isReloading !== node.isReloading) {
        node.isReloading = w.isReloading;
        node.buttonEl.dataset.reloading = w.isReloading ? "true" : "false";
      }
      if (reloadPct !== node.reloadPct) {
        node.reloadPct = reloadPct;
        node.reloadFillEl.style.width = `${reloadPct}%`;
      }
    }
  }

  private createWeaponSlotNode(slotIndex: number): WeaponSlotNode {
    const buttonEl = this.doc.createElement("button");
    buttonEl.type = "button";
    buttonEl.className = "rg-weapon-slot";
    buttonEl.dataset.active = "false";
    buttonEl.dataset.reloading = "false";

    const topEl = this.doc.createElement("div");
    topEl.className = "rg-weapon-top";

    const keyEl = this.doc.createElement("span");
    keyEl.className = "rg-weapon-key";
    keyEl.textContent = String(slotIndex + 1);

    const elChip = this.doc.createElement("span");
    elChip.className = "rg-weapon-el-chip";

    const elIconEl = this.doc.createElement("span");
    elIconEl.className = "rg-spr rg-weapon-el-icon";
    const elFallbackEl = this.doc.createElement("span");
    elFallbackEl.className = "rg-spr-fallback";
    elIconEl.appendChild(elFallbackEl);
    this.wuxingIconEls.add(elIconEl);

    const elLabelEl = this.doc.createElement("span");
    elLabelEl.className = "rg-weapon-el-label";

    elChip.append(elIconEl, elLabelEl);

    const forgeBadgesEl = this.doc.createElement("span");
    forgeBadgesEl.className = "rg-weapon-forge-badges";

    const infusedBadgeEl = this.doc.createElement("span");
    infusedBadgeEl.className = "rg-weapon-infused-badge";
    infusedBadgeEl.dataset.visible = "false";

    const infusedIconEl = this.doc.createElement("span");
    infusedIconEl.className = "rg-spr rg-weapon-infused-icon";
    const infusedFallbackEl = this.doc.createElement("span");
    infusedFallbackEl.className = "rg-spr-fallback";
    infusedIconEl.appendChild(infusedFallbackEl);
    this.forgeOrbIconEls.add(infusedIconEl);
    infusedBadgeEl.appendChild(infusedIconEl);

    const affixBadgeEl = this.doc.createElement("span");
    affixBadgeEl.className = "rg-weapon-affix-badge";
    affixBadgeEl.dataset.visible = "false";

    forgeBadgesEl.append(infusedBadgeEl, affixBadgeEl);
    topEl.append(keyEl, forgeBadgesEl, elChip);

    const artBox = this.doc.createElement("div");
    artBox.className = "rg-weapon-art-box";

    const thumbEl = this.doc.createElement("span");
    thumbEl.className = "rg-spr rg-weapon-thumb";
    const thumbFallbackEl = this.doc.createElement("span");
    thumbFallbackEl.className = "rg-spr-fallback";
    thumbEl.appendChild(thumbFallbackEl);
    artBox.appendChild(thumbEl);

    const nameEl = this.doc.createElement("div");
    nameEl.className = "rg-weapon-name";

    const ammoRow = this.doc.createElement("div");
    ammoRow.className = "rg-weapon-ammo-row";

    const magEl = this.doc.createElement("span");
    magEl.className = "rg-weapon-mag";

    const reserveEl = this.doc.createElement("span");
    reserveEl.className = "rg-weapon-reserve";

    ammoRow.append(magEl, reserveEl);

    const reloadTrack = this.doc.createElement("div");
    reloadTrack.className = "rg-weapon-reload-track";

    const reloadFillEl = this.doc.createElement("div");
    reloadFillEl.className = "rg-weapon-reload-fill";
    reloadTrack.appendChild(reloadFillEl);

    buttonEl.append(topEl, artBox, nameEl, ammoRow, reloadTrack);

    const onClick = (): void => {
      this.callbacks.onSelectWeapon(slotIndex);
    };
    buttonEl.addEventListener("click", onClick);

    return {
      buttonEl,
      keyEl,
      elIconEl,
      elFallbackEl,
      elLabelEl,
      infusedBadgeEl,
      infusedIconEl,
      infusedFallbackEl,
      affixBadgeEl,
      thumbEl,
      thumbFallbackEl,
      nameEl,
      magEl,
      reserveEl,
      reloadFillEl,
      onClick,
      unwatchThumb: null,
      slotIndex,
      id: "",
      name: "",
      element: null,
      infusedElement: undefined,
      affixCount: -1,
      artifactForm: "",
      spriteId: "",
      magText: "",
      lowMag: false,
      reserveText: "",
      infiniteAmmo: null,
      isReloading: null,
      reloadPct: -1,
      isActive: null,
    };
  }

  private updateTopRightHeader(snapshot: HudStateSnapshot): void {
    const { floor, roomsCleared, totalRooms } = snapshot.runStats;
    const totalFloors = snapshot.totalFloors;
    const floorName = snapshot.floorName;
    const runMode = snapshot.runMode;
    const isSecretFloor = Boolean(snapshot.isSecretFloor);
    const chaosRiftAvailable = Boolean(snapshot.chaosRiftAvailable);
    const runModeChanged = runMode !== this.lastTopRunMode;
    const secretChanged = isSecretFloor !== this.lastTopIsSecretFloor;

    if (secretChanged) {
      this.lastTopIsSecretFloor = isSecretFloor;
      const secretFlag = isSecretFloor ? "true" : "false";
      this.rootWrapper.dataset.secretFloor = secretFlag;
      this.floorPillEl.dataset.secretFloor = secretFlag;
    }

    if (chaosRiftAvailable !== this.lastChaosRiftAvailable) {
      this.lastChaosRiftAvailable = chaosRiftAvailable;
      this.chaosRiftBadgeEl.dataset.visible = chaosRiftAvailable ? "true" : "false";
    }

    if (
      floor !== this.lastTopFloor ||
      totalFloors !== this.lastTopTotalFloors ||
      floorName !== this.lastTopFloorName ||
      runModeChanged ||
      secretChanged
    ) {
      this.lastTopFloor = floor;
      this.lastTopTotalFloors = totalFloors;
      this.lastTopFloorName = floorName;
      this.lastTopRunMode = runMode;
      this.rootWrapper.dataset.runMode = runMode ?? "standard";
      this.floorLabelEl.textContent = formatFloorHeaderLabel(
        floor,
        totalFloors,
        floorName,
        runMode,
        isSecretFloor,
      );
    }
    if (
      runModeChanged ||
      roomsCleared !== this.lastTopRoomsCleared ||
      totalRooms !== this.lastTopTotalRooms
    ) {
      this.lastTopRoomsCleared = roomsCleared;
      this.lastTopTotalRooms = totalRooms;
      this.floorRoomsEl.textContent =
        runMode === "training" ? "木桩靶场" : `${roomsCleared}/${totalRooms}`;
    }
  }

  private updateAnomalies(anomalies: ReadonlyArray<TowerAnomalySnapshot>): void {
    const isEmpty = anomalies.length === 0;
    if (isEmpty !== this.lastAnomaliesEmpty) {
      this.lastAnomaliesEmpty = isEmpty;
      this.anomaliesStripEl.dataset.empty = isEmpty ? "true" : "false";
    }

    while (this.anomalyPool.length < anomalies.length) {
      const badgeEl = this.doc.createElement("div");
      badgeEl.className = "rg-anomaly-badge";

      const iconEl = this.doc.createElement("span");
      iconEl.className = "rg-spr rg-anomaly-icon";
      const fallbackEl = this.doc.createElement("span");
      fallbackEl.className = "rg-spr-fallback";
      fallbackEl.textContent = "劫";
      iconEl.appendChild(fallbackEl);

      const nameEl = this.doc.createElement("span");
      nameEl.className = "rg-anomaly-name";

      badgeEl.append(iconEl, nameEl);
      this.anomaliesStripEl.appendChild(badgeEl);

      this.anomalyPool.push({
        badgeEl,
        iconEl,
        fallbackEl,
        nameEl,
        unwatchIcon: null,
        id: "",
        name: "",
        description: "",
        severity: null,
        spriteKey: "",
      });
    }

    while (this.anomalyPool.length > anomalies.length) {
      const popped = this.anomalyPool.pop()!;
      if (popped.unwatchIcon) {
        popped.unwatchIcon();
        popped.unwatchIcon = null;
      }
      popped.badgeEl.remove();
    }

    for (let i = 0; i < anomalies.length; i++) {
      const anom = anomalies[i]!;
      const node = this.anomalyPool[i]!;

      if (anom.id !== node.id) {
        node.id = anom.id;
        node.badgeEl.dataset.anomalyId = anom.id;
      }

      const sevChanged = anom.severity !== node.severity;
      if (sevChanged) {
        node.severity = anom.severity;
        const sevMeta = ANOMALY_SEVERITY_META[anom.severity];
        node.badgeEl.dataset.severity = anom.severity;
        node.badgeEl.style.setProperty("--rg-anom-border", sevMeta.borderColor);
        node.badgeEl.style.setProperty("--rg-anom-bg", sevMeta.bgColor);
        node.badgeEl.style.setProperty("--rg-anom-text", sevMeta.textColor);
        node.badgeEl.style.setProperty("--rg-anom-glow", sevMeta.glowColor);
      }

      if (anom.name !== node.name || anom.description !== node.description || sevChanged) {
        node.name = anom.name;
        node.description = anom.description;
        node.nameEl.textContent = anom.name;
        node.fallbackEl.textContent = anom.name.length > 0 ? anom.name.slice(0, 1) : "劫";
        const sevLabel = ANOMALY_SEVERITY_META[anom.severity].label;
        const tooltip = `【${sevLabel}】${anom.name}：${anom.description}`;
        node.badgeEl.title = tooltip;
        node.badgeEl.setAttribute("aria-label", tooltip);
      }

      const spriteKey = `${anom.id}|${anom.spriteId}`;
      if (spriteKey !== node.spriteKey) {
        node.spriteKey = spriteKey;
        if (node.unwatchIcon) {
          node.unwatchIcon();
          node.unwatchIcon = null;
        }
        node.iconEl.classList.remove("rg-spr-loaded");
        const slice = resolveAnomalyIcon(anom.id, anom.spriteId);
        if (slice) {
          applySpriteSlice(node.iconEl, slice.sheet, slice.col, slice.row);
          node.unwatchIcon = this.preloader.watch(slice.sheet.relativePath, (ok) => {
            if (ok && node.spriteKey === spriteKey && !this.unmounted) {
              node.iconEl.classList.add("rg-spr-loaded");
            }
          });
        } else {
          node.iconEl.style.backgroundImage = "";
        }
      }
    }
  }

  private updateGenerationLink(link: GenerationLinkSnapshot | null): void {
    const visible = link !== null && link.remainingMs > 0;
    if (visible !== this.lastGenVisible) {
      this.lastGenVisible = visible;
      this.genLinkBarEl.dataset.visible = visible ? "true" : "false";
    }
    if (!visible || !link) {
      return;
    }

    if (
      link.id !== this.lastGenId ||
      link.name !== this.lastGenName ||
      link.fromElement !== this.lastGenFrom ||
      link.toElement !== this.lastGenTo
    ) {
      this.lastGenId = link.id;
      this.lastGenName = link.name;
      this.lastGenFrom = link.fromElement;
      this.lastGenTo = link.toElement;

      const fromTheme = WUXING_THEMES[link.fromElement];
      const toTheme = WUXING_THEMES[link.toElement];
      this.genLinkBarEl.dataset.linkId = link.id;
      this.genLinkBarEl.style.setProperty("--rg-gen-from", fromTheme.outlineColor);
      this.genLinkBarEl.style.setProperty("--rg-gen-from-dark", fromTheme.darkColor);
      this.genLinkBarEl.style.setProperty("--rg-gen-to", toTheme.outlineColor);
      this.genLinkBarEl.style.setProperty("--rg-gen-to-dark", toTheme.darkColor);

      this.genFromGlyphEl.textContent = fromTheme.shortLabel;
      this.genToGlyphEl.textContent = toTheme.shortLabel;
      this.genTitleEl.textContent = `${fromTheme.shortLabel}生${toTheme.shortLabel} · ${link.name}`;
    }

    if (link.summary !== this.lastGenSummary) {
      this.lastGenSummary = link.summary;
      this.genSummaryEl.textContent = link.summary;
    }

    const safeRem = Math.max(0, link.remainingMs);
    const safeDur = Math.max(1, link.durationMs);
    const ratioPct = Math.round(clamp01(safeRem / safeDur) * 100);
    const timeText = `${(safeRem / 1000).toFixed(1)}s`;

    if (timeText !== this.lastGenTimeText) {
      this.lastGenTimeText = timeText;
      this.genTimeEl.textContent = timeText;
    }
    if (ratioPct !== this.lastGenBarPct) {
      this.lastGenBarPct = ratioPct;
      this.genFillEl.style.width = `${ratioPct}%`;
    }
  }

  private updateBoss(boss: BossHudSnapshot | null): void {
    const visible = boss !== null;
    if (visible !== this.lastBossVisible) {
      this.lastBossVisible = visible;
      this.bossPanelEl.dataset.visible = visible ? "true" : "false";
    }
    if (!boss) {
      return;
    }

    const bossIdChanged = boss.id !== this.lastBossId;
    if (bossIdChanged) {
      this.lastBossId = boss.id;
      this.bossPanelEl.dataset.bossId = boss.id;
      this.bossPanelEl.dataset.chaosBoss =
        boss.id === "boss_taichu_chaos_sovereign" ? "true" : "false";
    }

    if (boss.name !== this.lastBossName) {
      this.lastBossName = boss.name;
      this.bossNameEl.textContent = boss.name;
    }

    if (boss.element !== this.lastBossElement) {
      this.lastBossElement = boss.element;
      this.applyWuXingIcon(
        this.bossElIconEl,
        this.bossElFallbackEl,
        boss.element,
      );
    }

    const safeMaxHp = Math.max(1, boss.maxHp);
    const safeHp = Math.max(0, Math.min(safeMaxHp, boss.hp));
    if (safeHp !== this.lastBossHp || safeMaxHp !== this.lastBossMaxHp) {
      this.lastBossHp = safeHp;
      this.lastBossMaxHp = safeMaxHp;
      const pct = clamp01(safeHp / safeMaxHp) * 100;
      this.bossHpFillEl.style.width = `${pct.toFixed(2)}%`;
      this.bossHpTextEl.textContent = `${Math.ceil(safeHp)} / ${Math.ceil(safeMaxHp)}`;
    }

    const totalPhases = Math.max(1, Math.floor(boss.totalPhases));
    const phaseIndex = Math.max(0, Math.min(totalPhases - 1, Math.floor(boss.phaseIndex)));
    if (totalPhases !== this.lastBossTickCount) {
      this.lastBossTickCount = totalPhases;
      this.bossPanelEl.dataset.totalPhases = String(totalPhases);
      this.bossPhaseTicksEl.replaceChildren();
      for (let i = 1; i < totalPhases; i++) {
        const tick = this.doc.createElement("span");
        tick.className = "rg-boss-phase-tick";
        tick.style.left = `${((i / totalPhases) * 100).toFixed(2)}%`;
        this.bossPhaseTicksEl.appendChild(tick);
      }
    }
    if (
      bossIdChanged ||
      phaseIndex !== this.lastBossPhaseIndex ||
      totalPhases !== this.lastBossTotalPhases
    ) {
      this.lastBossPhaseIndex = phaseIndex;
      this.lastBossTotalPhases = totalPhases;
      this.bossPanelEl.dataset.phaseIndex = String(phaseIndex);
      this.bossPhaseTextEl.textContent = formatBossPhaseLabel(
        phaseIndex,
        totalPhases,
        boss.id,
      );

      this.bossPhasePipsEl.replaceChildren();
      for (let i = 0; i < totalPhases; i++) {
        const pip = this.doc.createElement("span");
        pip.className = "rg-boss-pip";
        pip.dataset.active = i <= phaseIndex ? "true" : "false";
        pip.dataset.current = i === phaseIndex ? "true" : "false";
        this.bossPhasePipsEl.appendChild(pip);
      }
    }

    const hasShield = boss.shieldMaxHp > 0 && boss.shieldHp > 0;
    if (hasShield !== this.lastBossShieldVisible) {
      this.lastBossShieldVisible = hasShield;
      this.bossShieldRowEl.dataset.visible = hasShield ? "true" : "false";
    }

    if (hasShield) {
      const shieldEl: WuXingElement = boss.shieldElement ?? "none";
      const shieldElChanged = shieldEl !== this.lastBossShieldElement;
      if (shieldElChanged) {
        this.lastBossShieldElement = shieldEl;
        const theme = WUXING_THEMES[shieldEl];
        this.bossShieldRowEl.dataset.element = shieldEl;
        this.bossShieldRowEl.style.setProperty("--rg-shield-outline", theme.outlineColor);
        this.bossShieldRowEl.style.setProperty("--rg-shield-dark", theme.darkColor);
        this.applyWuXingIcon(
          this.bossShieldElIconEl,
          this.bossShieldElFallbackEl,
          shieldEl,
        );
      }

      const safeShieldMax = Math.max(1, boss.shieldMaxHp);
      const safeShieldHp = Math.max(0, Math.min(safeShieldMax, boss.shieldHp));
      const shieldValueChanged =
        safeShieldHp !== this.lastBossShieldHp ||
        safeShieldMax !== this.lastBossShieldMaxHp;
      if (shieldValueChanged) {
        this.lastBossShieldHp = safeShieldHp;
        this.lastBossShieldMaxHp = safeShieldMax;
        const pct = clamp01(safeShieldHp / safeShieldMax) * 100;
        this.bossShieldFillEl.style.width = `${pct.toFixed(2)}%`;
      }
      if (shieldElChanged || shieldValueChanged) {
        const theme = WUXING_THEMES[shieldEl];
        this.bossShieldTextEl.textContent = `${theme.shortLabel}灵障 ${Math.ceil(safeShieldHp)}/${Math.ceil(safeShieldMax)}`;
      }
    }
  }

  private updateTrainingDps(training: TrainingDpsSnapshot | null): void {
    const visible = training !== null;
    if (visible !== this.lastTrainingVisible) {
      this.lastTrainingVisible = visible;
      this.trainingPanelEl.dataset.visible = visible ? "true" : "false";
    }
    if (!training) {
      return;
    }

    const curText = formatDpsMetric(training.currentDps);
    if (curText !== this.lastTrainCurrentDps) {
      this.lastTrainCurrentDps = curText;
      this.trainCurrentDpsEl.textContent = curText;
    }

    const peakText = formatDpsMetric(training.peakDps);
    if (peakText !== this.lastTrainPeakDps) {
      this.lastTrainPeakDps = peakText;
      this.trainPeakDpsEl.textContent = peakText;
    }

    const lastHitText = formatDpsMetric(training.lastHitDamage);
    if (lastHitText !== this.lastTrainLastHit) {
      this.lastTrainLastHit = lastHitText;
      this.trainLastHitEl.textContent = lastHitText;
    }

    const totalText = String(Math.max(0, Math.round(training.totalDamage)));
    if (totalText !== this.lastTrainTotalDmg) {
      this.lastTrainTotalDmg = totalText;
      this.trainTotalDmgEl.textContent = totalText;
    }

    if (training.dummyElement !== this.lastTrainDummyElement) {
      this.lastTrainDummyElement = training.dummyElement;
      const theme = WUXING_THEMES[training.dummyElement];
      this.trainDummyBadgeEl.dataset.element = training.dummyElement;
      this.trainDummyBadgeEl.style.setProperty("--rg-el-outline", theme.outlineColor);
      this.trainDummyBadgeEl.style.setProperty("--rg-el-dark", theme.darkColor);
      this.trainDummyElLabelEl.textContent = `${theme.label}木桩`;
      this.applyWuXingIcon(
        this.trainDummyElIconEl,
        this.trainDummyElFallbackEl,
        training.dummyElement,
      );
    }

    this.syncTrainingWeapons(training.availableWeapons);
  }

  private syncTrainingWeapons(weapons: ReadonlyArray<TrainingWeaponOption>): void {
    while (this.trainWeaponPool.length < weapons.length) {
      const node = this.createTrainingWeaponNode();
      this.trainWeaponsStripEl.appendChild(node.buttonEl);
      this.trainWeaponPool.push(node);
    }

    while (this.trainWeaponPool.length > weapons.length) {
      const popped = this.trainWeaponPool.pop()!;
      popped.buttonEl.removeEventListener("click", popped.onClick);
      popped.buttonEl.remove();
    }

    for (let i = 0; i < weapons.length; i++) {
      const w = weapons[i]!;
      const node = this.trainWeaponPool[i]!;

      if (w.id !== node.weaponId) {
        node.weaponId = w.id;
        node.buttonEl.dataset.weaponId = w.id;
      }

      if (w.name !== node.name) {
        node.name = w.name;
        node.nameEl.textContent = w.name;
        node.buttonEl.title = `切换试用：${w.name}`;
      }

      if (w.element !== node.element) {
        node.element = w.element;
        const theme = WUXING_THEMES[w.element];
        node.buttonEl.style.setProperty("--rg-el-outline", theme.outlineColor);
        node.buttonEl.style.setProperty("--rg-el-dark", theme.darkColor);
        node.dotEl.textContent = theme.shortLabel;
      }

      if (w.active !== node.active) {
        node.active = w.active;
        node.buttonEl.dataset.active = w.active ? "true" : "false";
        node.buttonEl.setAttribute("aria-pressed", w.active ? "true" : "false");
      }
    }
  }

  private createTrainingWeaponNode(): TrainingWeaponNode {
    const buttonEl = this.doc.createElement("button");
    buttonEl.type = "button";
    buttonEl.className = "rg-training-wpn-btn";
    buttonEl.dataset.active = "false";

    const dotEl = this.doc.createElement("span");
    dotEl.className = "rg-training-wpn-el";

    const nameEl = this.doc.createElement("span");
    nameEl.className = "rg-training-wpn-name";

    buttonEl.append(dotEl, nameEl);

    const node: TrainingWeaponNode = {
      buttonEl,
      dotEl,
      nameEl,
      onClick: () => {
        if (node.weaponId.length > 0) {
          this.callbacks.onTrainingEquipWeapon?.(node.weaponId);
        }
      },
      weaponId: "",
      name: "",
      element: null,
      active: null,
    };

    buttonEl.addEventListener("click", node.onClick);
    return node;
  }

  private updateBanner(bannerText: string | null): void {
    const normalized =
      bannerText !== null && bannerText.trim().length > 0 ? bannerText.trim() : null;
    if (normalized === this.lastBannerText) {
      return;
    }
    this.lastBannerText = normalized;
    if (normalized === null) {
      this.bannerEl.dataset.visible = "false";
      this.bannerEl.textContent = "";
    } else {
      this.bannerEl.textContent = normalized;
      this.bannerEl.dataset.visible = "true";
    }
  }
}

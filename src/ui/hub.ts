import type {
  AchievementSnapshot,
  CodexCategory,
  CodexEntrySnapshot,
  DailyRecordSnapshot,
  GamePhase,
  HubCharacterOption,
  HubNpcBlessingSnapshot,
  HubPetOption,
  HubStateSnapshot,
  MetaUnlockCategory,
  MetaUnlockOption,
  RunMode,
  TowerAnomalySeverity,
  TowerAnomalySnapshot,
  UiCallbacks,
  WuXingElement,
} from "./contract.js";
import {
  ANOMALY_SEVERITY_META,
  CHARACTER_NAME_FALLBACK,
  clamp01,
  CODEX_CATEGORIES_ORDER,
  CODEX_CATEGORY_META,
  formatElapsedTime,
  META_UNLOCK_CATEGORY_META,
  resolveAchievementCategoryMeta,
  RUN_MODE_META,
  toChineseFloorLabel,
  WUXING_THEMES,
} from "./constants.js";
import {
  applySpriteSlice,
  resolveAchievementIcon,
  resolveAnomalyIcon,
  resolveCodexSprite,
  resolveMetaUnlockSprite,
  resolveNpcOrEncounterIcon,
  resolvePetSprite,
  resolveSpriteDescriptor,
  UI_SPRITE_SHEETS,
  type HudSpritePreloader,
} from "./sprites.js";

type HubTabId = "expedition" | "vault" | "codex" | "achievements";
type CodexFilterId = "all" | CodexCategory;

interface HubTabNode {
  readonly id: HubTabId;
  readonly buttonEl: HTMLButtonElement;
  readonly subEl: HTMLSpanElement;
  readonly badgeEl: HTMLSpanElement | null;
  readonly panelEl: HTMLDivElement;
  readonly onClick: () => void;
  active: boolean | null;
  subText: string;
}

interface CharacterCardNode {
  readonly cardEl: HTMLButtonElement;
  readonly portraitEl: HTMLSpanElement;
  readonly portraitFallbackEl: HTMLSpanElement;
  readonly rootBadgeEl: HTMLSpanElement;
  readonly rootIconEl: HTMLSpanElement;
  readonly rootFallbackEl: HTMLSpanElement;
  readonly rootTextEl: HTMLSpanElement;
  readonly nameEl: HTMLDivElement;
  readonly sectTitleEl: HTMLDivElement;
  readonly stateBadgeEl: HTMLSpanElement;
  readonly vitalsEl: HTMLDivElement;
  readonly loadoutEl: HTMLDivElement;
  readonly passiveEl: HTMLDivElement;
  readonly onClick: () => void;
  unwatchPortrait: (() => void) | null;
  id: string;
  name: string;
  sectTitle: string;
  spiritRoot: WuXingElement | null;
  spriteId: string;
  vitalsText: string;
  loadoutText: string;
  passiveText: string;
  unlocked: boolean | null;
  selected: boolean | null;
}

interface NpcBlessingCardNode {
  readonly cardEl: HTMLButtonElement;
  readonly portraitEl: HTMLSpanElement;
  readonly portraitFallbackEl: HTMLSpanElement;
  readonly nameEl: HTMLSpanElement;
  readonly titleEl: HTMLSpanElement;
  readonly statusEl: HTMLSpanElement;
  readonly blessingNameEl: HTMLDivElement;
  readonly blessingDescEl: HTMLDivElement;
  readonly onClick: () => void;
  unwatchPortrait: (() => void) | null;
  npcId: string;
  blessingId: string;
  npcName: string;
  title: string;
  blessingName: string;
  blessingDescription: string;
  spriteKey: string;
  rescued: boolean | null;
  selected: boolean | null;
}

type PetCardVisualState = "selected" | "unlocked" | "affordable" | "locked";

interface PetCardNode {
  readonly cardEl: HTMLButtonElement;
  readonly portraitEl: HTMLSpanElement;
  readonly portraitFallbackEl: HTMLSpanElement;
  readonly elBadgeEl: HTMLSpanElement;
  readonly elIconEl: HTMLSpanElement;
  readonly elFallbackEl: HTMLSpanElement;
  readonly elLabelEl: HTMLSpanElement;
  readonly nameEl: HTMLDivElement;
  readonly stateBadgeEl: HTMLSpanElement;
  readonly abilityEl: HTMLDivElement;
  readonly stagesEl: HTMLDivElement;
  readonly onClick: () => void;
  unwatchPortrait: (() => void) | null;
  id: string;
  name: string;
  element: WuXingElement | null;
  spriteId: string;
  costDaoEssence: number;
  abilitySummary: string;
  stagesText: string;
  state: PetCardVisualState | null;
}

interface MetaUnlockCardNode {
  readonly cardEl: HTMLButtonElement;
  readonly iconEl: HTMLSpanElement;
  readonly iconFallbackEl: HTMLSpanElement;
  readonly categoryEl: HTMLSpanElement;
  readonly nameEl: HTMLDivElement;
  readonly descEl: HTMLDivElement;
  readonly statusEl: HTMLSpanElement;
  readonly onClick: () => void;
  unwatchIcon: (() => void) | null;
  id: string;
  name: string;
  description: string;
  cost: number;
  category: MetaUnlockCategory | null;
  spriteId: string;
  state: "unlocked" | "affordable" | "locked" | null;
}

interface ModeTabNode {
  readonly mode: RunMode;
  readonly buttonEl: HTMLButtonElement;
  readonly subEl: HTMLSpanElement;
  readonly onClick: () => void;
  selected: boolean | null;
  subText: string;
}

interface DailyAnomalyNode {
  readonly badgeEl: HTMLDivElement;
  readonly iconEl: HTMLSpanElement;
  readonly fallbackEl: HTMLSpanElement;
  readonly nameEl: HTMLSpanElement;
  readonly sevEl: HTMLSpanElement;
  unwatchIcon: (() => void) | null;
  id: string;
  name: string;
  description: string;
  severity: TowerAnomalySeverity | null;
  spriteKey: string;
}

interface CodexFilterNode {
  readonly filterId: CodexFilterId;
  readonly buttonEl: HTMLButtonElement;
  readonly countEl: HTMLSpanElement;
  readonly onClick: () => void;
  selected: boolean | null;
  countText: string;
}

interface CodexCardNode {
  readonly cardEl: HTMLDivElement;
  readonly iconEl: HTMLSpanElement;
  readonly iconFallbackEl: HTMLSpanElement;
  readonly catEl: HTMLSpanElement;
  readonly elTagEl: HTMLSpanElement;
  readonly nameEl: HTMLDivElement;
  readonly summaryEl: HTMLDivElement;
  readonly countEl: HTMLSpanElement;
  unwatchIcon: (() => void) | null;
  id: string;
  category: CodexCategory | null;
  element: WuXingElement | null;
  discovered: boolean | null;
  secretBoss: boolean | null;
  nameText: string;
  summaryText: string;
  countText: string;
  spriteKey: string;
}

interface AchievementCardNode {
  readonly cardEl: HTMLDivElement;
  readonly iconEl: HTMLSpanElement;
  readonly iconFallbackEl: HTMLSpanElement;
  readonly catEl: HTMLSpanElement;
  readonly nameEl: HTMLDivElement;
  readonly descEl: HTMLDivElement;
  readonly progressFillEl: HTMLDivElement;
  readonly progressTextEl: HTMLSpanElement;
  readonly rewardEl: HTMLSpanElement;
  readonly statusEl: HTMLSpanElement;
  readonly claimBtnEl: HTMLButtonElement;
  readonly onClaimClick: () => void;
  unwatchIcon: (() => void) | null;
  id: string;
  name: string;
  description: string;
  category: string;
  rewardDaoEssence: number;
  progressKey: string;
  barPct: number;
  state: "locked" | "claimable" | "claimed" | null;
  hiddenLocked: boolean | null;
  ultimate: boolean | null;
  spriteKey: string;
}

const ULTIMATE_HIDDEN_ACHIEVEMENT_IDS: ReadonlySet<string> = new Set([
  "ach_true_ending_clear",
  "ach_chaos_boss_flawless",
]);

const KNOWN_HIDDEN_ACHIEVEMENT_IDS: ReadonlySet<string> = new Set([
  "ach_deity_transformation",
  "ach_codex_grandmaster",
  "ach_true_ending_clear",
  "ach_chaos_boss_flawless",
]);

const RUN_MODES_ORDER: readonly RunMode[] = ["standard", "endless", "daily"];

const HUB_TAB_SPECS: ReadonlyArray<{
  readonly id: HubTabId;
  readonly label: string;
  readonly defaultSub: string;
  readonly hasBadge?: boolean;
}> = [
  { id: "expedition", label: "出征点将", defaultSub: "修士 · 灵宠 · 赐福" },
  { id: "vault", label: "宗门宝库", defaultSub: "0/0" },
  { id: "codex", label: "万象图鉴", defaultSub: "0/0" },
  { id: "achievements", label: "成就殿堂", defaultSub: "0/0", hasBadge: true },
];

function formatCharacterVitals(ch: HubCharacterOption): string {
  const safeHp = Math.max(0, Math.floor(ch.maxHp));
  const safeArmor = Math.max(0, Math.floor(ch.startingArmor));
  if (safeHp <= 0) {
    return `纯罡气 · 护体 ${safeArmor} 层`;
  }
  const hearts = safeHp % 2 === 0 ? `${safeHp / 2}` : `${(safeHp / 2).toFixed(1)}`;
  return safeArmor > 0
    ? `气血 ${hearts} 心 · 罡气 ${safeArmor} 层`
    : `气血 ${hearts} 心 · 罡气 0 层`;
}

export class HubOverlayController {
  public readonly overlayEl: HTMLDivElement;

  private readonly doc: Document;
  private readonly callbacks: UiCallbacks;
  private readonly preloader: HudSpritePreloader;

  private readonly trueEndingSealEl: HTMLDivElement;
  private readonly trueEndingSealIconEl: HTMLSpanElement;
  private readonly trueEndingSealTextEl: HTMLSpanElement;
  private readonly daoEssenceValEl: HTMLSpanElement;
  private readonly totalRunsValEl: HTMLSpanElement;
  private readonly bestFloorValEl: HTMLSpanElement;
  private readonly muteBtnEl: HTMLButtonElement;
  private readonly muteIconEl: HTMLSpanElement;
  private readonly muteFallbackEl: HTMLSpanElement;
  private readonly muteTextEl: HTMLSpanElement;

  // 4-tab navigation (V12-UI-01)
  private readonly hubTabs: HubTabNode[] = [];
  private activeHubTab: HubTabId = "expedition";
  private readonly achTabBadgeEl: HTMLSpanElement;

  // Tab 1: Expedition (Modes + Training Entry + Characters + Sect NPC Blessings)
  private readonly modeTabs: ModeTabNode[] = [];
  private readonly modeDetailEl: HTMLDivElement;
  private readonly modeDescEl: HTMLDivElement;
  private readonly endlessBestBadgeEl: HTMLSpanElement;
  private readonly dailyBoxEl: HTMLDivElement;
  private readonly dailyDateValEl: HTMLSpanElement;
  private readonly dailySeedValEl: HTMLSpanElement;
  private readonly dailyAnomaliesEl: HTMLDivElement;
  private readonly dailyRecordsListEl: HTMLDivElement;
  private readonly dailyAnomalyPool: DailyAnomalyNode[] = [];
  private readonly trainingBtnEl: HTMLButtonElement;
  private readonly trainingDummyIconEl: HTMLSpanElement;
  private readonly rosterGridEl: HTMLDivElement;
  private readonly rosterEmptyEl: HTMLDivElement;
  private readonly npcGridEl: HTMLDivElement;
  private readonly npcEmptyEl: HTMLDivElement;
  private readonly npcCountEl: HTMLSpanElement;
  private readonly petSectionEl: HTMLElement;
  private readonly petGridEl: HTMLDivElement;
  private readonly petEmptyEl: HTMLDivElement;
  private readonly petCountEl: HTMLSpanElement;
  private readonly petClearBtnEl: HTMLButtonElement;

  // Tab 2: Sect Vault
  private readonly vaultListEl: HTMLDivElement;
  private readonly vaultEmptyEl: HTMLDivElement;
  private readonly vaultCountEl: HTMLSpanElement;

  // Tab 3: Myriad Codex
  private readonly codexProgressTextEl: HTMLSpanElement;
  private readonly codexProgressFillEl: HTMLDivElement;
  private readonly codexFilters: CodexFilterNode[] = [];
  private readonly codexGridEl: HTMLDivElement;
  private readonly codexEmptyEl: HTMLDivElement;
  private activeCodexFilter: CodexFilterId = "all";
  private latestCodexEntries: ReadonlyArray<CodexEntrySnapshot> = [];

  // Tab 4: Achievements Hall
  private readonly achSummaryTextEl: HTMLSpanElement;
  private readonly achUnclaimedChipEl: HTMLSpanElement;
  private readonly achListEl: HTMLDivElement;
  private readonly achEmptyEl: HTMLDivElement;

  // Bottom sticky bar
  private readonly selectedSummaryNameEl: HTMLSpanElement;
  private readonly selectedSummaryMetaEl: HTMLSpanElement;
  private readonly startRunBtnEl: HTMLButtonElement;

  // Pools
  private readonly characterPool: CharacterCardNode[] = [];
  private readonly npcPool: NpcBlessingCardNode[] = [];
  private readonly petPool: PetCardNode[] = [];
  private readonly unlockPool: MetaUnlockCardNode[] = [];
  private readonly codexPool: CodexCardNode[] = [];
  private readonly achievementPool: AchievementCardNode[] = [];
  private readonly wuxingIconEls = new Set<HTMLSpanElement>();

  // Bound listeners & unwatchers
  private readonly onMuteClick: () => void;
  private readonly onStartRunClick: () => void;
  private readonly onStartTrainingClick: () => void;
  private readonly onClearPetClick: () => void;
  private readonly unwatchOrnaments: () => void;
  private readonly unwatchWuXing: () => void;
  private readonly unwatchDummyProp: () => void;
  private readonly unwatchDaoFruitFloor4: () => void;

  private ornamentsLoaded = false;
  private wuxingLoaded = false;
  private lastVisible: boolean | null = null;
  private lastTrueEndingClearedCount = -1;
  private lastDaoEssence = -1;
  private lastTotalRuns = -1;
  private lastBestFloor = -1;
  private lastAudioMuted: boolean | null = null;
  private lastSelectedSummary = "";
  private lastSelectedMeta = "";
  private lastStartEnabled: boolean | null = null;
  private lastVaultProgress = "";
  private lastNpcProgress = "";
  private lastPetSectionVisible: boolean | null = null;
  private lastPetProgress = "";
  private lastPetHasSelected: boolean | null = null;
  private lastRunMode: RunMode | null = null;
  private lastEndlessBestFloor = -1;
  private lastDailyDateKey = "";
  private lastDailySeedText = "";
  private lastDailyRecordsKey = "";
  private lastCodexSummaryText = "";
  private lastCodexBarPct = -1;
  private lastUnclaimedAchCount = -1;
  private lastAchSummaryText = "";
  private disposed = false;

  public constructor(
    doc: Document,
    callbacks: UiCallbacks,
    preloader: HudSpritePreloader,
    attachCorners: (panel: HTMLElement) => void,
  ) {
    this.doc = doc;
    this.callbacks = callbacks;
    this.preloader = preloader;

    this.overlayEl = doc.createElement("div");
    this.overlayEl.className = "rg-hub-overlay";
    this.overlayEl.dataset.visible = "false";
    this.overlayEl.setAttribute("role", "region");
    this.overlayEl.setAttribute("aria-label", "宗门洞府大厅");

    const shellEl = doc.createElement("div");
    shellEl.className = "rg-hub-shell";

    // ==================== Top Header Bar ====================
    const headerEl = doc.createElement("header");
    headerEl.className = "rg-panel rg-hub-header";
    attachCorners(headerEl);

    const brandEl = doc.createElement("div");
    brandEl.className = "rg-hub-brand";

    const subtitleEl = doc.createElement("div");
    subtitleEl.className = "rg-hub-subtitle";
    subtitleEl.textContent = "WUXING SECT SANCTUM · 宗门洞府";

    const titleRowEl = doc.createElement("div");
    titleRowEl.className = "rg-hub-brand-row";

    const titleEl = doc.createElement("h1");
    titleEl.className = "rg-hub-title";
    titleEl.textContent = "五行秘境 · 宗门大厅";

    this.trueEndingSealEl = doc.createElement("div");
    this.trueEndingSealEl.className = "rg-hub-sovereign-seal";
    this.trueEndingSealEl.dataset.visible = "false";
    this.trueEndingSealEl.setAttribute("role", "status");
    this.trueEndingSealEl.title = "已贯通隐藏第 4 层「太初混沌渊」并达成真结局飞升";

    this.trueEndingSealIconEl = doc.createElement("span");
    this.trueEndingSealIconEl.className = "rg-spr rg-hub-sovereign-icon";
    applySpriteSlice(this.trueEndingSealIconEl, UI_SPRITE_SHEETS.daoFruitFloor4, 0, 0);
    const sealFb = doc.createElement("span");
    sealFb.className = "rg-spr-fallback";
    sealFb.textContent = "圣";
    this.trueEndingSealIconEl.appendChild(sealFb);

    this.trueEndingSealTextEl = doc.createElement("span");
    this.trueEndingSealTextEl.className = "rg-hub-sovereign-text";
    this.trueEndingSealTextEl.textContent = "破界圣尊 ×0";

    this.trueEndingSealEl.append(this.trueEndingSealIconEl, this.trueEndingSealTextEl);
    titleRowEl.append(titleEl, this.trueEndingSealEl);

    brandEl.append(subtitleEl, titleRowEl);

    const headerRightEl = doc.createElement("div");
    headerRightEl.className = "rg-hub-header-stats";

    const daoChip = doc.createElement("div");
    daoChip.className = "rg-hub-stat-chip rg-hub-dao-chip";
    daoChip.title = "永久道源余额（用于宗门宝库解锁）";
    const daoLabel = doc.createElement("span");
    daoLabel.className = "rg-hub-stat-label";
    daoLabel.textContent = "道源";
    this.daoEssenceValEl = doc.createElement("span");
    this.daoEssenceValEl.className = "rg-hub-stat-value rg-hub-dao-value";
    this.daoEssenceValEl.textContent = "0";
    daoChip.append(daoLabel, this.daoEssenceValEl);

    const runsChip = doc.createElement("div");
    runsChip.className = "rg-hub-stat-chip";
    runsChip.title = "累计历练秘境次数";
    const runsLabel = doc.createElement("span");
    runsLabel.className = "rg-hub-stat-label";
    runsLabel.textContent = "历练";
    this.totalRunsValEl = doc.createElement("span");
    this.totalRunsValEl.className = "rg-hub-stat-value";
    this.totalRunsValEl.textContent = "0 次";
    runsChip.append(runsLabel, this.totalRunsValEl);

    const floorChip = doc.createElement("div");
    floorChip.className = "rg-hub-stat-chip";
    floorChip.title = "历史最高抵达层数";
    const floorLabel = doc.createElement("span");
    floorLabel.className = "rg-hub-stat-label";
    floorLabel.textContent = "最高";
    this.bestFloorValEl = doc.createElement("span");
    this.bestFloorValEl.className = "rg-hub-stat-value";
    this.bestFloorValEl.textContent = "未入秘境";
    floorChip.append(floorLabel, this.bestFloorValEl);

    this.muteBtnEl = doc.createElement("button");
    this.muteBtnEl.type = "button";
    this.muteBtnEl.className = "rg-hub-mute-btn";
    this.muteBtnEl.dataset.muted = "false";
    this.muteBtnEl.setAttribute("aria-pressed", "false");
    this.muteBtnEl.setAttribute("aria-label", "静音切换");

    this.muteIconEl = doc.createElement("span");
    this.muteIconEl.className = "rg-spr rg-hub-mute-icon";
    applySpriteSlice(this.muteIconEl, UI_SPRITE_SHEETS.ornaments, 5, 0);
    this.muteFallbackEl = doc.createElement("span");
    this.muteFallbackEl.className = "rg-spr-fallback";
    this.muteFallbackEl.textContent = "音";
    this.muteIconEl.appendChild(this.muteFallbackEl);

    this.muteTextEl = doc.createElement("span");
    this.muteTextEl.className = "rg-hub-mute-text";
    this.muteTextEl.textContent = "雅乐开";

    this.muteBtnEl.append(this.muteIconEl, this.muteTextEl);
    this.onMuteClick = () => this.callbacks.onToggleMute?.();
    this.muteBtnEl.addEventListener("click", this.onMuteClick);

    headerRightEl.append(daoChip, runsChip, floorChip, this.muteBtnEl);
    headerEl.append(brandEl, headerRightEl);

    // ==================== 4-Tab Navigation Bar ====================
    const navBarEl = doc.createElement("nav");
    navBarEl.className = "rg-panel rg-hub-nav";
    navBarEl.setAttribute("role", "tablist");
    navBarEl.setAttribute("aria-label", "宗门大厅四页签导航");

    const panelsHostEl = doc.createElement("div");
    panelsHostEl.className = "rg-hub-panels";

    // Build all 4 tab panels first
    const expeditionPanel = doc.createElement("div");
    expeditionPanel.className = "rg-hub-tab-panel rg-hub-panel-expedition";
    expeditionPanel.dataset.hubPanel = "expedition";
    expeditionPanel.dataset.active = "true";
    expeditionPanel.setAttribute("role", "tabpanel");

    const vaultPanel = doc.createElement("div");
    vaultPanel.className = "rg-hub-tab-panel rg-hub-panel-vault";
    vaultPanel.dataset.hubPanel = "vault";
    vaultPanel.dataset.active = "false";
    vaultPanel.setAttribute("role", "tabpanel");

    const codexPanel = doc.createElement("div");
    codexPanel.className = "rg-hub-tab-panel rg-hub-panel-codex";
    codexPanel.dataset.hubPanel = "codex";
    codexPanel.dataset.active = "false";
    codexPanel.setAttribute("role", "tabpanel");

    const achievementsPanel = doc.createElement("div");
    achievementsPanel.className = "rg-hub-tab-panel rg-hub-panel-achievements";
    achievementsPanel.dataset.hubPanel = "achievements";
    achievementsPanel.dataset.active = "false";
    achievementsPanel.setAttribute("role", "tabpanel");

    const panelMap: Record<HubTabId, HTMLDivElement> = {
      expedition: expeditionPanel,
      vault: vaultPanel,
      codex: codexPanel,
      achievements: achievementsPanel,
    };

    let achBadgeRef: HTMLSpanElement | null = null;
    for (const spec of HUB_TAB_SPECS) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "rg-hub-nav-tab";
      btn.dataset.hubTab = spec.id;
      const isInitial = spec.id === this.activeHubTab;
      btn.dataset.active = isInitial ? "true" : "false";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", isInitial ? "true" : "false");

      const titleSpan = doc.createElement("span");
      titleSpan.className = "rg-hub-nav-title";
      titleSpan.textContent = spec.label;

      const subSpan = doc.createElement("span");
      subSpan.className = "rg-hub-nav-sub";
      subSpan.textContent = spec.defaultSub;

      btn.append(titleSpan, subSpan);

      let badgeEl: HTMLSpanElement | null = null;
      if (spec.hasBadge) {
        badgeEl = doc.createElement("span");
        badgeEl.className = "rg-hub-tab-badge";
        badgeEl.dataset.visible = "false";
        badgeEl.textContent = "0";
        badgeEl.setAttribute("aria-label", "待领取成就奖励数");
        btn.appendChild(badgeEl);
        achBadgeRef = badgeEl;
      }

      const onClick = (): void => {
        this.switchHubTab(spec.id);
      };
      btn.addEventListener("click", onClick);
      navBarEl.appendChild(btn);

      this.hubTabs.push({
        id: spec.id,
        buttonEl: btn,
        subEl: subSpan,
        badgeEl,
        panelEl: panelMap[spec.id],
        onClick,
        active: isInitial,
        subText: spec.defaultSub,
      });
    }
    this.achTabBadgeEl = achBadgeRef!;

    // ==================== TAB 1: Expedition (Modes + Training + Roster + NPC Blessings) ====================
    const expScroll = doc.createElement("div");
    expScroll.className = "rg-hub-scroll rg-hub-exp-scroll";

    // Mode Bar + Training Range Entry
    const modeSectionEl = doc.createElement("section");
    modeSectionEl.className = "rg-panel rg-hub-mode-section";
    modeSectionEl.setAttribute("aria-label", "秘境挑战模式与演武靶场");
    attachCorners(modeSectionEl);

    const modeTopRow = doc.createElement("div");
    modeTopRow.className = "rg-hub-mode-top-row";

    const modeBarEl = doc.createElement("div");
    modeBarEl.className = "rg-hub-mode-bar";
    modeBarEl.setAttribute("role", "tablist");
    modeBarEl.setAttribute("aria-label", "秘境模式切换");

    for (const mode of RUN_MODES_ORDER) {
      const meta = RUN_MODE_META[mode];
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "rg-hub-mode-btn";
      btn.dataset.mode = mode;
      btn.dataset.selected = mode === "standard" ? "true" : "false";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", mode === "standard" ? "true" : "false");
      btn.style.setProperty("--rg-mode-accent", meta.accentColor);
      btn.style.setProperty("--rg-mode-dark", meta.darkColor);

      const titleSpan = doc.createElement("span");
      titleSpan.className = "rg-hub-mode-title";
      titleSpan.textContent = meta.label;

      const subSpan = doc.createElement("span");
      subSpan.className = "rg-hub-mode-sub";
      subSpan.textContent =
        mode === "standard"
          ? "3 层飞升试炼"
          : mode === "endless"
            ? "暂未登塔"
            : "今日固定种子";

      btn.append(titleSpan, subSpan);

      const onClick = (): void => {
        this.callbacks.onSelectRunMode?.(mode);
      };
      btn.addEventListener("click", onClick);

      modeBarEl.appendChild(btn);
      this.modeTabs.push({
        mode,
        buttonEl: btn,
        subEl: subSpan,
        onClick,
        selected: null,
        subText: "",
      });
    }

    // Prominent Training Dummy Range entry button
    this.trainingBtnEl = doc.createElement("button");
    this.trainingBtnEl.type = "button";
    this.trainingBtnEl.className = "rg-hub-training-btn";
    this.trainingBtnEl.setAttribute("aria-label", "进入练功木桩靶场");
    this.trainingBtnEl.title = "进入宗门演武场：不死五行星辰木桩实时测 DPS 与法器试炼";

    this.trainingDummyIconEl = doc.createElement("span");
    this.trainingDummyIconEl.className = "rg-spr rg-hub-training-icon";
    applySpriteSlice(this.trainingDummyIconEl, UI_SPRITE_SHEETS.encounterAndDummyProp, 0, 1);
    const dummyFb = doc.createElement("span");
    dummyFb.className = "rg-spr-fallback";
    dummyFb.textContent = "桩";
    this.trainingDummyIconEl.appendChild(dummyFb);

    const trainCopy = doc.createElement("span");
    trainCopy.className = "rg-hub-training-copy";

    const trainTitle = doc.createElement("span");
    trainTitle.className = "rg-hub-training-title";
    trainTitle.textContent = "练功木桩靶场";

    const trainSub = doc.createElement("span");
    trainSub.className = "rg-hub-training-sub";
    trainSub.textContent = "实时 DPS · 全法器试炼";

    trainCopy.append(trainTitle, trainSub);
    this.trainingBtnEl.append(this.trainingDummyIconEl, trainCopy);

    this.onStartTrainingClick = () => {
      this.callbacks.onStartTraining?.();
    };
    this.trainingBtnEl.addEventListener("click", this.onStartTrainingClick);

    modeTopRow.append(modeBarEl, this.trainingBtnEl);

    this.modeDetailEl = doc.createElement("div");
    this.modeDetailEl.className = "rg-hub-mode-detail";
    this.modeDetailEl.dataset.mode = "standard";

    const modeOverviewRow = doc.createElement("div");
    modeOverviewRow.className = "rg-hub-mode-overview";

    this.modeDescEl = doc.createElement("div");
    this.modeDescEl.className = "rg-hub-mode-desc";
    this.modeDescEl.textContent = RUN_MODE_META.standard.summary;

    this.endlessBestBadgeEl = doc.createElement("span");
    this.endlessBestBadgeEl.className = "rg-hub-endless-best";
    this.endlessBestBadgeEl.dataset.visible = "false";
    this.endlessBestBadgeEl.textContent = "历史最高：第 0 层";

    modeOverviewRow.append(this.modeDescEl, this.endlessBestBadgeEl);

    this.dailyBoxEl = doc.createElement("div");
    this.dailyBoxEl.className = "rg-hub-daily-box";
    this.dailyBoxEl.dataset.visible = "false";

    const dailyMetaRow = doc.createElement("div");
    dailyMetaRow.className = "rg-hub-daily-meta";

    const dateChip = doc.createElement("span");
    dateChip.className = "rg-hub-daily-chip";
    const dateLabel = doc.createElement("span");
    dateLabel.className = "rg-hub-daily-chip-label";
    dateLabel.textContent = "试炼日期";
    this.dailyDateValEl = doc.createElement("span");
    this.dailyDateValEl.className = "rg-hub-daily-chip-val";
    this.dailyDateValEl.textContent = "—";
    dateChip.append(dateLabel, this.dailyDateValEl);

    const seedChip = doc.createElement("span");
    seedChip.className = "rg-hub-daily-chip";
    const seedLabel = doc.createElement("span");
    seedLabel.className = "rg-hub-daily-chip-label";
    seedLabel.textContent = "固定种子";
    this.dailySeedValEl = doc.createElement("span");
    this.dailySeedValEl.className = "rg-hub-daily-chip-val";
    this.dailySeedValEl.textContent = "—";
    seedChip.append(seedLabel, this.dailySeedValEl);

    this.dailyAnomaliesEl = doc.createElement("div");
    this.dailyAnomaliesEl.className = "rg-hub-daily-anomalies";
    this.dailyAnomaliesEl.setAttribute("aria-label", "今日天地异象预览");

    dailyMetaRow.append(dateChip, seedChip, this.dailyAnomaliesEl);

    this.dailyRecordsListEl = doc.createElement("div");
    this.dailyRecordsListEl.className = "rg-hub-daily-records";
    this.dailyRecordsListEl.setAttribute("aria-label", "每日天劫本地战绩榜");

    this.dailyBoxEl.append(dailyMetaRow, this.dailyRecordsListEl);
    this.modeDetailEl.append(modeOverviewRow, this.dailyBoxEl);
    modeSectionEl.append(modeTopRow, this.modeDetailEl);

    // Expedition Dual-Section Grid: Cultivators + Sect NPC Free Blessings
    const expGridEl = doc.createElement("div");
    expGridEl.className = "rg-hub-exp-grid";

    // Left: Cultivator Roster
    const rosterSection = doc.createElement("section");
    rosterSection.className = "rg-panel rg-hub-column rg-hub-roster-col";
    rosterSection.setAttribute("aria-label", "修士点将区");
    attachCorners(rosterSection);

    const rosterHeader = doc.createElement("div");
    rosterHeader.className = "rg-hub-col-header";
    const rosterTitle = doc.createElement("h2");
    rosterTitle.className = "rg-hub-col-title";
    rosterTitle.textContent = "修士点将";
    const rosterHint = doc.createElement("span");
    rosterHint.className = "rg-hub-col-hint";
    rosterHint.textContent = "择一五行灵根传人出征";
    rosterHeader.append(rosterTitle, rosterHint);

    this.rosterGridEl = doc.createElement("div");
    this.rosterGridEl.className = "rg-hub-roster-grid";

    this.rosterEmptyEl = doc.createElement("div");
    this.rosterEmptyEl.className = "rg-hub-empty-tip";
    this.rosterEmptyEl.dataset.visible = "true";
    this.rosterEmptyEl.textContent = "正在汇聚宗门修士名录…";

    rosterSection.append(rosterHeader, this.rosterGridEl, this.rosterEmptyEl);

    // Right: Sect NPC Free Blessings
    const npcSection = doc.createElement("section");
    npcSection.className = "rg-panel rg-hub-column rg-hub-npc-col";
    npcSection.setAttribute("aria-label", "宗门 NPC 局前赐福");
    attachCorners(npcSection);

    const npcHeader = doc.createElement("div");
    npcHeader.className = "rg-hub-col-header";
    const npcTitle = doc.createElement("h2");
    npcTitle.className = "rg-hub-col-title";
    npcTitle.textContent = "宗门赐福";
    this.npcCountEl = doc.createElement("span");
    this.npcCountEl.className = "rg-hub-col-hint";
    this.npcCountEl.textContent = "已入驻 0/2 · 局前免费二选一";
    npcHeader.append(npcTitle, this.npcCountEl);

    this.npcGridEl = doc.createElement("div");
    this.npcGridEl.className = "rg-hub-npc-list";

    this.npcEmptyEl = doc.createElement("div");
    this.npcEmptyEl.className = "rg-hub-empty-tip";
    this.npcEmptyEl.dataset.visible = "true";
    this.npcEmptyEl.textContent = "于秘境奇遇中解救炼丹师苏青衣与铸剑师玄铁子，即可回宗免费领局前赐福";

    npcSection.append(npcHeader, this.npcGridEl, this.npcEmptyEl);

    expGridEl.append(rosterSection, npcSection);

    // V13-UI-01: Five-Element Spirit Pet Contract Zone (五行灵宠契约区)
    this.petSectionEl = doc.createElement("section");
    this.petSectionEl.className = "rg-panel rg-hub-column rg-hub-pet-section";
    this.petSectionEl.dataset.visible = "false";
    this.petSectionEl.setAttribute("aria-label", "五行灵宠契约区");
    attachCorners(this.petSectionEl);

    const petHeader = doc.createElement("div");
    petHeader.className = "rg-hub-col-header rg-hub-pet-header";

    const petTitleGroup = doc.createElement("div");
    petTitleGroup.className = "rg-hub-pet-title-group";

    const petTitle = doc.createElement("h2");
    petTitle.className = "rg-hub-col-title";
    petTitle.textContent = "五行灵宠契约";

    this.petCountEl = doc.createElement("span");
    this.petCountEl.className = "rg-hub-col-hint";
    this.petCountEl.textContent = "全角色通用 · 局内共享修为三阶进化";

    petTitleGroup.append(petTitle, this.petCountEl);

    this.petClearBtnEl = doc.createElement("button");
    this.petClearBtnEl.type = "button";
    this.petClearBtnEl.className = "rg-hub-pet-clear-btn";
    this.petClearBtnEl.dataset.visible = "false";
    this.petClearBtnEl.textContent = "暂不随行";
    this.petClearBtnEl.title = "取消当前随行灵宠（空手独行）";

    this.onClearPetClick = () => {
      this.callbacks.onSelectPet?.(null);
    };
    this.petClearBtnEl.addEventListener("click", this.onClearPetClick);

    petHeader.append(petTitleGroup, this.petClearBtnEl);

    this.petGridEl = doc.createElement("div");
    this.petGridEl.className = "rg-hub-pet-grid";
    this.petGridEl.setAttribute("role", "list");
    this.petGridEl.setAttribute("aria-label", "五行灵宠列表");

    this.petEmptyEl = doc.createElement("div");
    this.petEmptyEl.className = "rg-hub-empty-tip";
    this.petEmptyEl.dataset.visible = "true";
    this.petEmptyEl.textContent = "五行灵宠名录汇聚中…";

    this.petSectionEl.append(petHeader, this.petGridEl, this.petEmptyEl);

    expScroll.append(modeSectionEl, expGridEl, this.petSectionEl);
    expeditionPanel.appendChild(expScroll);

    // ==================== TAB 2: Sect Vault (宗门宝库) ====================
    const vaultSection = doc.createElement("section");
    vaultSection.className = "rg-panel rg-hub-column rg-hub-full-col";
    vaultSection.setAttribute("aria-label", "宗门宝库");
    attachCorners(vaultSection);

    const vaultHeader = doc.createElement("div");
    vaultHeader.className = "rg-hub-col-header";
    const vaultTitle = doc.createElement("h2");
    vaultTitle.className = "rg-hub-col-title";
    vaultTitle.textContent = "宗门宝库 · 永久道源解锁";
    this.vaultCountEl = doc.createElement("span");
    this.vaultCountEl.className = "rg-hub-col-hint";
    this.vaultCountEl.textContent = "已解锁 0/0";
    vaultHeader.append(vaultTitle, this.vaultCountEl);

    const vaultScroll = doc.createElement("div");
    vaultScroll.className = "rg-hub-scroll";

    this.vaultListEl = doc.createElement("div");
    this.vaultListEl.className = "rg-hub-vault-grid";

    this.vaultEmptyEl = doc.createElement("div");
    this.vaultEmptyEl.className = "rg-hub-empty-tip";
    this.vaultEmptyEl.dataset.visible = "true";
    this.vaultEmptyEl.textContent = "宗门宝库暂无解锁条目";

    vaultScroll.append(this.vaultListEl, this.vaultEmptyEl);
    vaultSection.append(vaultHeader, vaultScroll);
    vaultPanel.appendChild(vaultSection);

    // ==================== TAB 3: Myriad Codex (万象图鉴) ====================
    const codexSection = doc.createElement("section");
    codexSection.className = "rg-panel rg-hub-column rg-hub-full-col";
    codexSection.setAttribute("aria-label", "万象图鉴");
    attachCorners(codexSection);

    const codexHeader = doc.createElement("div");
    codexHeader.className = "rg-hub-codex-header";

    const codexTitleRow = doc.createElement("div");
    codexTitleRow.className = "rg-hub-col-header";

    const codexTitle = doc.createElement("h2");
    codexTitle.className = "rg-hub-col-title";
    codexTitle.textContent = "万象图鉴";

    this.codexProgressTextEl = doc.createElement("span");
    this.codexProgressTextEl.className = "rg-hub-codex-progress-text";
    this.codexProgressTextEl.textContent = "已收录 0 / 0 (0%)";

    codexTitleRow.append(codexTitle, this.codexProgressTextEl);

    const codexBarTrack = doc.createElement("div");
    codexBarTrack.className = "rg-hub-codex-bar-track";
    this.codexProgressFillEl = doc.createElement("div");
    this.codexProgressFillEl.className = "rg-hub-codex-bar-fill";
    codexBarTrack.appendChild(this.codexProgressFillEl);

    const codexFilterBar = doc.createElement("div");
    codexFilterBar.className = "rg-hub-codex-filters";
    codexFilterBar.setAttribute("role", "tablist");
    codexFilterBar.setAttribute("aria-label", "万象图鉴分类筛选");

    const filterSpecs: ReadonlyArray<{ id: CodexFilterId; label: string; color: string }> = [
      { id: "all", label: "全部", color: "#F5D042" },
      ...CODEX_CATEGORIES_ORDER.map((cat) => ({
        id: cat as CodexFilterId,
        label: CODEX_CATEGORY_META[cat].label,
        color: CODEX_CATEGORY_META[cat].accentColor,
      })),
    ];

    for (const fSpec of filterSpecs) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "rg-hub-codex-filter-btn";
      btn.dataset.codexFilter = fSpec.id;
      const isSelected = fSpec.id === this.activeCodexFilter;
      btn.dataset.selected = isSelected ? "true" : "false";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", isSelected ? "true" : "false");
      btn.style.setProperty("--rg-codex-accent", fSpec.color);

      const labelEl = doc.createElement("span");
      labelEl.className = "rg-hub-codex-filter-label";
      labelEl.textContent = fSpec.label;

      const countEl = doc.createElement("span");
      countEl.className = "rg-hub-codex-filter-count";
      countEl.textContent = "0/0";

      btn.append(labelEl, countEl);

      const onClick = (): void => {
        this.switchCodexFilter(fSpec.id);
      };
      btn.addEventListener("click", onClick);
      codexFilterBar.appendChild(btn);

      this.codexFilters.push({
        filterId: fSpec.id,
        buttonEl: btn,
        countEl,
        onClick,
        selected: isSelected,
        countText: "0/0",
      });
    }

    codexHeader.append(codexTitleRow, codexBarTrack, codexFilterBar);

    const codexScroll = doc.createElement("div");
    codexScroll.className = "rg-hub-scroll";

    this.codexGridEl = doc.createElement("div");
    this.codexGridEl.className = "rg-hub-codex-grid";

    this.codexEmptyEl = doc.createElement("div");
    this.codexEmptyEl.className = "rg-hub-empty-tip";
    this.codexEmptyEl.dataset.visible = "true";
    this.codexEmptyEl.textContent = "万象图鉴尚待启封，踏入秘境遭遇法器与妖傀即可收录";

    codexScroll.append(this.codexGridEl, this.codexEmptyEl);
    codexSection.append(codexHeader, codexScroll);
    codexPanel.appendChild(codexSection);

    // ==================== TAB 4: Achievements Hall (成就殿堂) ====================
    const achSection = doc.createElement("section");
    achSection.className = "rg-panel rg-hub-column rg-hub-full-col";
    achSection.setAttribute("aria-label", "修仙成就殿堂");
    attachCorners(achSection);

    const achHeader = doc.createElement("div");
    achHeader.className = "rg-hub-col-header";

    const achTitle = doc.createElement("h2");
    achTitle.className = "rg-hub-col-title";
    achTitle.textContent = "成就殿堂";

    const achHeaderRight = doc.createElement("div");
    achHeaderRight.className = "rg-hub-ach-header-right";

    this.achUnclaimedChipEl = doc.createElement("span");
    this.achUnclaimedChipEl.className = "rg-hub-ach-unclaimed-chip";
    this.achUnclaimedChipEl.dataset.visible = "false";
    this.achUnclaimedChipEl.textContent = "可领 0 项";

    this.achSummaryTextEl = doc.createElement("span");
    this.achSummaryTextEl.className = "rg-hub-col-hint";
    this.achSummaryTextEl.textContent = "已达成 0/0";

    achHeaderRight.append(this.achUnclaimedChipEl, this.achSummaryTextEl);
    achHeader.append(achTitle, achHeaderRight);

    const achScroll = doc.createElement("div");
    achScroll.className = "rg-hub-scroll";

    this.achListEl = doc.createElement("div");
    this.achListEl.className = "rg-hub-ach-list";

    this.achEmptyEl = doc.createElement("div");
    this.achEmptyEl.className = "rg-hub-empty-tip";
    this.achEmptyEl.dataset.visible = "true";
    this.achEmptyEl.textContent = "修仙成就碑正在凝刻之中…";

    achScroll.append(this.achListEl, this.achEmptyEl);
    achSection.append(achHeader, achScroll);
    achievementsPanel.appendChild(achSection);

    panelsHostEl.append(expeditionPanel, vaultPanel, codexPanel, achievementsPanel);

    // ==================== Bottom Sticky Departure Action Bar ====================
    const footerEl = doc.createElement("footer");
    footerEl.className = "rg-panel rg-hub-footer";
    attachCorners(footerEl);

    const selectedSummary = doc.createElement("div");
    selectedSummary.className = "rg-hub-selected-summary";

    const summaryPrefix = doc.createElement("span");
    summaryPrefix.className = "rg-hub-summary-label";
    summaryPrefix.textContent = "当前出征：";

    this.selectedSummaryNameEl = doc.createElement("span");
    this.selectedSummaryNameEl.className = "rg-hub-summary-name";
    this.selectedSummaryNameEl.textContent = "—";

    this.selectedSummaryMetaEl = doc.createElement("span");
    this.selectedSummaryMetaEl.className = "rg-hub-summary-meta";
    this.selectedSummaryMetaEl.textContent = "";

    selectedSummary.append(
      summaryPrefix,
      this.selectedSummaryNameEl,
      this.selectedSummaryMetaEl,
    );

    this.startRunBtnEl = doc.createElement("button");
    this.startRunBtnEl.type = "button";
    this.startRunBtnEl.className = "rg-btn rg-btn-primary rg-hub-start-btn";
    this.startRunBtnEl.textContent = "踏入秘境";

    this.onStartRunClick = () => {
      if (this.lastStartEnabled === false) {
        return;
      }
      this.callbacks.onStartRun?.();
    };
    this.startRunBtnEl.addEventListener("click", this.onStartRunClick);

    footerEl.append(selectedSummary, this.startRunBtnEl);

    shellEl.append(headerEl, navBarEl, panelsHostEl, footerEl);
    this.overlayEl.appendChild(shellEl);

    this.unwatchOrnaments = preloader.watch(UI_SPRITE_SHEETS.ornaments.relativePath, (ok) => {
      this.ornamentsLoaded = ok;
      if (ok) {
        this.muteIconEl.classList.add("rg-spr-loaded");
      }
    });

    this.unwatchWuXing = preloader.watch(UI_SPRITE_SHEETS.wuxing.relativePath, (ok) => {
      this.wuxingLoaded = ok;
      if (ok) {
        for (const el of this.wuxingIconEls) {
          if (el.dataset.hasSprite === "true") {
            el.classList.add("rg-spr-loaded");
          }
        }
      }
    });

    this.unwatchDummyProp = preloader.watch(
      UI_SPRITE_SHEETS.encounterAndDummyProp.relativePath,
      (ok) => {
        if (ok) {
          this.trainingDummyIconEl.classList.add("rg-spr-loaded");
        }
      },
    );

    this.unwatchDaoFruitFloor4 = preloader.watch(
      UI_SPRITE_SHEETS.daoFruitFloor4.relativePath,
      (ok) => {
        if (ok) {
          this.trueEndingSealIconEl.classList.add("rg-spr-loaded");
        }
      },
    );
  }

  public update(
    phase: GamePhase,
    hub: HubStateSnapshot | null,
    audioMuted: boolean,
  ): void {
    if (this.disposed) {
      return;
    }

    const visible = phase === "hub";
    if (visible !== this.lastVisible) {
      this.lastVisible = visible;
      this.overlayEl.dataset.visible = visible ? "true" : "false";
    }

    if (!visible) {
      return;
    }

    if (audioMuted !== this.lastAudioMuted) {
      this.lastAudioMuted = audioMuted;
      this.muteBtnEl.dataset.muted = audioMuted ? "true" : "false";
      this.muteBtnEl.setAttribute("aria-pressed", audioMuted ? "true" : "false");
      this.muteBtnEl.setAttribute("aria-label", audioMuted ? "取消静音" : "静音");
      applySpriteSlice(
        this.muteIconEl,
        UI_SPRITE_SHEETS.ornaments,
        audioMuted ? 6 : 5,
        0,
      );
      if (this.ornamentsLoaded) {
        this.muteIconEl.classList.add("rg-spr-loaded");
      }
      this.muteFallbackEl.textContent = audioMuted ? "静" : "音";
      this.muteTextEl.textContent = audioMuted ? "已静音" : "雅乐开";
    }

    if (!hub) {
      this.updateTrueEndingSeal(0);
      this.updateRunModeSection(null, []);
      this.updateHubNpcs([]);
      this.updateHubPets([], null);
      this.updateCharacters([], "", "standard", null, null);
      this.updateMetaUnlocks([]);
      this.updateCodex([]);
      this.updateAchievements([], 0);
      return;
    }

    const safeTrueEndings =
      typeof hub.trueEndingClearedCount === "number" &&
      Number.isFinite(hub.trueEndingClearedCount)
        ? Math.max(0, Math.floor(hub.trueEndingClearedCount))
        : 0;
    this.updateTrueEndingSeal(safeTrueEndings);

    const safeDao = Math.max(0, Math.floor(hub.daoEssence));
    if (safeDao !== this.lastDaoEssence) {
      this.lastDaoEssence = safeDao;
      this.daoEssenceValEl.textContent = String(safeDao);
    }

    const safeRuns = Math.max(0, Math.floor(hub.totalRuns));
    if (safeRuns !== this.lastTotalRuns) {
      this.lastTotalRuns = safeRuns;
      this.totalRunsValEl.textContent = `${safeRuns} 次`;
    }

    const safeBestFloor = Math.max(0, Math.floor(hub.bestFloor));
    if (safeBestFloor !== this.lastBestFloor) {
      this.lastBestFloor = safeBestFloor;
      this.bestFloorValEl.textContent =
        safeBestFloor > 0 ? toChineseFloorLabel(safeBestFloor) : "未入秘境";
    }

    const activeMode: RunMode = hub.selectedRunMode ?? "standard";
    const npcs = hub.hubNpcs ?? [];
    const activeBlessing = npcs.find((n) => n.rescued && n.selected) ?? null;
    const pets = hub.pets ?? [];
    const resolvedSelectedPetId =
      hub.selectedPetId !== undefined
        ? hub.selectedPetId
        : (pets.find((p) => p.unlocked && p.selected)?.id ?? null);
    const activePetOption =
      resolvedSelectedPetId !== null
        ? (pets.find((p) => p.id === resolvedSelectedPetId && p.unlocked) ?? null)
        : null;

    this.updateRunModeSection(hub, hub.characters);
    this.updateHubNpcs(npcs);
    this.updateHubPets(pets, resolvedSelectedPetId);
    this.updateCharacters(
      hub.characters,
      hub.selectedCharacterId,
      activeMode,
      activeBlessing,
      activePetOption ? activePetOption.name : null,
    );
    this.updateMetaUnlocks(hub.metaUnlocks);
    this.updateCodex(hub.codexEntries ?? []);

    const achievements = hub.achievements ?? [];
    const derivedUnclaimed =
      typeof hub.unclaimedAchievementCount === "number" &&
      Number.isFinite(hub.unclaimedAchievementCount)
        ? Math.max(0, Math.floor(hub.unclaimedAchievementCount))
        : achievements.filter((a) => a.unlocked && !a.claimed).length;
    this.updateAchievements(achievements, derivedUnclaimed);
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    this.muteBtnEl.removeEventListener("click", this.onMuteClick);
    this.startRunBtnEl.removeEventListener("click", this.onStartRunClick);
    this.trainingBtnEl.removeEventListener("click", this.onStartTrainingClick);
    this.petClearBtnEl.removeEventListener("click", this.onClearPetClick);
    this.unwatchOrnaments();
    this.unwatchWuXing();
    this.unwatchDummyProp();
    this.unwatchDaoFruitFloor4();

    for (const tab of this.hubTabs) {
      tab.buttonEl.removeEventListener("click", tab.onClick);
    }
    this.hubTabs.length = 0;

    for (const filter of this.codexFilters) {
      filter.buttonEl.removeEventListener("click", filter.onClick);
    }
    this.codexFilters.length = 0;

    for (const node of this.characterPool) {
      node.cardEl.removeEventListener("click", node.onClick);
      if (node.unwatchPortrait) {
        node.unwatchPortrait();
        node.unwatchPortrait = null;
      }
    }
    this.characterPool.length = 0;

    for (const node of this.npcPool) {
      node.cardEl.removeEventListener("click", node.onClick);
      if (node.unwatchPortrait) {
        node.unwatchPortrait();
        node.unwatchPortrait = null;
      }
    }
    this.npcPool.length = 0;

    for (const node of this.petPool) {
      node.cardEl.removeEventListener("click", node.onClick);
      if (node.unwatchPortrait) {
        node.unwatchPortrait();
        node.unwatchPortrait = null;
      }
    }
    this.petPool.length = 0;

    for (const node of this.unlockPool) {
      node.cardEl.removeEventListener("click", node.onClick);
      if (node.unwatchIcon) {
        node.unwatchIcon();
        node.unwatchIcon = null;
      }
    }
    this.unlockPool.length = 0;

    for (const node of this.codexPool) {
      if (node.unwatchIcon) {
        node.unwatchIcon();
        node.unwatchIcon = null;
      }
    }
    this.codexPool.length = 0;

    for (const node of this.achievementPool) {
      node.claimBtnEl.removeEventListener("click", node.onClaimClick);
      if (node.unwatchIcon) {
        node.unwatchIcon();
        node.unwatchIcon = null;
      }
    }
    this.achievementPool.length = 0;

    for (const tab of this.modeTabs) {
      tab.buttonEl.removeEventListener("click", tab.onClick);
    }
    this.modeTabs.length = 0;

    for (const anom of this.dailyAnomalyPool) {
      if (anom.unwatchIcon) {
        anom.unwatchIcon();
        anom.unwatchIcon = null;
      }
    }
    this.dailyAnomalyPool.length = 0;

    this.wuxingIconEls.clear();
  }

  private updateTrueEndingSeal(clearedCount: number): void {
    if (clearedCount === this.lastTrueEndingClearedCount) {
      return;
    }
    this.lastTrueEndingClearedCount = clearedCount;
    const visible = clearedCount > 0;
    this.trueEndingSealEl.dataset.visible = visible ? "true" : "false";
    if (visible) {
      const label = `破界圣尊 ×${clearedCount}`;
      this.trueEndingSealTextEl.textContent = label;
      this.trueEndingSealEl.setAttribute(
        "aria-label",
        `${label}：已达成太初混沌渊真结局 ${clearedCount} 次`,
      );
    }
  }

  private switchHubTab(nextTab: HubTabId): void {
    if (nextTab === this.activeHubTab) {
      return;
    }
    this.activeHubTab = nextTab;
    for (const tab of this.hubTabs) {
      const active = tab.id === nextTab;
      if (active !== tab.active) {
        tab.active = active;
        tab.buttonEl.dataset.active = active ? "true" : "false";
        tab.buttonEl.setAttribute("aria-selected", active ? "true" : "false");
        tab.panelEl.dataset.active = active ? "true" : "false";
      }
    }
  }

  private setHubTabSub(tabId: HubTabId, subText: string): void {
    const tab = this.hubTabs.find((t) => t.id === tabId);
    if (!tab || tab.subText === subText) {
      return;
    }
    tab.subText = subText;
    tab.subEl.textContent = subText;
  }

  private switchCodexFilter(nextFilter: CodexFilterId): void {
    if (nextFilter === this.activeCodexFilter) {
      return;
    }
    this.activeCodexFilter = nextFilter;
    for (const node of this.codexFilters) {
      const selected = node.filterId === nextFilter;
      if (selected !== node.selected) {
        node.selected = selected;
        node.buttonEl.dataset.selected = selected ? "true" : "false";
        node.buttonEl.setAttribute("aria-selected", selected ? "true" : "false");
      }
    }
    this.renderCodexGrid(this.latestCodexEntries);
  }

  private updateRunModeSection(
    hub: HubStateSnapshot | null,
    characters: ReadonlyArray<HubCharacterOption>,
  ): void {
    const selectedMode: RunMode = hub?.selectedRunMode ?? "standard";
    const endlessBest = Math.max(
      0,
      Math.floor(
        typeof hub?.endlessBestFloor === "number" && Number.isFinite(hub.endlessBestFloor)
          ? hub.endlessBestFloor
          : 0,
      ),
    );
    const dateKey =
      typeof hub?.dailyDateKey === "string" && hub.dailyDateKey.trim().length > 0
        ? hub.dailyDateKey.trim()
        : "";
    const seedText =
      typeof hub?.dailySeed === "number" && Number.isFinite(hub.dailySeed)
        ? `#${Math.floor(hub.dailySeed)}`
        : "待推导";

    for (const tab of this.modeTabs) {
      const isSelected = tab.mode === selectedMode;
      if (isSelected !== tab.selected) {
        tab.selected = isSelected;
        tab.buttonEl.dataset.selected = isSelected ? "true" : "false";
        tab.buttonEl.setAttribute("aria-selected", isSelected ? "true" : "false");
      }

      let subText: string;
      if (tab.mode === "standard") {
        subText = "3 层飞升试炼";
      } else if (tab.mode === "endless") {
        subText = endlessBest > 0 ? `最高第 ${endlessBest} 层` : "暂未登塔";
      } else {
        subText = dateKey.length > 0 ? dateKey : "固定种子试炼";
      }
      if (subText !== tab.subText) {
        tab.subText = subText;
        tab.subEl.textContent = subText;
      }
    }

    if (selectedMode !== this.lastRunMode) {
      this.lastRunMode = selectedMode;
      this.modeDetailEl.dataset.mode = selectedMode;
      this.modeDescEl.textContent = RUN_MODE_META[selectedMode].summary;
      this.endlessBestBadgeEl.dataset.visible = selectedMode === "endless" ? "true" : "false";
      this.dailyBoxEl.dataset.visible = selectedMode === "daily" ? "true" : "false";
    }

    if (endlessBest !== this.lastEndlessBestFloor) {
      this.lastEndlessBestFloor = endlessBest;
      this.endlessBestBadgeEl.textContent =
        endlessBest > 0 ? `无尽最高纪录：第 ${endlessBest} 层` : "无尽最高纪录：暂未登塔";
    }

    const displayDate = dateKey.length > 0 ? dateKey : "今日";
    if (displayDate !== this.lastDailyDateKey) {
      this.lastDailyDateKey = displayDate;
      this.dailyDateValEl.textContent = displayDate;
    }

    if (seedText !== this.lastDailySeedText) {
      this.lastDailySeedText = seedText;
      this.dailySeedValEl.textContent = seedText;
    }

    if (selectedMode === "daily") {
      this.updateDailyAnomalies(hub?.dailyAnomalies ?? []);
      this.updateDailyRecords(hub?.dailyRecords ?? [], characters);
    }
  }

  private updateDailyAnomalies(
    anomalies: ReadonlyArray<TowerAnomalySnapshot>,
  ): void {
    while (this.dailyAnomalyPool.length < anomalies.length) {
      const badgeEl = this.doc.createElement("div");
      badgeEl.className = "rg-hub-daily-anom";

      const iconEl = this.doc.createElement("span");
      iconEl.className = "rg-spr rg-hub-daily-anom-icon";
      const fallbackEl = this.doc.createElement("span");
      fallbackEl.className = "rg-spr-fallback";
      fallbackEl.textContent = "劫";
      iconEl.appendChild(fallbackEl);

      const sevEl = this.doc.createElement("span");
      sevEl.className = "rg-hub-daily-anom-sev";

      const nameEl = this.doc.createElement("span");
      nameEl.className = "rg-hub-daily-anom-name";

      badgeEl.append(iconEl, sevEl, nameEl);
      this.dailyAnomaliesEl.appendChild(badgeEl);

      this.dailyAnomalyPool.push({
        badgeEl,
        iconEl,
        fallbackEl,
        nameEl,
        sevEl,
        unwatchIcon: null,
        id: "",
        name: "",
        description: "",
        severity: null,
        spriteKey: "",
      });
    }

    while (this.dailyAnomalyPool.length > anomalies.length) {
      const popped = this.dailyAnomalyPool.pop()!;
      if (popped.unwatchIcon) {
        popped.unwatchIcon();
        popped.unwatchIcon = null;
      }
      popped.badgeEl.remove();
    }

    for (let i = 0; i < anomalies.length; i++) {
      const anom = anomalies[i]!;
      const node = this.dailyAnomalyPool[i]!;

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
        node.sevEl.textContent = sevMeta.label;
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
            if (ok && node.spriteKey === spriteKey && !this.disposed) {
              node.iconEl.classList.add("rg-spr-loaded");
            }
          });
        } else {
          node.iconEl.style.backgroundImage = "";
        }
      }
    }
  }

  private updateDailyRecords(
    records: ReadonlyArray<DailyRecordSnapshot>,
    characters: ReadonlyArray<HubCharacterOption>,
  ): void {
    const charNameById = new Map<string, string>();
    for (const ch of characters) {
      charNameById.set(ch.id, ch.name);
    }

    const key =
      records.length === 0
        ? "empty"
        : records
            .map(
              (r) =>
                `${r.dateKey}:${r.characterId}:${charNameById.get(r.characterId) ?? ""}:${r.floorReached}:${r.enemiesDefeated}:${Math.floor(r.elapsedSec)}:${r.cleared ? 1 : 0}`,
            )
            .join("|");

    if (key === this.lastDailyRecordsKey) {
      return;
    }
    this.lastDailyRecordsKey = key;

    this.dailyRecordsListEl.replaceChildren();
    if (records.length === 0) {
      const emptyEl = this.doc.createElement("div");
      emptyEl.className = "rg-hub-daily-empty";
      emptyEl.textContent = "宗门玉简尚无每日天劫战绩，择日破劫即可铭刻芳名。";
      this.dailyRecordsListEl.appendChild(emptyEl);
      return;
    }

    const visibleRecords = records.slice(0, 5);
    for (let i = 0; i < visibleRecords.length; i++) {
      const rec = visibleRecords[i]!;
      const row = this.doc.createElement("div");
      row.className = "rg-hub-daily-row";
      row.dataset.cleared = rec.cleared ? "true" : "false";

      const rankEl = this.doc.createElement("span");
      rankEl.className = "rg-hub-daily-rank";
      rankEl.textContent = `#${i + 1}`;

      const dateEl = this.doc.createElement("span");
      dateEl.className = "rg-hub-daily-date";
      dateEl.textContent = rec.dateKey;

      const charEl = this.doc.createElement("span");
      charEl.className = "rg-hub-daily-char";
      charEl.textContent =
        charNameById.get(rec.characterId) ??
        CHARACTER_NAME_FALLBACK[rec.characterId] ??
        rec.characterId;

      const statsEl = this.doc.createElement("span");
      statsEl.className = "rg-hub-daily-stats";
      statsEl.textContent = `第${Math.max(1, Math.floor(rec.floorReached))}层 · 斩妖${Math.max(0, Math.floor(rec.enemiesDefeated))} · ${formatElapsedTime(rec.elapsedSec)}`;

      const statusEl = this.doc.createElement("span");
      statusEl.className = "rg-hub-daily-status";
      statusEl.textContent = rec.cleared ? "飞升通关" : "陨落止步";

      row.append(rankEl, dateEl, charEl, statsEl, statusEl);
      this.dailyRecordsListEl.appendChild(row);
    }
  }

  private updateHubNpcs(npcs: ReadonlyArray<HubNpcBlessingSnapshot>): void {
    const emptyVisible = npcs.length === 0 ? "true" : "false";
    if (this.npcEmptyEl.dataset.visible !== emptyVisible) {
      this.npcEmptyEl.dataset.visible = emptyVisible;
    }

    let rescuedCount = 0;
    for (const n of npcs) {
      if (n.rescued) rescuedCount += 1;
    }
    const npcProgress = `已入驻 ${rescuedCount}/${npcs.length} · 局前免费二选一`;
    if (npcProgress !== this.lastNpcProgress) {
      this.lastNpcProgress = npcProgress;
      this.npcCountEl.textContent = npcProgress;
    }

    while (this.npcPool.length < npcs.length) {
      const node = this.createNpcBlessingCardNode();
      this.npcGridEl.appendChild(node.cardEl);
      this.npcPool.push(node);
    }

    while (this.npcPool.length > npcs.length) {
      const popped = this.npcPool.pop()!;
      popped.cardEl.removeEventListener("click", popped.onClick);
      if (popped.unwatchPortrait) {
        popped.unwatchPortrait();
        popped.unwatchPortrait = null;
      }
      popped.cardEl.remove();
    }

    for (let i = 0; i < npcs.length; i++) {
      const npc = npcs[i]!;
      const node = this.npcPool[i]!;

      if (npc.npcId !== node.npcId || npc.blessingId !== node.blessingId) {
        node.npcId = npc.npcId;
        node.blessingId = npc.blessingId;
        node.cardEl.dataset.npcId = npc.npcId;
        node.cardEl.dataset.blessingId = npc.blessingId;
      }

      if (npc.npcName !== node.npcName) {
        node.npcName = npc.npcName;
        node.nameEl.textContent = npc.npcName;
        node.portraitFallbackEl.textContent =
          npc.npcName.length > 0 ? npc.npcName.slice(0, 1) : "仙";
      }

      if (npc.title !== node.title) {
        node.title = npc.title;
        node.titleEl.textContent = npc.title;
      }

      const spriteKey = `${npc.npcId}|${npc.spriteId}`;
      if (spriteKey !== node.spriteKey) {
        node.spriteKey = spriteKey;
        if (node.unwatchPortrait) {
          node.unwatchPortrait();
          node.unwatchPortrait = null;
        }
        node.portraitEl.classList.remove("rg-spr-loaded");
        const slice = resolveNpcOrEncounterIcon(npc.npcId, npc.spriteId);
        if (slice) {
          applySpriteSlice(node.portraitEl, slice.sheet, slice.col, slice.row);
          node.unwatchPortrait = this.preloader.watch(slice.sheet.relativePath, (ok) => {
            if (ok && node.spriteKey === spriteKey && !this.disposed) {
              node.portraitEl.classList.add("rg-spr-loaded");
            }
          });
        } else {
          node.portraitEl.style.backgroundImage = "";
        }
      }

      const stateChanged = npc.rescued !== node.rescued || npc.selected !== node.selected;
      const copyChanged =
        npc.blessingName !== node.blessingName ||
        npc.blessingDescription !== node.blessingDescription;

      if (stateChanged || copyChanged) {
        node.rescued = npc.rescued;
        node.selected = npc.selected;
        node.blessingName = npc.blessingName;
        node.blessingDescription = npc.blessingDescription;

        node.cardEl.dataset.rescued = npc.rescued ? "true" : "false";
        node.cardEl.dataset.selected = npc.rescued && npc.selected ? "true" : "false";
        node.cardEl.disabled = !npc.rescued;
        node.cardEl.setAttribute("aria-pressed", npc.rescued && npc.selected ? "true" : "false");

        if (!npc.rescued) {
          node.statusEl.textContent = "待秘境解救";
          node.blessingNameEl.textContent = `赐福未启 · ${npc.blessingName}`;
          node.blessingDescEl.textContent =
            "请于秘境奇遇神龛中解救入驻宗门大厅，即可解锁永久免费局前赐福。";
          node.cardEl.title = `${npc.title}${npc.npcName}尚未解救`;
        } else if (npc.selected) {
          node.statusEl.textContent = "已加持 · 免费";
          node.blessingNameEl.textContent = `免费赐福 · ${npc.blessingName}`;
          node.blessingDescEl.textContent = npc.blessingDescription;
          node.cardEl.title = `当前已选「${npc.blessingName}」（再次点击取消）`;
        } else {
          node.statusEl.textContent = "免费选用";
          node.blessingNameEl.textContent = `免费赐福 · ${npc.blessingName}`;
          node.blessingDescEl.textContent = npc.blessingDescription;
          node.cardEl.title = `点击启用${npc.npcName}的免费赐福「${npc.blessingName}」`;
        }
      }
    }
  }

  private createNpcBlessingCardNode(): NpcBlessingCardNode {
    const cardEl = this.doc.createElement("button");
    cardEl.type = "button";
    cardEl.className = "rg-hub-npc-card";
    cardEl.dataset.rescued = "false";
    cardEl.dataset.selected = "false";

    const topRow = this.doc.createElement("div");
    topRow.className = "rg-hub-npc-top";

    const portraitBox = this.doc.createElement("div");
    portraitBox.className = "rg-hub-npc-portrait-box";

    const portraitEl = this.doc.createElement("span");
    portraitEl.className = "rg-spr rg-hub-npc-portrait";
    const portraitFallbackEl = this.doc.createElement("span");
    portraitFallbackEl.className = "rg-spr-fallback";
    portraitEl.appendChild(portraitFallbackEl);
    portraitBox.appendChild(portraitEl);

    const headMeta = this.doc.createElement("div");
    headMeta.className = "rg-hub-npc-head";

    const nameRow = this.doc.createElement("div");
    nameRow.className = "rg-hub-npc-name-row";

    const nameEl = this.doc.createElement("span");
    nameEl.className = "rg-hub-npc-name";

    const titleEl = this.doc.createElement("span");
    titleEl.className = "rg-hub-npc-title";

    const statusEl = this.doc.createElement("span");
    statusEl.className = "rg-hub-npc-status";

    nameRow.append(nameEl, titleEl, statusEl);

    const blessingNameEl = this.doc.createElement("div");
    blessingNameEl.className = "rg-hub-npc-blessing-name";

    headMeta.append(nameRow, blessingNameEl);
    topRow.append(portraitBox, headMeta);

    const blessingDescEl = this.doc.createElement("div");
    blessingDescEl.className = "rg-hub-npc-blessing-desc";

    cardEl.append(topRow, blessingDescEl);

    const node: NpcBlessingCardNode = {
      cardEl,
      portraitEl,
      portraitFallbackEl,
      nameEl,
      titleEl,
      statusEl,
      blessingNameEl,
      blessingDescEl,
      onClick: () => {
        if (node.rescued !== true) {
          return;
        }
        const targetId = node.blessingId || node.npcId;
        this.callbacks.onSelectNpcBlessing?.(node.selected ? null : targetId);
      },
      unwatchPortrait: null,
      npcId: "",
      blessingId: "",
      npcName: "",
      title: "",
      blessingName: "",
      blessingDescription: "",
      spriteKey: "",
      rescued: null,
      selected: null,
    };

    cardEl.addEventListener("click", node.onClick);
    return node;
  }

  private updateHubPets(
    pets: ReadonlyArray<HubPetOption>,
    selectedPetId: string | null,
  ): void {
    const visible = pets.length > 0;
    if (visible !== this.lastPetSectionVisible) {
      this.lastPetSectionVisible = visible;
      this.petSectionEl.dataset.visible = visible ? "true" : "false";
    }

    const emptyVisible = pets.length === 0 ? "true" : "false";
    if (this.petEmptyEl.dataset.visible !== emptyVisible) {
      this.petEmptyEl.dataset.visible = emptyVisible;
    }

    if (!visible) {
      while (this.petPool.length > 0) {
        const popped = this.petPool.pop()!;
        popped.cardEl.removeEventListener("click", popped.onClick);
        if (popped.unwatchPortrait) {
          popped.unwatchPortrait();
          popped.unwatchPortrait = null;
        }
        this.wuxingIconEls.delete(popped.elIconEl);
        popped.cardEl.remove();
      }
      if (this.lastPetHasSelected !== false) {
        this.lastPetHasSelected = false;
        this.petClearBtnEl.dataset.visible = "false";
      }
      return;
    }

    let unlockedCount = 0;
    let selectedPetName = "";
    for (const p of pets) {
      if (p.unlocked) {
        unlockedCount += 1;
        if (p.selected || (selectedPetId !== null && p.id === selectedPetId)) {
          selectedPetName = p.name;
        }
      }
    }

    const hasSelected = selectedPetName.length > 0;
    if (hasSelected !== this.lastPetHasSelected) {
      this.lastPetHasSelected = hasSelected;
      this.petClearBtnEl.dataset.visible = hasSelected ? "true" : "false";
    }

    const progressText = hasSelected
      ? `已契约 ${unlockedCount}/${pets.length} · 随行：${selectedPetName}`
      : `已契约 ${unlockedCount}/${pets.length} · 当前不携带`;
    if (progressText !== this.lastPetProgress) {
      this.lastPetProgress = progressText;
      this.petCountEl.textContent = progressText;
    }

    while (this.petPool.length < pets.length) {
      const node = this.createPetCardNode();
      this.petGridEl.appendChild(node.cardEl);
      this.petPool.push(node);
    }

    while (this.petPool.length > pets.length) {
      const popped = this.petPool.pop()!;
      popped.cardEl.removeEventListener("click", popped.onClick);
      if (popped.unwatchPortrait) {
        popped.unwatchPortrait();
        popped.unwatchPortrait = null;
      }
      this.wuxingIconEls.delete(popped.elIconEl);
      popped.cardEl.remove();
    }

    for (let i = 0; i < pets.length; i++) {
      const pet = pets[i]!;
      const node = this.petPool[i]!;

      if (pet.id !== node.id) {
        node.id = pet.id;
        node.cardEl.dataset.petId = pet.id;
      }

      if (pet.name !== node.name) {
        node.name = pet.name;
        node.nameEl.textContent = pet.name;
        node.portraitFallbackEl.textContent =
          pet.name.length > 0 ? pet.name.slice(0, 1) : "宠";
      }

      if (pet.element !== node.element) {
        node.element = pet.element;
        const theme = WUXING_THEMES[pet.element];
        node.cardEl.dataset.element = pet.element;
        node.cardEl.style.setProperty("--rg-el-outline", theme.outlineColor);
        node.cardEl.style.setProperty("--rg-el-dark", theme.darkColor);
        node.elBadgeEl.style.setProperty("--rg-el-outline", theme.outlineColor);
        node.elFallbackEl.textContent = theme.shortLabel;
        node.elLabelEl.textContent = theme.label;
        if (theme.spriteCol !== null) {
          node.elIconEl.dataset.hasSprite = "true";
          applySpriteSlice(node.elIconEl, UI_SPRITE_SHEETS.wuxing, theme.spriteCol, 0);
          if (this.wuxingLoaded) {
            node.elIconEl.classList.add("rg-spr-loaded");
          } else {
            node.elIconEl.classList.remove("rg-spr-loaded");
          }
        } else {
          node.elIconEl.dataset.hasSprite = "false";
          node.elIconEl.style.backgroundImage = "";
          node.elIconEl.classList.remove("rg-spr-loaded");
        }
      }

      if (pet.spriteId !== node.spriteId) {
        node.spriteId = pet.spriteId;
        if (node.unwatchPortrait) {
          node.unwatchPortrait();
          node.unwatchPortrait = null;
        }
        node.portraitEl.classList.remove("rg-spr-loaded");
        const slice = resolvePetSprite(pet.spriteId || `spr_${pet.id}`, 1);
        if (slice) {
          applySpriteSlice(node.portraitEl, slice.sheet, slice.col, slice.row);
          node.unwatchPortrait = this.preloader.watch(slice.sheet.relativePath, (ok) => {
            if (ok && node.spriteId === pet.spriteId && !this.disposed) {
              node.portraitEl.classList.add("rg-spr-loaded");
            }
          });
        } else {
          node.portraitEl.style.backgroundImage = "";
        }
      }

      if (pet.abilitySummary !== node.abilitySummary) {
        node.abilitySummary = pet.abilitySummary;
        node.abilityEl.textContent = pet.abilitySummary;
      }

      const stagesText = `三阶演化：${pet.stageNames[0]} → ${pet.stageNames[1]} → ${pet.stageNames[2]}`;
      if (stagesText !== node.stagesText) {
        node.stagesText = stagesText;
        node.stagesEl.textContent = stagesText;
      }

      const isSelected =
        pet.unlocked &&
        (pet.selected || (selectedPetId !== null && pet.id === selectedPetId));
      const nextState: PetCardVisualState = pet.unlocked
        ? isSelected
          ? "selected"
          : "unlocked"
        : pet.canAfford
          ? "affordable"
          : "locked";
      const safeCost = Math.max(0, Math.floor(pet.costDaoEssence));

      if (nextState !== node.state || safeCost !== node.costDaoEssence) {
        node.state = nextState;
        node.costDaoEssence = safeCost;
        node.cardEl.dataset.state = nextState;
        node.cardEl.dataset.unlocked = pet.unlocked ? "true" : "false";
        node.cardEl.dataset.selected = isSelected ? "true" : "false";
        node.cardEl.disabled = nextState === "locked";
        node.cardEl.setAttribute("aria-pressed", isSelected ? "true" : "false");

        if (nextState === "selected") {
          node.stateBadgeEl.textContent = "随行出战";
          node.cardEl.title = `当前随行灵宠：${pet.name}（再次点击取消随行）`;
        } else if (nextState === "unlocked") {
          node.stateBadgeEl.textContent = "点击随行";
          node.cardEl.title = `点击携带「${pet.name}」随行出征`;
        } else if (nextState === "affordable") {
          node.stateBadgeEl.textContent = `契约 · ${safeCost} 道源`;
          node.cardEl.title = `消耗 ${safeCost} 道源领养五行灵宠「${pet.name}」`;
        } else {
          node.stateBadgeEl.textContent = `需 ${safeCost} 道源`;
          node.cardEl.title = `道源不足，需要 ${safeCost} 道源领养「${pet.name}」`;
        }
      }
    }
  }

  private createPetCardNode(): PetCardNode {
    const cardEl = this.doc.createElement("button");
    cardEl.type = "button";
    cardEl.className = "rg-hub-pet-card";
    cardEl.setAttribute("role", "listitem");
    cardEl.dataset.state = "locked";
    cardEl.dataset.unlocked = "false";
    cardEl.dataset.selected = "false";

    const topRow = this.doc.createElement("div");
    topRow.className = "rg-hub-pet-top";

    const portraitBox = this.doc.createElement("div");
    portraitBox.className = "rg-hub-pet-portrait-box";

    const portraitEl = this.doc.createElement("span");
    portraitEl.className = "rg-spr rg-hub-pet-portrait";
    const portraitFallbackEl = this.doc.createElement("span");
    portraitFallbackEl.className = "rg-spr-fallback";
    portraitFallbackEl.textContent = "宠";
    portraitEl.appendChild(portraitFallbackEl);
    portraitBox.appendChild(portraitEl);

    const headMeta = this.doc.createElement("div");
    headMeta.className = "rg-hub-pet-head";

    const titleLine = this.doc.createElement("div");
    titleLine.className = "rg-hub-pet-title-line";

    const nameEl = this.doc.createElement("div");
    nameEl.className = "rg-hub-pet-name";

    const stateBadgeEl = this.doc.createElement("span");
    stateBadgeEl.className = "rg-hub-pet-state";

    titleLine.append(nameEl, stateBadgeEl);

    const elBadgeEl = this.doc.createElement("span");
    elBadgeEl.className = "rg-hub-root-badge rg-hub-pet-el-badge";

    const elIconEl = this.doc.createElement("span");
    elIconEl.className = "rg-spr rg-hub-root-icon";
    const elFallbackEl = this.doc.createElement("span");
    elFallbackEl.className = "rg-spr-fallback";
    elIconEl.appendChild(elFallbackEl);
    this.wuxingIconEls.add(elIconEl);

    const elLabelEl = this.doc.createElement("span");
    elLabelEl.className = "rg-hub-root-text";

    elBadgeEl.append(elIconEl, elLabelEl);

    headMeta.append(titleLine, elBadgeEl);
    topRow.append(portraitBox, headMeta);

    const abilityEl = this.doc.createElement("div");
    abilityEl.className = "rg-hub-pet-ability";

    const stagesEl = this.doc.createElement("div");
    stagesEl.className = "rg-hub-pet-stages";

    cardEl.append(topRow, abilityEl, stagesEl);

    const node: PetCardNode = {
      cardEl,
      portraitEl,
      portraitFallbackEl,
      elBadgeEl,
      elIconEl,
      elFallbackEl,
      elLabelEl,
      nameEl,
      stateBadgeEl,
      abilityEl,
      stagesEl,
      onClick: () => {
        if (!node.id || node.state === "locked" || node.state === null) {
          return;
        }
        if (node.state === "affordable") {
          this.callbacks.onUnlockPet?.(node.id);
          return;
        }
        if (node.state === "selected") {
          this.callbacks.onSelectPet?.(null);
          return;
        }
        this.callbacks.onSelectPet?.(node.id);
      },
      unwatchPortrait: null,
      id: "",
      name: "",
      element: null,
      spriteId: "",
      costDaoEssence: -1,
      abilitySummary: "",
      stagesText: "",
      state: null,
    };

    cardEl.addEventListener("click", node.onClick);
    return node;
  }

  private updateCharacters(
    characters: ReadonlyArray<HubCharacterOption>,
    selectedCharacterId: string,
    selectedRunMode: RunMode,
    activeBlessing: HubNpcBlessingSnapshot | null,
    selectedPetName: string | null,
  ): void {
    const emptyVisible = characters.length === 0 ? "true" : "false";
    if (this.rosterEmptyEl.dataset.visible !== emptyVisible) {
      this.rosterEmptyEl.dataset.visible = emptyVisible;
    }

    while (this.characterPool.length < characters.length) {
      const node = this.createCharacterCardNode();
      this.rosterGridEl.appendChild(node.cardEl);
      this.characterPool.push(node);
    }

    while (this.characterPool.length > characters.length) {
      const popped = this.characterPool.pop()!;
      popped.cardEl.removeEventListener("click", popped.onClick);
      if (popped.unwatchPortrait) {
        popped.unwatchPortrait();
        popped.unwatchPortrait = null;
      }
      this.wuxingIconEls.delete(popped.rootIconEl);
      popped.cardEl.remove();
    }

    let selectedChar: HubCharacterOption | null = null;

    for (let i = 0; i < characters.length; i++) {
      const ch = characters[i]!;
      const node = this.characterPool[i]!;
      const isSelected = ch.id === selectedCharacterId;
      if (isSelected) {
        selectedChar = ch;
      }

      if (ch.id !== node.id) {
        node.id = ch.id;
        node.cardEl.dataset.characterId = ch.id;
      }

      if (ch.name !== node.name) {
        node.name = ch.name;
        node.nameEl.textContent = ch.name;
        node.portraitFallbackEl.textContent =
          ch.name.length > 0 ? ch.name.slice(0, 1) : "修";
      }

      if (ch.sectTitle !== node.sectTitle) {
        node.sectTitle = ch.sectTitle;
        node.sectTitleEl.textContent = ch.sectTitle;
      }

      if (ch.spiritRoot !== node.spiritRoot) {
        node.spiritRoot = ch.spiritRoot;
        const theme = WUXING_THEMES[ch.spiritRoot];
        node.cardEl.style.setProperty("--rg-el-outline", theme.outlineColor);
        node.cardEl.style.setProperty("--rg-el-dark", theme.darkColor);
        node.rootBadgeEl.style.setProperty("--rg-el-outline", theme.outlineColor);
        node.rootFallbackEl.textContent = theme.shortLabel;
        node.rootTextEl.textContent = `${theme.shortLabel}灵`;
        if (theme.spriteCol !== null) {
          node.rootIconEl.dataset.hasSprite = "true";
          applySpriteSlice(node.rootIconEl, UI_SPRITE_SHEETS.wuxing, theme.spriteCol, 0);
          if (this.wuxingLoaded) {
            node.rootIconEl.classList.add("rg-spr-loaded");
          }
        } else {
          node.rootIconEl.dataset.hasSprite = "false";
          node.rootIconEl.style.backgroundImage = "";
          node.rootIconEl.classList.remove("rg-spr-loaded");
        }
      }

      if (ch.spriteId !== node.spriteId) {
        node.spriteId = ch.spriteId;
        if (node.unwatchPortrait) {
          node.unwatchPortrait();
          node.unwatchPortrait = null;
        }
        node.portraitEl.classList.remove("rg-spr-loaded");
        const desc = resolveSpriteDescriptor(ch.spriteId, "character");
        if (desc) {
          applySpriteSlice(node.portraitEl, desc, 0, 0);
          node.unwatchPortrait = this.preloader.watch(desc.relativePath, (ok) => {
            if (ok && node.spriteId === ch.spriteId) {
              node.portraitEl.classList.add("rg-spr-loaded");
            }
          });
        } else {
          node.portraitEl.style.backgroundImage = "";
        }
      }

      const vitalsText = formatCharacterVitals(ch);
      if (vitalsText !== node.vitalsText) {
        node.vitalsText = vitalsText;
        node.vitalsEl.textContent = vitalsText;
      }

      const loadoutText = `本命：${ch.starterWeaponName} · 主动：${ch.activeItemName}`;
      if (loadoutText !== node.loadoutText) {
        node.loadoutText = loadoutText;
        node.loadoutEl.textContent = loadoutText;
      }

      if (ch.passiveSummary !== node.passiveText) {
        node.passiveText = ch.passiveSummary;
        node.passiveEl.textContent = ch.passiveSummary;
      }

      if (ch.unlocked !== node.unlocked || isSelected !== node.selected) {
        node.unlocked = ch.unlocked;
        node.selected = isSelected;
        node.cardEl.dataset.unlocked = ch.unlocked ? "true" : "false";
        node.cardEl.dataset.selected = isSelected && ch.unlocked ? "true" : "false";
        node.cardEl.disabled = !ch.unlocked;
        node.cardEl.setAttribute("aria-pressed", isSelected && ch.unlocked ? "true" : "false");
        if (!ch.unlocked) {
          node.stateBadgeEl.textContent = "未解锁 · 宝库解锁";
          node.cardEl.title = `${ch.name}尚未解锁，请在宗门宝库消耗道源解锁`;
        } else if (isSelected) {
          node.stateBadgeEl.textContent = "已点将";
          node.cardEl.title = `当前已选修士：${ch.name}`;
        } else {
          node.stateBadgeEl.textContent = "可点将";
          node.cardEl.title = `点击切换出征修士为${ch.name}`;
        }
      }
    }

    const canStart = selectedChar !== null && selectedChar.unlocked;
    const modeLabel = RUN_MODE_META[selectedRunMode].label;
    const petPart = selectedPetName ? ` · 灵宠：${selectedPetName}` : "";
    const blessingPart = activeBlessing ? ` · 赐福：${activeBlessing.blessingName}` : "";
    const summaryName = selectedChar ? selectedChar.name : "未选择修士";
    const summaryMeta = selectedChar
      ? `${modeLabel} · ${selectedChar.sectTitle} · ${selectedChar.starterWeaponName}${petPart}${blessingPart}`
      : `${modeLabel} · 请先选择一名已解锁修士`;

    if (summaryName !== this.lastSelectedSummary) {
      this.lastSelectedSummary = summaryName;
      this.selectedSummaryNameEl.textContent = summaryName;
    }
    if (summaryMeta !== this.lastSelectedMeta) {
      this.lastSelectedMeta = summaryMeta;
      this.selectedSummaryMetaEl.textContent = summaryMeta;
    }
    if (canStart !== this.lastStartEnabled) {
      this.lastStartEnabled = canStart;
      this.startRunBtnEl.disabled = !canStart;
      this.startRunBtnEl.dataset.disabled = canStart ? "false" : "true";
    }
  }

  private createCharacterCardNode(): CharacterCardNode {
    const cardEl = this.doc.createElement("button");
    cardEl.type = "button";
    cardEl.className = "rg-hub-char-card";
    cardEl.dataset.unlocked = "true";
    cardEl.dataset.selected = "false";

    const topRow = this.doc.createElement("div");
    topRow.className = "rg-hub-char-top";

    const portraitBox = this.doc.createElement("div");
    portraitBox.className = "rg-hub-char-portrait-box";

    const portraitEl = this.doc.createElement("span");
    portraitEl.className = "rg-spr rg-hub-char-portrait";
    const portraitFallbackEl = this.doc.createElement("span");
    portraitFallbackEl.className = "rg-spr-fallback";
    portraitEl.appendChild(portraitFallbackEl);
    portraitBox.appendChild(portraitEl);

    const headMeta = this.doc.createElement("div");
    headMeta.className = "rg-hub-char-head";

    const titleLine = this.doc.createElement("div");
    titleLine.className = "rg-hub-char-title-line";

    const nameEl = this.doc.createElement("div");
    nameEl.className = "rg-hub-char-name";

    const stateBadgeEl = this.doc.createElement("span");
    stateBadgeEl.className = "rg-hub-char-state";

    titleLine.append(nameEl, stateBadgeEl);

    const subLine = this.doc.createElement("div");
    subLine.className = "rg-hub-char-subline";

    const rootBadgeEl = this.doc.createElement("span");
    rootBadgeEl.className = "rg-hub-root-badge";

    const rootIconEl = this.doc.createElement("span");
    rootIconEl.className = "rg-spr rg-hub-root-icon";
    const rootFallbackEl = this.doc.createElement("span");
    rootFallbackEl.className = "rg-spr-fallback";
    rootIconEl.appendChild(rootFallbackEl);
    this.wuxingIconEls.add(rootIconEl);

    const rootTextEl = this.doc.createElement("span");
    rootTextEl.className = "rg-hub-root-text";

    rootBadgeEl.append(rootIconEl, rootTextEl);

    const sectTitleEl = this.doc.createElement("div");
    sectTitleEl.className = "rg-hub-char-sect";

    subLine.append(rootBadgeEl, sectTitleEl);

    const vitalsEl = this.doc.createElement("div");
    vitalsEl.className = "rg-hub-char-vitals";

    headMeta.append(titleLine, subLine, vitalsEl);
    topRow.append(portraitBox, headMeta);

    const loadoutEl = this.doc.createElement("div");
    loadoutEl.className = "rg-hub-char-loadout";

    const passiveEl = this.doc.createElement("div");
    passiveEl.className = "rg-hub-char-passive";

    cardEl.append(topRow, loadoutEl, passiveEl);

    const node: CharacterCardNode = {
      cardEl,
      portraitEl,
      portraitFallbackEl,
      rootBadgeEl,
      rootIconEl,
      rootFallbackEl,
      rootTextEl,
      nameEl,
      sectTitleEl,
      stateBadgeEl,
      vitalsEl,
      loadoutEl,
      passiveEl,
      onClick: () => {
        if (!node.unlocked || !node.id) {
          return;
        }
        this.callbacks.onSelectCharacter?.(node.id);
      },
      unwatchPortrait: null,
      id: "",
      name: "",
      sectTitle: "",
      spiritRoot: null,
      spriteId: "",
      vitalsText: "",
      loadoutText: "",
      passiveText: "",
      unlocked: null,
      selected: null,
    };

    cardEl.addEventListener("click", node.onClick);
    return node;
  }

  private updateMetaUnlocks(unlocks: ReadonlyArray<MetaUnlockOption>): void {
    const emptyVisible = unlocks.length === 0 ? "true" : "false";
    if (this.vaultEmptyEl.dataset.visible !== emptyVisible) {
      this.vaultEmptyEl.dataset.visible = emptyVisible;
    }

    let unlockedCount = 0;
    for (const u of unlocks) {
      if (u.unlocked) unlockedCount += 1;
    }
    const progressText = `已解锁 ${unlockedCount}/${unlocks.length}`;
    if (progressText !== this.lastVaultProgress) {
      this.lastVaultProgress = progressText;
      this.vaultCountEl.textContent = progressText;
    }
    this.setHubTabSub("vault", `${unlockedCount}/${unlocks.length}`);

    while (this.unlockPool.length < unlocks.length) {
      const node = this.createMetaUnlockCardNode();
      this.vaultListEl.appendChild(node.cardEl);
      this.unlockPool.push(node);
    }

    while (this.unlockPool.length > unlocks.length) {
      const popped = this.unlockPool.pop()!;
      popped.cardEl.removeEventListener("click", popped.onClick);
      if (popped.unwatchIcon) {
        popped.unwatchIcon();
        popped.unwatchIcon = null;
      }
      popped.cardEl.remove();
    }

    for (let i = 0; i < unlocks.length; i++) {
      const item = unlocks[i]!;
      const node = this.unlockPool[i]!;

      if (item.id !== node.id) {
        node.id = item.id;
        node.cardEl.dataset.unlockId = item.id;
      }

      if (item.name !== node.name) {
        node.name = item.name;
        node.nameEl.textContent = item.name;
      }

      if (item.description !== node.description) {
        node.description = item.description;
        node.descEl.textContent = item.description;
      }

      const categoryChanged = item.category !== node.category;
      if (categoryChanged) {
        node.category = item.category;
        const catMeta = META_UNLOCK_CATEGORY_META[item.category];
        node.categoryEl.textContent = catMeta.label;
        node.categoryEl.style.setProperty("--rg-cat-color", catMeta.color);
        node.iconFallbackEl.textContent = catMeta.glyph;
      }

      if (item.spriteId !== node.spriteId || categoryChanged) {
        node.spriteId = item.spriteId;
        if (node.unwatchIcon) {
          node.unwatchIcon();
          node.unwatchIcon = null;
        }
        node.iconEl.classList.remove("rg-spr-loaded");
        const desc = resolveMetaUnlockSprite(item.spriteId, item.category);
        if (desc) {
          const maxDim = Math.max(desc.frameWidthPx, desc.frameHeightPx);
          const scale = maxDim <= 16 ? 2 : maxDim <= 24 ? 1.5 : 1.25;
          node.iconEl.style.width = `${Math.round(desc.frameWidthPx * scale)}px`;
          node.iconEl.style.height = `${Math.round(desc.frameHeightPx * scale)}px`;
          applySpriteSlice(node.iconEl, desc, 0, 0);
          node.unwatchIcon = this.preloader.watch(desc.relativePath, (ok) => {
            if (ok && node.spriteId === item.spriteId) {
              node.iconEl.classList.add("rg-spr-loaded");
            }
          });
        } else {
          node.iconEl.style.backgroundImage = "";
        }
      }

      const nextState: "unlocked" | "affordable" | "locked" = item.unlocked
        ? "unlocked"
        : item.canAfford
          ? "affordable"
          : "locked";

      if (nextState !== node.state || item.cost !== node.cost) {
        node.state = nextState;
        node.cost = item.cost;
        node.cardEl.dataset.state = nextState;
        const canBuy = nextState === "affordable";
        node.cardEl.disabled = !canBuy;
        if (nextState === "unlocked") {
          node.statusEl.textContent = "已解锁";
          node.cardEl.title = `${item.name}（已解锁）`;
        } else if (nextState === "affordable") {
          node.statusEl.textContent = `解锁 · ${item.cost} 道源`;
          node.cardEl.title = `消耗 ${item.cost} 道源解锁「${item.name}」`;
        } else {
          node.statusEl.textContent = `需 ${item.cost} 道源`;
          node.cardEl.title = `道源不足，需要 ${item.cost} 道源解锁「${item.name}」`;
        }
      }
    }
  }

  private createMetaUnlockCardNode(): MetaUnlockCardNode {
    const cardEl = this.doc.createElement("button");
    cardEl.type = "button";
    cardEl.className = "rg-hub-vault-card";
    cardEl.dataset.state = "locked";

    const iconBox = this.doc.createElement("div");
    iconBox.className = "rg-hub-vault-icon-box";

    const iconEl = this.doc.createElement("span");
    iconEl.className = "rg-spr rg-hub-vault-icon";
    const iconFallbackEl = this.doc.createElement("span");
    iconFallbackEl.className = "rg-spr-fallback";
    iconEl.appendChild(iconFallbackEl);
    iconBox.appendChild(iconEl);

    const copyEl = this.doc.createElement("div");
    copyEl.className = "rg-hub-vault-copy";

    const titleRow = this.doc.createElement("div");
    titleRow.className = "rg-hub-vault-title-row";

    const categoryEl = this.doc.createElement("span");
    categoryEl.className = "rg-hub-vault-cat";

    const nameEl = this.doc.createElement("div");
    nameEl.className = "rg-hub-vault-name";

    titleRow.append(categoryEl, nameEl);

    const descEl = this.doc.createElement("div");
    descEl.className = "rg-hub-vault-desc";

    copyEl.append(titleRow, descEl);

    const statusEl = this.doc.createElement("span");
    statusEl.className = "rg-hub-vault-status";

    cardEl.append(iconBox, copyEl, statusEl);

    const node: MetaUnlockCardNode = {
      cardEl,
      iconEl,
      iconFallbackEl,
      categoryEl,
      nameEl,
      descEl,
      statusEl,
      onClick: () => {
        if (node.state !== "affordable" || !node.id) {
          return;
        }
        this.callbacks.onPurchaseMetaUnlock?.(node.id);
      },
      unwatchIcon: null,
      id: "",
      name: "",
      description: "",
      cost: -1,
      category: null,
      spriteId: "",
      state: null,
    };

    cardEl.addEventListener("click", node.onClick);
    return node;
  }

  private updateCodex(entries: ReadonlyArray<CodexEntrySnapshot>): void {
    this.latestCodexEntries = entries;

    const total = entries.length;
    let discovered = 0;
    const perCatTotal: Record<CodexCategory, number> = {
      weapon: 0,
      enemy: 0,
      boss: 0,
      synergy: 0,
      art: 0,
      anomaly: 0,
      pet: 0,
    };
    const perCatDiscovered: Record<CodexCategory, number> = {
      weapon: 0,
      enemy: 0,
      boss: 0,
      synergy: 0,
      art: 0,
      anomaly: 0,
      pet: 0,
    };

    for (const entry of entries) {
      perCatTotal[entry.category] += 1;
      if (entry.discovered) {
        discovered += 1;
        perCatDiscovered[entry.category] += 1;
      }
    }

    const pct = total > 0 ? Math.round((discovered / total) * 100) : 0;
    const summaryText = `已收录 ${discovered} / ${total} (${pct}%)`;
    if (summaryText !== this.lastCodexSummaryText) {
      this.lastCodexSummaryText = summaryText;
      this.codexProgressTextEl.textContent = summaryText;
    }
    if (pct !== this.lastCodexBarPct) {
      this.lastCodexBarPct = pct;
      this.codexProgressFillEl.style.width = `${pct}%`;
    }
    this.setHubTabSub("codex", `${discovered}/${total}`);

    for (const fNode of this.codexFilters) {
      const nextCount =
        fNode.filterId === "all"
          ? `${discovered}/${total}`
          : `${perCatDiscovered[fNode.filterId]}/${perCatTotal[fNode.filterId]}`;
      if (nextCount !== fNode.countText) {
        fNode.countText = nextCount;
        fNode.countEl.textContent = nextCount;
      }
    }

    this.renderCodexGrid(entries);
  }

  private renderCodexGrid(entries: ReadonlyArray<CodexEntrySnapshot>): void {
    const filtered =
      this.activeCodexFilter === "all"
        ? entries
        : entries.filter((e) => e.category === this.activeCodexFilter);

    const emptyVisible = filtered.length === 0 ? "true" : "false";
    if (this.codexEmptyEl.dataset.visible !== emptyVisible) {
      this.codexEmptyEl.dataset.visible = emptyVisible;
    }

    while (this.codexPool.length < filtered.length) {
      const node = this.createCodexCardNode();
      this.codexGridEl.appendChild(node.cardEl);
      this.codexPool.push(node);
    }

    while (this.codexPool.length > filtered.length) {
      const popped = this.codexPool.pop()!;
      if (popped.unwatchIcon) {
        popped.unwatchIcon();
        popped.unwatchIcon = null;
      }
      popped.cardEl.remove();
    }

    for (let i = 0; i < filtered.length; i++) {
      const entry = filtered[i]!;
      const node = this.codexPool[i]!;

      if (entry.id !== node.id) {
        node.id = entry.id;
        node.cardEl.dataset.codexId = entry.id;
      }

      if (entry.category !== node.category) {
        node.category = entry.category;
        const catMeta = CODEX_CATEGORY_META[entry.category];
        node.cardEl.dataset.category = entry.category;
        node.catEl.textContent = catMeta.label;
        node.catEl.style.setProperty("--rg-codex-cat", catMeta.accentColor);
      }

      if (entry.element !== node.element) {
        node.element = entry.element;
        const theme = WUXING_THEMES[entry.element];
        node.elTagEl.textContent = theme.shortLabel;
        node.elTagEl.style.setProperty("--rg-el-outline", theme.outlineColor);
        node.elTagEl.style.setProperty("--rg-el-dark", theme.darkColor);
      }

      const isSecretBoss = entry.id === "boss_taichu_chaos_sovereign";
      if (isSecretBoss !== node.secretBoss) {
        node.secretBoss = isSecretBoss;
        node.cardEl.dataset.secretBoss = isSecretBoss ? "true" : "false";
      }

      if (entry.discovered !== node.discovered) {
        node.discovered = entry.discovered;
        node.cardEl.dataset.discovered = entry.discovered ? "true" : "false";
      }

      const nameText = entry.discovered ? entry.name : "???";
      if (nameText !== node.nameText) {
        node.nameText = nameText;
        node.nameEl.textContent = nameText;
        node.iconFallbackEl.textContent = entry.discovered
          ? entry.name.length > 0
            ? entry.name.slice(0, 1)
            : CODEX_CATEGORY_META[entry.category].glyph
          : "?";
      }

      const summaryText = entry.discovered
        ? entry.summary
        : isSecretBoss
          ? "隐藏终极妖尊 · 尚未遭遇，待入太初混沌渊探寻收录。"
          : entry.category === "pet"
            ? "尚未契约，待于宗门大厅灵宠契约区领养或随行出战收录。"
            : "尚未遭遇，待入秘境探寻收录。";
      if (summaryText !== node.summaryText) {
        node.summaryText = summaryText;
        node.summaryEl.textContent = summaryText;
      }

      const countText =
        entry.discovered && typeof entry.count === "number" && Number.isFinite(entry.count)
          ? `${CODEX_CATEGORY_META[entry.category].countVerb} ${Math.max(0, Math.floor(entry.count))} 次`
          : entry.discovered
            ? "已收录"
            : "未遭遇";
      if (countText !== node.countText) {
        node.countText = countText;
        node.countEl.textContent = countText;
      }

      const spriteKey = `${entry.category}|${entry.id}|${entry.spriteId}|${entry.element}`;
      if (spriteKey !== node.spriteKey) {
        node.spriteKey = spriteKey;
        if (node.unwatchIcon) {
          node.unwatchIcon();
          node.unwatchIcon = null;
        }
        node.iconEl.classList.remove("rg-spr-loaded");
        const slice = resolveCodexSprite(entry);
        if (slice) {
          const maxDim = Math.max(slice.sheet.frameWidthPx, slice.sheet.frameHeightPx);
          const scale = maxDim <= 16 ? 2 : maxDim <= 24 ? 1.5 : 0.85;
          node.iconEl.style.width = `${Math.round(slice.sheet.frameWidthPx * scale)}px`;
          node.iconEl.style.height = `${Math.round(slice.sheet.frameHeightPx * scale)}px`;
          applySpriteSlice(node.iconEl, slice.sheet, slice.col, slice.row);
          node.unwatchIcon = this.preloader.watch(slice.sheet.relativePath, (ok) => {
            if (ok && node.spriteKey === spriteKey && !this.disposed) {
              node.iconEl.classList.add("rg-spr-loaded");
            }
          });
        } else {
          node.iconEl.style.backgroundImage = "";
        }
      }
    }
  }

  private createCodexCardNode(): CodexCardNode {
    const cardEl = this.doc.createElement("div");
    cardEl.className = "rg-hub-codex-card";
    cardEl.dataset.discovered = "false";

    const iconBox = this.doc.createElement("div");
    iconBox.className = "rg-hub-codex-icon-box";

    const iconEl = this.doc.createElement("span");
    iconEl.className = "rg-spr rg-hub-codex-icon";
    const iconFallbackEl = this.doc.createElement("span");
    iconFallbackEl.className = "rg-spr-fallback";
    iconFallbackEl.textContent = "?";
    iconEl.appendChild(iconFallbackEl);
    iconBox.appendChild(iconEl);

    const copy = this.doc.createElement("div");
    copy.className = "rg-hub-codex-copy";

    const headRow = this.doc.createElement("div");
    headRow.className = "rg-hub-codex-head";

    const catEl = this.doc.createElement("span");
    catEl.className = "rg-hub-codex-cat";

    const elTagEl = this.doc.createElement("span");
    elTagEl.className = "rg-hub-codex-el";

    const countEl = this.doc.createElement("span");
    countEl.className = "rg-hub-codex-count";

    headRow.append(catEl, elTagEl, countEl);

    const nameEl = this.doc.createElement("div");
    nameEl.className = "rg-hub-codex-name";

    const summaryEl = this.doc.createElement("div");
    summaryEl.className = "rg-hub-codex-summary";

    copy.append(headRow, nameEl, summaryEl);
    cardEl.append(iconBox, copy);

    return {
      cardEl,
      iconEl,
      iconFallbackEl,
      catEl,
      elTagEl,
      nameEl,
      summaryEl,
      countEl,
      unwatchIcon: null,
      id: "",
      category: null,
      element: null,
      discovered: null,
      secretBoss: null,
      nameText: "",
      summaryText: "",
      countText: "",
      spriteKey: "",
    };
  }

  private updateAchievements(
    achievements: ReadonlyArray<AchievementSnapshot>,
    unclaimedCount: number,
  ): void {
    const emptyVisible = achievements.length === 0 ? "true" : "false";
    if (this.achEmptyEl.dataset.visible !== emptyVisible) {
      this.achEmptyEl.dataset.visible = emptyVisible;
    }

    let unlockedCount = 0;
    let claimedCount = 0;
    for (const ach of achievements) {
      if (ach.unlocked) unlockedCount += 1;
      if (ach.claimed) claimedCount += 1;
    }

    const safeUnclaimed = Math.max(0, Math.floor(unclaimedCount));
    if (safeUnclaimed !== this.lastUnclaimedAchCount) {
      this.lastUnclaimedAchCount = safeUnclaimed;
      const showBadge = safeUnclaimed > 0;
      this.achTabBadgeEl.dataset.visible = showBadge ? "true" : "false";
      this.achTabBadgeEl.textContent = showBadge ? String(safeUnclaimed) : "0";
      this.achUnclaimedChipEl.dataset.visible = showBadge ? "true" : "false";
      this.achUnclaimedChipEl.textContent = showBadge ? `待领 ${safeUnclaimed} 项道源` : "";
    }

    const summaryText = `已达成 ${unlockedCount}/${achievements.length} · 已领取 ${claimedCount}`;
    if (summaryText !== this.lastAchSummaryText) {
      this.lastAchSummaryText = summaryText;
      this.achSummaryTextEl.textContent = summaryText;
    }
    this.setHubTabSub("achievements", `${unlockedCount}/${achievements.length}`);

    while (this.achievementPool.length < achievements.length) {
      const node = this.createAchievementCardNode();
      this.achListEl.appendChild(node.cardEl);
      this.achievementPool.push(node);
    }

    while (this.achievementPool.length > achievements.length) {
      const popped = this.achievementPool.pop()!;
      popped.claimBtnEl.removeEventListener("click", popped.onClaimClick);
      if (popped.unwatchIcon) {
        popped.unwatchIcon();
        popped.unwatchIcon = null;
      }
      popped.cardEl.remove();
    }

    for (let i = 0; i < achievements.length; i++) {
      const ach = achievements[i]!;
      const node = this.achievementPool[i]!;

      if (ach.id !== node.id) {
        node.id = ach.id;
        node.cardEl.dataset.achievementId = ach.id;
      }

      const isUltimate = ULTIMATE_HIDDEN_ACHIEVEMENT_IDS.has(ach.id);
      const isHiddenLocked =
        !ach.unlocked &&
        (ach.name === "???" || KNOWN_HIDDEN_ACHIEVEMENT_IDS.has(ach.id));

      if (isUltimate !== node.ultimate) {
        node.ultimate = isUltimate;
        node.cardEl.dataset.ultimate = isUltimate ? "true" : "false";
      }
      if (isHiddenLocked !== node.hiddenLocked) {
        node.hiddenLocked = isHiddenLocked;
        node.cardEl.dataset.hidden = isHiddenLocked ? "true" : "false";
      }

      const displayName = isHiddenLocked ? "???" : ach.name;
      if (displayName !== node.name) {
        node.name = displayName;
        node.nameEl.textContent = displayName;
        node.iconFallbackEl.textContent = isHiddenLocked
          ? "?"
          : ach.name.length > 0
            ? ach.name.slice(0, 1)
            : "勋";
      }

      const displayDesc = isHiddenLocked
        ? ach.name === "???" && ach.description.length > 0
          ? ach.description
          : isUltimate
            ? "隐藏太初终极成就 · 达成后揭晓"
            : "隐藏修仙成就 · 达成后揭晓"
        : ach.description;
      if (displayDesc !== node.description) {
        node.description = displayDesc;
        node.descEl.textContent = displayDesc;
      }

      if (ach.category !== node.category) {
        node.category = ach.category;
        const catMeta = resolveAchievementCategoryMeta(ach.category);
        node.catEl.textContent = catMeta.label;
        node.catEl.style.setProperty("--rg-ach-cat", catMeta.accentColor);
      }

      const safeReward = Math.max(0, Math.floor(ach.rewardDaoEssence));
      if (safeReward !== node.rewardDaoEssence) {
        node.rewardDaoEssence = safeReward;
        node.rewardEl.textContent = `+${safeReward} 道源`;
      }

      const safeTarget = Math.max(1, Math.floor(ach.target));
      const safeProgress = Math.max(0, Math.floor(ach.progress));
      const clampedProg = Math.min(safeProgress, safeTarget);
      const barPct = Math.round(clamp01(clampedProg / safeTarget) * 100);
      const progressKey = `${clampedProg}/${safeTarget}`;
      if (progressKey !== node.progressKey) {
        node.progressKey = progressKey;
        node.progressTextEl.textContent = progressKey;
      }
      if (barPct !== node.barPct) {
        node.barPct = barPct;
        node.progressFillEl.style.width = `${barPct}%`;
      }

      const nextState: "locked" | "claimable" | "claimed" = ach.claimed
        ? "claimed"
        : ach.unlocked
          ? "claimable"
          : "locked";
      if (nextState !== node.state) {
        node.state = nextState;
        node.cardEl.dataset.state = nextState;
        const claimable = nextState === "claimable";
        node.claimBtnEl.dataset.visible = claimable ? "true" : "false";
        node.claimBtnEl.disabled = !claimable;
        node.statusEl.dataset.visible = claimable ? "false" : "true";
        node.statusEl.textContent = nextState === "claimed" ? "已领取" : "未达成";
      }

      const spriteKey = `${ach.id}|${ach.spriteId}`;
      if (spriteKey !== node.spriteKey) {
        node.spriteKey = spriteKey;
        if (node.unwatchIcon) {
          node.unwatchIcon();
          node.unwatchIcon = null;
        }
        node.iconEl.classList.remove("rg-spr-loaded");
        const slice = resolveAchievementIcon(ach.id, ach.spriteId);
        if (slice) {
          applySpriteSlice(node.iconEl, slice.sheet, slice.col, slice.row);
          node.unwatchIcon = this.preloader.watch(slice.sheet.relativePath, (ok) => {
            if (ok && node.spriteKey === spriteKey && !this.disposed) {
              node.iconEl.classList.add("rg-spr-loaded");
            }
          });
        } else {
          node.iconEl.style.backgroundImage = "";
        }
      }
    }
  }

  private createAchievementCardNode(): AchievementCardNode {
    const cardEl = this.doc.createElement("div");
    cardEl.className = "rg-hub-ach-card";
    cardEl.dataset.state = "locked";

    const iconBox = this.doc.createElement("div");
    iconBox.className = "rg-hub-ach-icon-box";

    const iconEl = this.doc.createElement("span");
    iconEl.className = "rg-spr rg-hub-ach-icon";
    const iconFallbackEl = this.doc.createElement("span");
    iconFallbackEl.className = "rg-spr-fallback";
    iconFallbackEl.textContent = "勋";
    iconEl.appendChild(iconFallbackEl);
    iconBox.appendChild(iconEl);

    const copy = this.doc.createElement("div");
    copy.className = "rg-hub-ach-copy";

    const titleRow = this.doc.createElement("div");
    titleRow.className = "rg-hub-ach-title-row";

    const catEl = this.doc.createElement("span");
    catEl.className = "rg-hub-ach-cat";

    const nameEl = this.doc.createElement("div");
    nameEl.className = "rg-hub-ach-name";

    const rewardEl = this.doc.createElement("span");
    rewardEl.className = "rg-hub-ach-reward";

    titleRow.append(catEl, nameEl, rewardEl);

    const descEl = this.doc.createElement("div");
    descEl.className = "rg-hub-ach-desc";

    const progRow = this.doc.createElement("div");
    progRow.className = "rg-hub-ach-prog-row";

    const progTrack = this.doc.createElement("div");
    progTrack.className = "rg-hub-ach-prog-track";

    const progressFillEl = this.doc.createElement("div");
    progressFillEl.className = "rg-hub-ach-prog-fill";
    progTrack.appendChild(progressFillEl);

    const progressTextEl = this.doc.createElement("span");
    progressTextEl.className = "rg-hub-ach-prog-text";
    progressTextEl.textContent = "0/1";

    progRow.append(progTrack, progressTextEl);
    copy.append(titleRow, descEl, progRow);

    const actionCol = this.doc.createElement("div");
    actionCol.className = "rg-hub-ach-action";

    const statusEl = this.doc.createElement("span");
    statusEl.className = "rg-hub-ach-status";
    statusEl.dataset.visible = "true";
    statusEl.textContent = "未达成";

    const claimBtnEl = this.doc.createElement("button");
    claimBtnEl.type = "button";
    claimBtnEl.className = "rg-btn rg-btn-primary rg-hub-ach-claim-btn";
    claimBtnEl.dataset.visible = "false";
    claimBtnEl.textContent = "领取道源";

    actionCol.append(statusEl, claimBtnEl);
    cardEl.append(iconBox, copy, actionCol);

    const node: AchievementCardNode = {
      cardEl,
      iconEl,
      iconFallbackEl,
      catEl,
      nameEl,
      descEl,
      progressFillEl,
      progressTextEl,
      rewardEl,
      statusEl,
      claimBtnEl,
      onClaimClick: () => {
        if (node.state !== "claimable" || !node.id) {
          return;
        }
        this.callbacks.onClaimAchievement?.(node.id);
      },
      unwatchIcon: null,
      id: "",
      name: "",
      description: "",
      category: "",
      rewardDaoEssence: -1,
      progressKey: "",
      barPct: -1,
      state: null,
      hiddenLocked: null,
      ultimate: null,
      spriteKey: "",
    };

    claimBtnEl.addEventListener("click", node.onClaimClick);
    return node;
  }
}

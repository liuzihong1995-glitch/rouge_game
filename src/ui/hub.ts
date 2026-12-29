import type {
  DailyRecordSnapshot,
  GamePhase,
  HubCharacterOption,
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
  formatElapsedTime,
  META_UNLOCK_CATEGORY_META,
  RUN_MODE_META,
  toChineseFloorLabel,
  WUXING_THEMES,
} from "./constants.js";
import {
  applySpriteSlice,
  resolveAnomalyIcon,
  resolveMetaUnlockSprite,
  resolveSpriteDescriptor,
  UI_SPRITE_SHEETS,
  type HudSpritePreloader,
} from "./sprites.js";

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

const RUN_MODES_ORDER: readonly RunMode[] = ["standard", "endless", "daily"];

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

  private readonly daoEssenceValEl: HTMLSpanElement;
  private readonly totalRunsValEl: HTMLSpanElement;
  private readonly bestFloorValEl: HTMLSpanElement;
  private readonly muteBtnEl: HTMLButtonElement;
  private readonly muteIconEl: HTMLSpanElement;
  private readonly muteFallbackEl: HTMLSpanElement;
  private readonly muteTextEl: HTMLSpanElement;

  private readonly rosterGridEl: HTMLDivElement;
  private readonly rosterEmptyEl: HTMLDivElement;
  private readonly vaultListEl: HTMLDivElement;
  private readonly vaultEmptyEl: HTMLDivElement;
  private readonly vaultCountEl: HTMLSpanElement;

  // Run mode switcher & Endless / Daily Trial panel (V11-UI-02)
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

  private readonly selectedSummaryNameEl: HTMLSpanElement;
  private readonly selectedSummaryMetaEl: HTMLSpanElement;
  private readonly startRunBtnEl: HTMLButtonElement;

  private readonly characterPool: CharacterCardNode[] = [];
  private readonly unlockPool: MetaUnlockCardNode[] = [];
  private readonly wuxingIconEls = new Set<HTMLSpanElement>();

  private readonly onMuteClick: () => void;
  private readonly onStartRunClick: () => void;
  private readonly unwatchOrnaments: () => void;
  private readonly unwatchWuXing: () => void;

  private ornamentsLoaded = false;
  private wuxingLoaded = false;
  private lastVisible: boolean | null = null;
  private lastDaoEssence = -1;
  private lastTotalRuns = -1;
  private lastBestFloor = -1;
  private lastAudioMuted: boolean | null = null;
  private lastSelectedSummary = "";
  private lastSelectedMeta = "";
  private lastStartEnabled: boolean | null = null;
  private lastVaultProgress = "";
  private lastRunMode: RunMode | null = null;
  private lastEndlessBestFloor = -1;
  private lastDailyDateKey = "";
  private lastDailySeedText = "";
  private lastDailyRecordsKey = "";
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

    const titleEl = doc.createElement("h1");
    titleEl.className = "rg-hub-title";
    titleEl.textContent = "五行秘境 · 宗门大厅";

    brandEl.append(subtitleEl, titleEl);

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

    // ==================== Three-Mode Challenge Bar & Detail Strip (V11-UI-02) ====================
    const modeSectionEl = doc.createElement("section");
    modeSectionEl.className = "rg-panel rg-hub-mode-section";
    modeSectionEl.setAttribute("aria-label", "秘境挑战模式选择");
    attachCorners(modeSectionEl);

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
    modeSectionEl.append(modeBarEl, this.modeDetailEl);

    // ==================== Middle Dual-Column Body ====================
    const bodyEl = doc.createElement("div");
    bodyEl.className = "rg-hub-body";

    // Left Column: Cultivator Roster (修士点将区)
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

    const rosterScroll = doc.createElement("div");
    rosterScroll.className = "rg-hub-scroll";

    this.rosterGridEl = doc.createElement("div");
    this.rosterGridEl.className = "rg-hub-roster-grid";

    this.rosterEmptyEl = doc.createElement("div");
    this.rosterEmptyEl.className = "rg-hub-empty-tip";
    this.rosterEmptyEl.dataset.visible = "true";
    this.rosterEmptyEl.textContent = "正在汇聚宗门修士名录…";

    rosterScroll.append(this.rosterGridEl, this.rosterEmptyEl);
    rosterSection.append(rosterHeader, rosterScroll);

    // Right Column: Sect Vault / Meta Unlocks (宗门宝库)
    const vaultSection = doc.createElement("section");
    vaultSection.className = "rg-panel rg-hub-column rg-hub-vault-col";
    vaultSection.setAttribute("aria-label", "宗门宝库");
    attachCorners(vaultSection);

    const vaultHeader = doc.createElement("div");
    vaultHeader.className = "rg-hub-col-header";
    const vaultTitle = doc.createElement("h2");
    vaultTitle.className = "rg-hub-col-title";
    vaultTitle.textContent = "宗门宝库";
    this.vaultCountEl = doc.createElement("span");
    this.vaultCountEl.className = "rg-hub-col-hint";
    this.vaultCountEl.textContent = "道源解锁 0/0";
    vaultHeader.append(vaultTitle, this.vaultCountEl);

    const vaultScroll = doc.createElement("div");
    vaultScroll.className = "rg-hub-scroll";

    this.vaultListEl = doc.createElement("div");
    this.vaultListEl.className = "rg-hub-vault-list";

    this.vaultEmptyEl = doc.createElement("div");
    this.vaultEmptyEl.className = "rg-hub-empty-tip";
    this.vaultEmptyEl.dataset.visible = "true";
    this.vaultEmptyEl.textContent = "宗门宝库暂无解锁条目";

    vaultScroll.append(this.vaultListEl, this.vaultEmptyEl);
    vaultSection.append(vaultHeader, vaultScroll);

    bodyEl.append(rosterSection, vaultSection);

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

    shellEl.append(headerEl, modeSectionEl, bodyEl, footerEl);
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
      this.updateRunModeSection(null, []);
      this.updateCharacters([], "", "standard");
      this.updateMetaUnlocks([]);
      return;
    }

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
    this.updateRunModeSection(hub, hub.characters);
    this.updateCharacters(hub.characters, hub.selectedCharacterId, activeMode);
    this.updateMetaUnlocks(hub.metaUnlocks);
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    this.muteBtnEl.removeEventListener("click", this.onMuteClick);
    this.startRunBtnEl.removeEventListener("click", this.onStartRunClick);
    this.unwatchOrnaments();
    this.unwatchWuXing();

    for (const node of this.characterPool) {
      node.cardEl.removeEventListener("click", node.onClick);
      if (node.unwatchPortrait) {
        node.unwatchPortrait();
        node.unwatchPortrait = null;
      }
    }
    this.characterPool.length = 0;

    for (const node of this.unlockPool) {
      node.cardEl.removeEventListener("click", node.onClick);
      if (node.unwatchIcon) {
        node.unwatchIcon();
        node.unwatchIcon = null;
      }
    }
    this.unlockPool.length = 0;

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

  private updateCharacters(
    characters: ReadonlyArray<HubCharacterOption>,
    selectedCharacterId: string,
    selectedRunMode: RunMode,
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
    const summaryName = selectedChar ? selectedChar.name : "未选择修士";
    const summaryMeta = selectedChar
      ? `${modeLabel} · ${selectedChar.sectTitle} · ${selectedChar.starterWeaponName}`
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
}

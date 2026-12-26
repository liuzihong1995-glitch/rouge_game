import type {
  GamePhase,
  HubCharacterOption,
  HubStateSnapshot,
  MetaUnlockCategory,
  MetaUnlockOption,
  UiCallbacks,
  WuXingElement,
} from "./contract.js";
import {
  META_UNLOCK_CATEGORY_META,
  toChineseFloorLabel,
  WUXING_THEMES,
} from "./constants.js";
import {
  applySpriteSlice,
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

    shellEl.append(headerEl, bodyEl, footerEl);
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
      this.updateCharacters([], "");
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

    this.updateCharacters(hub.characters, hub.selectedCharacterId);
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
    this.wuxingIconEls.clear();
  }

  private updateCharacters(
    characters: ReadonlyArray<HubCharacterOption>,
    selectedCharacterId: string,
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
    const summaryName = selectedChar ? selectedChar.name : "未选择修士";
    const summaryMeta = selectedChar
      ? `${selectedChar.sectTitle} · ${selectedChar.starterWeaponName}`
      : "请先选择一名已解锁修士";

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

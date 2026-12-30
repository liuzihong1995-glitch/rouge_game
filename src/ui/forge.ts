import type {
  ForgeFusionOptionSnapshot,
  ForgeOptionKind,
  ForgeOptionSnapshot,
  ForgeStateSnapshot,
  GamePhase,
  UiCallbacks,
  WuXingElement,
} from "./contract.js";
import { FORGE_OPTION_KIND_META, WUXING_THEMES } from "./constants.js";
import {
  applySpriteSlice,
  ELEMENT_TO_ORB_COL,
  resolveForgeOptionIcon,
  resolveSpriteDescriptor,
  UI_SPRITE_SHEETS,
  type HudSpritePreloader,
} from "./sprites.js";

interface ForgeOptionCardNode {
  readonly buttonEl: HTMLButtonElement;
  readonly kindEl: HTMLSpanElement;
  readonly elBadgeEl: HTMLSpanElement;
  readonly elIconEl: HTMLSpanElement;
  readonly elFallbackEl: HTMLSpanElement;
  readonly elLabelEl: HTMLSpanElement;
  readonly costEl: HTMLSpanElement;
  readonly iconEl: HTMLSpanElement;
  readonly iconFallbackEl: HTMLSpanElement;
  readonly nameEl: HTMLDivElement;
  readonly descEl: HTMLDivElement;
  readonly ctaEl: HTMLDivElement;
  readonly onClick: () => void;
  unwatchIcon: (() => void) | null;
  optionId: string;
  kind: ForgeOptionKind | null;
  element: WuXingElement | null;
  name: string;
  description: string;
  costCoins: number;
  canAfford: boolean | null;
  applied: boolean | null;
  spriteKey: string;
}

interface ForgeFusionCardNode {
  readonly buttonEl: HTMLButtonElement;
  readonly ingFirstEl: HTMLSpanElement;
  readonly ingSecondEl: HTMLSpanElement;
  readonly ingStatusEl: HTMLSpanElement;
  readonly iconEl: HTMLSpanElement;
  readonly iconFallbackEl: HTMLSpanElement;
  readonly nameEl: HTMLDivElement;
  readonly primaryBadgeEl: HTMLSpanElement;
  readonly primaryIconEl: HTMLSpanElement;
  readonly primaryFallbackEl: HTMLSpanElement;
  readonly primaryLabelEl: HTMLSpanElement;
  readonly secondaryBadgeEl: HTMLSpanElement;
  readonly secondaryIconEl: HTMLSpanElement;
  readonly secondaryFallbackEl: HTMLSpanElement;
  readonly secondaryLabelEl: HTMLSpanElement;
  readonly costEl: HTMLSpanElement;
  readonly descEl: HTMLDivElement;
  readonly ctaEl: HTMLDivElement;
  readonly onClick: () => void;
  unwatchIcon: (() => void) | null;
  recipeId: string;
  resultWeaponId: string;
  resultWeaponName: string;
  primaryElement: WuXingElement | null;
  secondaryElement: WuXingElement | null;
  ingredientsKey: string;
  description: string;
  costCoins: number;
  canAfford: boolean | null;
  hasIngredients: boolean | null;
  alreadyForged: boolean | null;
  spriteKey: string;
}

/**
 * Full-screen molten-gold Xianxia Spirit Forge workshop overlay for `gamePhase === "forge"`.
 *
 * - Strictly consumes `ForgeStateSnapshot` with field-level dirty checking (0 redundant DOM writes at 60Hz).
 * - Invokes `callbacks.onForgeSelectOption`, `callbacks.onForgeReroll`, and `callbacks.onForgeClose`.
 * - Adapts cleanly to PC & short-height mobile landscape viewports (667x375 / 844x390 / 915x412)
 *   with safe-area insets, scrollable option cards, always-visible footer actions, and >= 44x44px touch targets.
 */
export class ForgeOverlayController {
  public readonly overlayEl: HTMLDivElement;

  private readonly doc: Document;
  private readonly callbacks: UiCallbacks;
  private readonly preloader: HudSpritePreloader;

  private readonly forgePropIconEl: HTMLSpanElement;
  private readonly weaponNameEl: HTMLHeadingElement;
  private readonly weaponElBadgeEl: HTMLSpanElement;
  private readonly weaponElIconEl: HTMLSpanElement;
  private readonly weaponElFallbackEl: HTMLSpanElement;
  private readonly weaponElLabelEl: HTMLSpanElement;
  private readonly infusedBadgeEl: HTMLSpanElement;
  private readonly infusedIconEl: HTMLSpanElement;
  private readonly infusedFallbackEl: HTMLSpanElement;
  private readonly infusedLabelEl: HTMLSpanElement;
  private readonly coinsValEl: HTMLSpanElement;
  private readonly affixesListEl: HTMLDivElement;
  private readonly optionsGridEl: HTMLDivElement;
  private readonly fusionSectionEl: HTMLElement;
  private readonly fusionCountEl: HTMLSpanElement;
  private readonly fusionGridEl: HTMLDivElement;
  private readonly optionsEmptyEl: HTMLDivElement;
  private readonly footerHintEl: HTMLDivElement;
  private readonly rerollBtnEl: HTMLButtonElement;
  private readonly rerollCostEl: HTMLSpanElement;
  private readonly closeBtnEl: HTMLButtonElement;

  private readonly cardPool: ForgeOptionCardNode[] = [];
  private readonly fusionPool: ForgeFusionCardNode[] = [];
  private readonly wuxingIconEls = new Set<HTMLElement>();
  private readonly orbIconEls = new Set<HTMLElement>();
  private readonly resourceIconEls: HTMLElement[] = [];

  private readonly onRerollClick: () => void;
  private readonly onCloseClick: () => void;
  private readonly unwatchWuXing: () => void;
  private readonly unwatchForgeSheet: () => void;
  private readonly unwatchResources: () => void;
  private readonly unwatchForgeProp: () => void;

  private wuxingLoaded = false;
  private forgeSheetLoaded = false;

  private lastVisible: boolean | null = null;
  private lastTouchLayout: boolean | null = null;
  private lastWeaponName = "";
  private lastWeaponElement: WuXingElement | null = null;
  private lastInfusedElement: WuXingElement | null | undefined = undefined;
  private lastAffixesKey = "";
  private lastCoins = -1;
  private lastRerollCost = -1;
  private lastRerollAffordable: boolean | null = null;
  private lastOptionsEmpty: boolean | null = null;
  private lastFusionVisible: boolean | null = null;
  private lastFusionCountText = "";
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
    this.overlayEl.className = "rg-forge-overlay";
    this.overlayEl.dataset.visible = "false";
    this.overlayEl.setAttribute("role", "dialog");
    this.overlayEl.setAttribute("aria-modal", "true");
    this.overlayEl.setAttribute("aria-label", "九霄炼器炉 · 法器淬炼工坊");

    const shell = doc.createElement("div");
    shell.className = "rg-forge-shell";

    // ==================== Top Furnace Info Header ====================
    const headerPanel = doc.createElement("header");
    headerPanel.className = "rg-panel rg-forge-header";
    attachCorners(headerPanel);

    const headerTop = doc.createElement("div");
    headerTop.className = "rg-forge-header-top";

    const hearthBox = doc.createElement("div");
    hearthBox.className = "rg-forge-hearth-box";

    this.forgePropIconEl = doc.createElement("span");
    this.forgePropIconEl.className = "rg-spr rg-forge-hearth-icon";
    applySpriteSlice(this.forgePropIconEl, UI_SPRITE_SHEETS.spiritForgeProp, 0, 0);
    const propFallback = doc.createElement("span");
    propFallback.className = "rg-spr-fallback";
    propFallback.textContent = "炉";
    this.forgePropIconEl.appendChild(propFallback);
    hearthBox.appendChild(this.forgePropIconEl);

    const titleBlock = doc.createElement("div");
    titleBlock.className = "rg-forge-title-block";

    const subtitle = doc.createElement("div");
    subtitle.className = "rg-forge-subtitle";
    subtitle.textContent = "SPIRIT FORGE · 九霄炼器炉";

    const weaponRow = doc.createElement("div");
    weaponRow.className = "rg-forge-weapon-row";

    this.weaponNameEl = doc.createElement("h2");
    this.weaponNameEl.className = "rg-forge-weapon-name";
    this.weaponNameEl.textContent = "当前法器";

    this.weaponElBadgeEl = doc.createElement("span");
    this.weaponElBadgeEl.className = "rg-forge-el-badge";

    this.weaponElIconEl = doc.createElement("span");
    this.weaponElIconEl.className = "rg-spr rg-forge-el-icon";
    this.weaponElFallbackEl = doc.createElement("span");
    this.weaponElFallbackEl.className = "rg-spr-fallback";
    this.weaponElIconEl.appendChild(this.weaponElFallbackEl);
    this.wuxingIconEls.add(this.weaponElIconEl);

    this.weaponElLabelEl = doc.createElement("span");
    this.weaponElLabelEl.className = "rg-forge-el-label";

    this.weaponElBadgeEl.append(this.weaponElIconEl, this.weaponElLabelEl);

    this.infusedBadgeEl = doc.createElement("span");
    this.infusedBadgeEl.className = "rg-forge-infused-badge";
    this.infusedBadgeEl.dataset.infused = "false";

    this.infusedIconEl = doc.createElement("span");
    this.infusedIconEl.className = "rg-spr rg-forge-orb-icon";
    this.infusedFallbackEl = doc.createElement("span");
    this.infusedFallbackEl.className = "rg-spr-fallback";
    this.infusedFallbackEl.textContent = "珠";
    this.infusedIconEl.appendChild(this.infusedFallbackEl);
    this.orbIconEls.add(this.infusedIconEl);

    this.infusedLabelEl = doc.createElement("span");
    this.infusedLabelEl.className = "rg-forge-infused-label";
    this.infusedLabelEl.textContent = "未灌灵珠";

    this.infusedBadgeEl.append(this.infusedIconEl, this.infusedLabelEl);

    weaponRow.append(this.weaponNameEl, this.weaponElBadgeEl, this.infusedBadgeEl);
    titleBlock.append(subtitle, weaponRow);

    const coinsChip = doc.createElement("div");
    coinsChip.className = "rg-forge-coins-chip";
    coinsChip.title = "当前持有灵石余额";

    const coinIcon = doc.createElement("span");
    coinIcon.className = "rg-spr rg-forge-coin-icon";
    applySpriteSlice(coinIcon, UI_SPRITE_SHEETS.resources, 2, 0);
    const coinFallback = doc.createElement("span");
    coinFallback.className = "rg-spr-fallback";
    coinFallback.textContent = "石";
    coinIcon.appendChild(coinFallback);
    this.resourceIconEls.push(coinIcon);

    const coinLabel = doc.createElement("span");
    coinLabel.className = "rg-forge-coins-label";
    coinLabel.textContent = "灵石";

    this.coinsValEl = doc.createElement("span");
    this.coinsValEl.className = "rg-forge-coins-val";
    this.coinsValEl.textContent = "0";

    coinsChip.append(coinIcon, coinLabel, this.coinsValEl);

    headerTop.append(hearthBox, titleBlock, coinsChip);

    const affixBar = doc.createElement("div");
    affixBar.className = "rg-forge-affix-bar";

    const affixTitle = doc.createElement("span");
    affixTitle.className = "rg-forge-affix-title";
    affixTitle.textContent = "已铭刻词条：";

    this.affixesListEl = doc.createElement("div");
    this.affixesListEl.className = "rg-forge-affix-list";

    affixBar.append(affixTitle, this.affixesListEl);
    headerPanel.append(headerTop, affixBar);

    // ==================== Middle Scrollable Forge Options & God Weapon Fusion ====================
    const optionsWrap = doc.createElement("div");
    optionsWrap.className = "rg-forge-options-wrap";

    // V13-UI-01: Molten-Gold God Weapon Fusion Zone (visible when fusionOptions non-empty)
    this.fusionSectionEl = doc.createElement("section");
    this.fusionSectionEl.className = "rg-panel rg-forge-fusion-section";
    this.fusionSectionEl.dataset.visible = "false";
    this.fusionSectionEl.setAttribute("aria-label", "绝世神兵融合专区");
    attachCorners(this.fusionSectionEl);

    const fusionHeader = doc.createElement("div");
    fusionHeader.className = "rg-forge-fusion-header";

    const fusionTitleGroup = doc.createElement("div");
    fusionTitleGroup.className = "rg-forge-fusion-title-group";

    const fusionEmblem = doc.createElement("span");
    fusionEmblem.className = "rg-forge-fusion-emblem";
    fusionEmblem.textContent = "仙";

    const fusionTitle = doc.createElement("h3");
    fusionTitle.className = "rg-forge-fusion-title";
    fusionTitle.textContent = "绝世神兵融合";

    const fusionSub = doc.createElement("span");
    fusionSub.className = "rg-forge-fusion-sub";
    fusionSub.textContent = "双法器熔炼飞升 · 继承最高淬炼词条 · 自触发双元素反应";

    fusionTitleGroup.append(fusionEmblem, fusionTitle, fusionSub);

    this.fusionCountEl = doc.createElement("span");
    this.fusionCountEl.className = "rg-forge-fusion-count";
    this.fusionCountEl.textContent = "0 配方";

    fusionHeader.append(fusionTitleGroup, this.fusionCountEl);

    this.fusionGridEl = doc.createElement("div");
    this.fusionGridEl.className = "rg-forge-fusion-grid";
    this.fusionGridEl.setAttribute("role", "list");
    this.fusionGridEl.setAttribute("aria-label", "绝世神兵融合配方");

    this.fusionSectionEl.append(fusionHeader, this.fusionGridEl);

    this.optionsGridEl = doc.createElement("div");
    this.optionsGridEl.className = "rg-forge-options";
    this.optionsGridEl.setAttribute("role", "list");
    this.optionsGridEl.setAttribute("aria-label", "法器淬炼选项");

    this.optionsEmptyEl = doc.createElement("div");
    this.optionsEmptyEl.className = "rg-forge-empty";
    this.optionsEmptyEl.dataset.visible = "false";
    this.optionsEmptyEl.textContent = "当前炉火暂无可淬炼条目，可重燃炉火或离炉继续。";

    optionsWrap.append(this.fusionSectionEl, this.optionsGridEl, this.optionsEmptyEl);

    // ==================== Bottom Action Bar ====================
    const footerPanel = doc.createElement("footer");
    footerPanel.className = "rg-panel rg-forge-footer";
    attachCorners(footerPanel);

    this.footerHintEl = doc.createElement("div");
    this.footerHintEl.className = "rg-forge-footer-hint";
    this.footerHintEl.textContent =
      "灵珠灌注可赋予副五行触发双元素反应 · 淬炼词条与拓容跨层永久继承（Esc 离开）";

    const actions = doc.createElement("div");
    actions.className = "rg-forge-actions";

    this.rerollBtnEl = doc.createElement("button");
    this.rerollBtnEl.type = "button";
    this.rerollBtnEl.className = "rg-btn rg-forge-reroll-btn";
    this.rerollBtnEl.dataset.affordable = "true";

    const rerollLabel = doc.createElement("span");
    rerollLabel.textContent = "重燃炉火";

    this.rerollCostEl = doc.createElement("span");
    this.rerollCostEl.className = "rg-forge-reroll-cost";
    this.rerollCostEl.textContent = "20 灵石";

    this.rerollBtnEl.append(rerollLabel, this.rerollCostEl);

    this.closeBtnEl = doc.createElement("button");
    this.closeBtnEl.type = "button";
    this.closeBtnEl.className = "rg-btn rg-btn-primary rg-forge-close-btn";
    this.closeBtnEl.textContent = "离炉继续";

    this.onRerollClick = () => {
      if (this.lastRerollAffordable === false) {
        return;
      }
      this.callbacks.onForgeReroll?.();
    };
    this.onCloseClick = () => {
      this.callbacks.onForgeClose?.();
    };
    this.rerollBtnEl.addEventListener("click", this.onRerollClick);
    this.closeBtnEl.addEventListener("click", this.onCloseClick);

    actions.append(this.rerollBtnEl, this.closeBtnEl);
    footerPanel.append(this.footerHintEl, actions);

    shell.append(headerPanel, optionsWrap, footerPanel);
    this.overlayEl.appendChild(shell);

    // Watch shared sheets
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

    this.unwatchForgeSheet = preloader.watch(
      UI_SPRITE_SHEETS.forgeAndAnomalies.relativePath,
      (ok) => {
        this.forgeSheetLoaded = ok;
        if (ok) {
          for (const el of this.orbIconEls) {
            if (el.dataset.hasSprite === "true") {
              el.classList.add("rg-spr-loaded");
            }
          }
        }
      },
    );

    this.unwatchResources = preloader.watch(UI_SPRITE_SHEETS.resources.relativePath, (ok) => {
      if (ok) {
        for (const el of this.resourceIconEls) {
          el.classList.add("rg-spr-loaded");
        }
      }
    });

    this.unwatchForgeProp = preloader.watch(
      UI_SPRITE_SHEETS.spiritForgeProp.relativePath,
      (ok) => {
        if (ok) {
          this.forgePropIconEl.classList.add("rg-spr-loaded");
        }
      },
    );
  }

  public update(
    phase: GamePhase,
    forge: ForgeStateSnapshot | null,
    isTouchLayout: boolean,
  ): void {
    if (this.disposed) {
      return;
    }

    const visible = phase === "forge" && forge !== null;
    if (visible !== this.lastVisible) {
      this.lastVisible = visible;
      this.overlayEl.dataset.visible = visible ? "true" : "false";
    }

    if (isTouchLayout !== this.lastTouchLayout) {
      this.lastTouchLayout = isTouchLayout;
      this.overlayEl.dataset.touch = isTouchLayout ? "true" : "false";
      this.footerHintEl.textContent = isTouchLayout
        ? "轻触下方淬炼卡片强化当前法器，灵珠与词条跨层永久保留"
        : "灵珠灌注可赋予副五行触发双元素反应 · 淬炼词条与拓容跨层永久继承（Esc 离开）";
    }

    if (!visible || !forge) {
      return;
    }

    if (forge.weaponName !== this.lastWeaponName) {
      this.lastWeaponName = forge.weaponName;
      this.weaponNameEl.textContent = forge.weaponName;
    }

    if (forge.weaponElement !== this.lastWeaponElement) {
      this.lastWeaponElement = forge.weaponElement;
      const theme = WUXING_THEMES[forge.weaponElement];
      this.weaponElBadgeEl.style.setProperty("--rg-el-outline", theme.outlineColor);
      this.weaponElBadgeEl.style.setProperty("--rg-el-dark", theme.darkColor);
      this.weaponElLabelEl.textContent = `原生·${theme.label}`;
      this.weaponElFallbackEl.textContent = theme.shortLabel;
      if (theme.spriteCol !== null) {
        this.weaponElIconEl.dataset.hasSprite = "true";
        applySpriteSlice(this.weaponElIconEl, UI_SPRITE_SHEETS.wuxing, theme.spriteCol, 0);
        if (this.wuxingLoaded) {
          this.weaponElIconEl.classList.add("rg-spr-loaded");
        } else {
          this.weaponElIconEl.classList.remove("rg-spr-loaded");
        }
      } else {
        this.weaponElIconEl.dataset.hasSprite = "false";
        this.weaponElIconEl.style.backgroundImage = "";
        this.weaponElIconEl.classList.remove("rg-spr-loaded");
      }
    }

    const normalizedInfused: WuXingElement | null =
      forge.infusedElement && forge.infusedElement !== "none"
        ? forge.infusedElement
        : null;
    if (normalizedInfused !== this.lastInfusedElement) {
      this.lastInfusedElement = normalizedInfused;
      this.infusedBadgeEl.dataset.infused = normalizedInfused ? "true" : "false";
      if (normalizedInfused) {
        const theme = WUXING_THEMES[normalizedInfused];
        const orbCol = ELEMENT_TO_ORB_COL[normalizedInfused];
        this.infusedBadgeEl.style.setProperty("--rg-el-outline", theme.outlineColor);
        this.infusedBadgeEl.style.setProperty("--rg-el-dark", theme.darkColor);
        this.infusedLabelEl.textContent = `副灵珠·${theme.label}`;
        this.infusedFallbackEl.textContent = theme.shortLabel;
        if (orbCol !== null) {
          this.infusedIconEl.dataset.hasSprite = "true";
          applySpriteSlice(
            this.infusedIconEl,
            UI_SPRITE_SHEETS.forgeAndAnomalies,
            orbCol,
            0,
          );
          if (this.forgeSheetLoaded) {
            this.infusedIconEl.classList.add("rg-spr-loaded");
          } else {
            this.infusedIconEl.classList.remove("rg-spr-loaded");
          }
        }
      } else {
        this.infusedBadgeEl.style.removeProperty("--rg-el-outline");
        this.infusedBadgeEl.style.removeProperty("--rg-el-dark");
        this.infusedLabelEl.textContent = "未灌灵珠";
        this.infusedFallbackEl.textContent = "无";
        this.infusedIconEl.dataset.hasSprite = "false";
        this.infusedIconEl.style.backgroundImage = "";
        this.infusedIconEl.classList.remove("rg-spr-loaded");
      }
    }

    const affixesKey = forge.appliedAffixNames.join("|");
    if (affixesKey !== this.lastAffixesKey) {
      this.lastAffixesKey = affixesKey;
      this.affixesListEl.replaceChildren();
      if (forge.appliedAffixNames.length === 0) {
        const emptyBadge = this.doc.createElement("span");
        emptyBadge.className = "rg-forge-affix-empty";
        emptyBadge.textContent = "尚未铭刻词条";
        this.affixesListEl.appendChild(emptyBadge);
      } else {
        for (const affixName of forge.appliedAffixNames) {
          const pill = this.doc.createElement("span");
          pill.className = "rg-forge-affix-pill";
          pill.textContent = affixName;
          this.affixesListEl.appendChild(pill);
        }
      }
    }

    const safeCoins = Math.max(0, Math.floor(forge.coins));
    if (safeCoins !== this.lastCoins) {
      this.lastCoins = safeCoins;
      this.coinsValEl.textContent = String(safeCoins);
    }

    const safeRerollCost = Math.max(0, Math.floor(forge.rerollCostCoins));
    const canAffordReroll = safeCoins >= safeRerollCost;
    if (
      safeRerollCost !== this.lastRerollCost ||
      canAffordReroll !== this.lastRerollAffordable
    ) {
      this.lastRerollCost = safeRerollCost;
      this.lastRerollAffordable = canAffordReroll;
      this.rerollCostEl.textContent = `${safeRerollCost} 灵石`;
      this.rerollBtnEl.disabled = !canAffordReroll;
      this.rerollBtnEl.dataset.affordable = canAffordReroll ? "true" : "false";
      this.rerollBtnEl.title = canAffordReroll
        ? `消耗 ${safeRerollCost} 灵石刷新本炉淬炼选项`
        : `灵石不足（需要 ${safeRerollCost} 灵石）`;
    }

    const fusionOptions = forge.fusionOptions ?? [];
    this.syncFusionOptions(fusionOptions, forge.weaponId);
    this.syncOptions(forge.options, fusionOptions.length > 0);
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;

    this.rerollBtnEl.removeEventListener("click", this.onRerollClick);
    this.closeBtnEl.removeEventListener("click", this.onCloseClick);
    this.unwatchWuXing();
    this.unwatchForgeSheet();
    this.unwatchResources();
    this.unwatchForgeProp();

    for (const node of this.cardPool) {
      node.buttonEl.removeEventListener("click", node.onClick);
      if (node.unwatchIcon) {
        node.unwatchIcon();
        node.unwatchIcon = null;
      }
    }
    this.cardPool.length = 0;

    for (const node of this.fusionPool) {
      node.buttonEl.removeEventListener("click", node.onClick);
      if (node.unwatchIcon) {
        node.unwatchIcon();
        node.unwatchIcon = null;
      }
    }
    this.fusionPool.length = 0;

    this.wuxingIconEls.clear();
    this.orbIconEls.clear();
  }

  private syncFusionOptions(
    fusionOptions: ReadonlyArray<ForgeFusionOptionSnapshot>,
    currentWeaponId: string,
  ): void {
    const visible = fusionOptions.length > 0;
    if (visible !== this.lastFusionVisible) {
      this.lastFusionVisible = visible;
      this.fusionSectionEl.dataset.visible = visible ? "true" : "false";
    }

    if (!visible) {
      while (this.fusionPool.length > 0) {
        const popped = this.fusionPool.pop()!;
        popped.buttonEl.removeEventListener("click", popped.onClick);
        if (popped.unwatchIcon) {
          popped.unwatchIcon();
          popped.unwatchIcon = null;
        }
        this.wuxingIconEls.delete(popped.primaryIconEl);
        this.wuxingIconEls.delete(popped.secondaryIconEl);
        popped.buttonEl.remove();
      }
      return;
    }

    let readyCount = 0;
    for (const opt of fusionOptions) {
      if (opt.hasIngredients && opt.canAfford) {
        readyCount += 1;
      }
    }
    const countText =
      readyCount > 0
        ? `可熔炼 ${readyCount} / ${fusionOptions.length}`
        : `共 ${fusionOptions.length} 条神兵配方`;
    if (countText !== this.lastFusionCountText) {
      this.lastFusionCountText = countText;
      this.fusionCountEl.textContent = countText;
    }

    while (this.fusionPool.length < fusionOptions.length) {
      const node = this.createFusionCardNode();
      this.fusionGridEl.appendChild(node.buttonEl);
      this.fusionPool.push(node);
    }

    while (this.fusionPool.length > fusionOptions.length) {
      const popped = this.fusionPool.pop()!;
      popped.buttonEl.removeEventListener("click", popped.onClick);
      if (popped.unwatchIcon) {
        popped.unwatchIcon();
        popped.unwatchIcon = null;
      }
      this.wuxingIconEls.delete(popped.primaryIconEl);
      this.wuxingIconEls.delete(popped.secondaryIconEl);
      popped.buttonEl.remove();
    }

    for (let i = 0; i < fusionOptions.length; i++) {
      const opt = fusionOptions[i]!;
      const node = this.fusionPool[i]!;

      if (opt.recipeId !== node.recipeId) {
        node.recipeId = opt.recipeId;
        node.buttonEl.dataset.recipeId = opt.recipeId;
      }

      if (
        opt.resultWeaponId !== node.resultWeaponId ||
        opt.resultWeaponName !== node.resultWeaponName
      ) {
        node.resultWeaponId = opt.resultWeaponId;
        node.resultWeaponName = opt.resultWeaponName;
        node.buttonEl.dataset.resultWeaponId = opt.resultWeaponId;
        node.nameEl.textContent = opt.resultWeaponName;
        node.iconFallbackEl.textContent =
          opt.resultWeaponName.length > 0 ? opt.resultWeaponName.slice(0, 1) : "神";
        node.buttonEl.setAttribute("aria-label", `绝世神兵融合：${opt.resultWeaponName}`);
      }

      if (opt.primaryElement !== node.primaryElement) {
        node.primaryElement = opt.primaryElement;
        this.applyElementBadge(
          node.primaryBadgeEl,
          node.primaryIconEl,
          node.primaryFallbackEl,
          node.primaryLabelEl,
          opt.primaryElement,
          "主",
        );
      }

      if (opt.secondaryElement !== node.secondaryElement) {
        node.secondaryElement = opt.secondaryElement;
        this.applyElementBadge(
          node.secondaryBadgeEl,
          node.secondaryIconEl,
          node.secondaryFallbackEl,
          node.secondaryLabelEl,
          opt.secondaryElement,
          "副",
        );
      }

      const ingredientsKey = `${opt.ingredientWeaponNames[0]}|${opt.ingredientWeaponNames[1]}|${opt.hasIngredients ? 1 : 0}`;
      if (ingredientsKey !== node.ingredientsKey) {
        node.ingredientsKey = ingredientsKey;
        node.ingFirstEl.textContent = opt.ingredientWeaponNames[0];
        node.ingSecondEl.textContent = opt.ingredientWeaponNames[1];
        node.ingFirstEl.dataset.owned = opt.hasIngredients ? "true" : "false";
        node.ingSecondEl.dataset.owned = opt.hasIngredients ? "true" : "false";
        node.ingStatusEl.dataset.ready = opt.hasIngredients ? "true" : "false";
        node.ingStatusEl.textContent = opt.hasIngredients ? "材料齐备" : "缺少材料";
      }

      if (opt.description !== node.description) {
        node.description = opt.description;
        node.descEl.textContent = opt.description;
      }

      const spriteKey = `${opt.resultWeaponId}|${opt.spriteId}`;
      if (spriteKey !== node.spriteKey) {
        node.spriteKey = spriteKey;
        if (node.unwatchIcon) {
          node.unwatchIcon();
          node.unwatchIcon = null;
        }
        node.iconEl.classList.remove("rg-spr-loaded");
        const desc = resolveSpriteDescriptor(
          opt.spriteId || `spr_${opt.resultWeaponId}`,
          "weapon",
        );
        if (desc) {
          const maxDim = Math.max(desc.frameWidthPx, desc.frameHeightPx);
          const scale = maxDim <= 24 ? 1.75 : 1.5;
          node.iconEl.style.width = `${Math.round(desc.frameWidthPx * scale)}px`;
          node.iconEl.style.height = `${Math.round(desc.frameHeightPx * scale)}px`;
          applySpriteSlice(node.iconEl, desc, 0, 0);
          node.unwatchIcon = this.preloader.watch(desc.relativePath, (ok) => {
            if (ok && node.spriteKey === spriteKey && !this.disposed) {
              node.iconEl.classList.add("rg-spr-loaded");
            }
          });
        } else {
          node.iconEl.style.backgroundImage = "";
        }
      }

      const safeCost = Math.max(0, Math.floor(opt.costCoins));
      const alreadyForged = currentWeaponId === opt.resultWeaponId && !opt.hasIngredients;
      if (
        safeCost !== node.costCoins ||
        opt.canAfford !== node.canAfford ||
        opt.hasIngredients !== node.hasIngredients ||
        alreadyForged !== node.alreadyForged
      ) {
        node.costCoins = safeCost;
        node.canAfford = opt.canAfford;
        node.hasIngredients = opt.hasIngredients;
        node.alreadyForged = alreadyForged;

        const fusable = opt.hasIngredients && opt.canAfford && !alreadyForged;
        node.buttonEl.disabled = !fusable;
        node.buttonEl.dataset.fusable = fusable ? "true" : "false";
        node.buttonEl.dataset.hasIngredients = opt.hasIngredients ? "true" : "false";
        node.buttonEl.dataset.affordable = opt.canAfford ? "true" : "false";
        node.buttonEl.dataset.alreadyForged = alreadyForged ? "true" : "false";

        node.costEl.textContent = `${safeCost} 灵石`;
        if (fusable) {
          node.ctaEl.textContent = `熔炼飞升 · ${safeCost} 灵石`;
          node.buttonEl.title = `消耗 ${opt.ingredientWeaponNames[0]} + ${opt.ingredientWeaponNames[1]} 与 ${safeCost} 灵石铸就「${opt.resultWeaponName}」`;
        } else if (alreadyForged) {
          node.ctaEl.textContent = "已融出此绝世神兵";
          node.buttonEl.title = `当前已持有「${opt.resultWeaponName}」`;
        } else if (!opt.hasIngredients) {
          node.ctaEl.textContent = "材料不足（需同时持有两件材料法器）";
          node.buttonEl.title = `需同时持有「${opt.ingredientWeaponNames[0]}」与「${opt.ingredientWeaponNames[1]}」`;
        } else {
          node.ctaEl.textContent = `灵石不足（需 ${safeCost} 灵石）`;
          node.buttonEl.title = `灵石不足，需要 ${safeCost} 灵石`;
        }
      }
    }
  }

  private applyElementBadge(
    badgeEl: HTMLSpanElement,
    iconEl: HTMLSpanElement,
    fallbackEl: HTMLSpanElement,
    labelEl: HTMLSpanElement,
    element: WuXingElement,
    prefix: string,
  ): void {
    const theme = WUXING_THEMES[element];
    badgeEl.style.setProperty("--rg-el-outline", theme.outlineColor);
    badgeEl.style.setProperty("--rg-el-dark", theme.darkColor);
    labelEl.textContent = `${prefix}·${theme.shortLabel}`;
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

  private createFusionCardNode(): ForgeFusionCardNode {
    const buttonEl = this.doc.createElement("button");
    buttonEl.type = "button";
    buttonEl.className = "rg-panel rg-forge-fusion-card";
    buttonEl.setAttribute("role", "listitem");
    buttonEl.dataset.fusable = "false";

    const topRow = this.doc.createElement("div");
    topRow.className = "rg-forge-fusion-top";

    const rarityTag = this.doc.createElement("span");
    rarityTag.className = "rg-forge-fusion-rarity";
    rarityTag.textContent = "金品神兵";

    const dualBadges = this.doc.createElement("div");
    dualBadges.className = "rg-forge-fusion-elements";

    const primaryBadgeEl = this.doc.createElement("span");
    primaryBadgeEl.className = "rg-forge-card-el rg-forge-fusion-el";
    const primaryIconEl = this.doc.createElement("span");
    primaryIconEl.className = "rg-spr rg-forge-card-el-icon";
    const primaryFallbackEl = this.doc.createElement("span");
    primaryFallbackEl.className = "rg-spr-fallback";
    primaryIconEl.appendChild(primaryFallbackEl);
    this.wuxingIconEls.add(primaryIconEl);
    const primaryLabelEl = this.doc.createElement("span");
    primaryLabelEl.className = "rg-forge-card-el-label";
    primaryBadgeEl.append(primaryIconEl, primaryLabelEl);

    const plusSign = this.doc.createElement("span");
    plusSign.className = "rg-forge-fusion-plus";
    plusSign.textContent = "×";

    const secondaryBadgeEl = this.doc.createElement("span");
    secondaryBadgeEl.className = "rg-forge-card-el rg-forge-fusion-el";
    const secondaryIconEl = this.doc.createElement("span");
    secondaryIconEl.className = "rg-spr rg-forge-card-el-icon";
    const secondaryFallbackEl = this.doc.createElement("span");
    secondaryFallbackEl.className = "rg-spr-fallback";
    secondaryIconEl.appendChild(secondaryFallbackEl);
    this.wuxingIconEls.add(secondaryIconEl);
    const secondaryLabelEl = this.doc.createElement("span");
    secondaryLabelEl.className = "rg-forge-card-el-label";
    secondaryBadgeEl.append(secondaryIconEl, secondaryLabelEl);

    dualBadges.append(primaryBadgeEl, plusSign, secondaryBadgeEl);

    const costEl = this.doc.createElement("span");
    costEl.className = "rg-forge-fusion-cost";

    topRow.append(rarityTag, dualBadges, costEl);

    const heroRow = this.doc.createElement("div");
    heroRow.className = "rg-forge-fusion-hero";

    const iconBox = this.doc.createElement("div");
    iconBox.className = "rg-forge-fusion-icon-box";

    const iconEl = this.doc.createElement("span");
    iconEl.className = "rg-spr rg-forge-fusion-icon";
    const iconFallbackEl = this.doc.createElement("span");
    iconFallbackEl.className = "rg-spr-fallback";
    iconFallbackEl.textContent = "神";
    iconEl.appendChild(iconFallbackEl);
    iconBox.appendChild(iconEl);

    const heroCopy = this.doc.createElement("div");
    heroCopy.className = "rg-forge-fusion-copy";

    const nameEl = this.doc.createElement("div");
    nameEl.className = "rg-forge-fusion-name";

    const ingredientsRow = this.doc.createElement("div");
    ingredientsRow.className = "rg-forge-fusion-ingredients";

    const ingFirstEl = this.doc.createElement("span");
    ingFirstEl.className = "rg-forge-fusion-ing";
    const ingJoin = this.doc.createElement("span");
    ingJoin.className = "rg-forge-fusion-join";
    ingJoin.textContent = "+";
    const ingSecondEl = this.doc.createElement("span");
    ingSecondEl.className = "rg-forge-fusion-ing";
    const ingArrow = this.doc.createElement("span");
    ingArrow.className = "rg-forge-fusion-arrow";
    ingArrow.textContent = "→";
    const ingStatusEl = this.doc.createElement("span");
    ingStatusEl.className = "rg-forge-fusion-ing-status";

    ingredientsRow.append(ingFirstEl, ingJoin, ingSecondEl, ingArrow, ingStatusEl);
    heroCopy.append(nameEl, ingredientsRow);
    heroRow.append(iconBox, heroCopy);

    const descEl = this.doc.createElement("div");
    descEl.className = "rg-forge-fusion-desc";

    const ctaEl = this.doc.createElement("div");
    ctaEl.className = "rg-forge-fusion-cta";

    buttonEl.append(topRow, heroRow, descEl, ctaEl);

    const node: ForgeFusionCardNode = {
      buttonEl,
      ingFirstEl,
      ingSecondEl,
      ingStatusEl,
      iconEl,
      iconFallbackEl,
      nameEl,
      primaryBadgeEl,
      primaryIconEl,
      primaryFallbackEl,
      primaryLabelEl,
      secondaryBadgeEl,
      secondaryIconEl,
      secondaryFallbackEl,
      secondaryLabelEl,
      costEl,
      descEl,
      ctaEl,
      onClick: () => {
        if (
          node.hasIngredients !== true ||
          node.canAfford !== true ||
          node.alreadyForged === true ||
          node.recipeId.length === 0
        ) {
          return;
        }
        this.callbacks.onForgeFuseWeapon?.(node.recipeId);
      },
      unwatchIcon: null,
      recipeId: "",
      resultWeaponId: "",
      resultWeaponName: "",
      primaryElement: null,
      secondaryElement: null,
      ingredientsKey: "",
      description: "",
      costCoins: -1,
      canAfford: null,
      hasIngredients: null,
      alreadyForged: null,
      spriteKey: "",
    };

    buttonEl.addEventListener("click", node.onClick);
    return node;
  }

  private syncOptions(
    options: ReadonlyArray<ForgeOptionSnapshot>,
    hasFusions: boolean,
  ): void {
    const isEmpty = options.length === 0 && !hasFusions;
    if (isEmpty !== this.lastOptionsEmpty) {
      this.lastOptionsEmpty = isEmpty;
      this.optionsEmptyEl.dataset.visible = isEmpty ? "true" : "false";
    }

    while (this.cardPool.length < options.length) {
      const node = this.createCardNode();
      this.optionsGridEl.appendChild(node.buttonEl);
      this.cardPool.push(node);
    }

    while (this.cardPool.length > options.length) {
      const popped = this.cardPool.pop()!;
      popped.buttonEl.removeEventListener("click", popped.onClick);
      if (popped.unwatchIcon) {
        popped.unwatchIcon();
        popped.unwatchIcon = null;
      }
      this.wuxingIconEls.delete(popped.elIconEl);
      popped.buttonEl.remove();
    }

    for (let i = 0; i < options.length; i++) {
      const opt = options[i]!;
      const node = this.cardPool[i]!;

      if (opt.id !== node.optionId) {
        node.optionId = opt.id;
        node.buttonEl.dataset.optionId = opt.id;
      }

      if (opt.kind !== node.kind) {
        node.kind = opt.kind;
        const kindMeta = FORGE_OPTION_KIND_META[opt.kind];
        node.buttonEl.dataset.kind = opt.kind;
        node.buttonEl.style.setProperty("--rg-forge-kind-border", kindMeta.borderColor);
        node.buttonEl.style.setProperty("--rg-forge-kind-bg", kindMeta.badgeBg);
        node.buttonEl.style.setProperty("--rg-forge-kind-text", kindMeta.textColor);
        node.kindEl.textContent = kindMeta.label;
      }

      if (opt.element !== node.element) {
        node.element = opt.element;
        const theme = WUXING_THEMES[opt.element];
        node.buttonEl.dataset.element = opt.element;
        node.elBadgeEl.style.setProperty("--rg-el-outline", theme.outlineColor);
        node.elBadgeEl.style.setProperty("--rg-el-dark", theme.darkColor);
        node.elLabelEl.textContent = theme.shortLabel;
        node.elFallbackEl.textContent = theme.shortLabel;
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

      if (opt.name !== node.name) {
        node.name = opt.name;
        node.nameEl.textContent = opt.name;
        node.iconFallbackEl.textContent =
          opt.name.length > 0 ? opt.name.slice(0, 1) : FORGE_OPTION_KIND_META[opt.kind].glyph;
        node.buttonEl.setAttribute("aria-label", `${FORGE_OPTION_KIND_META[opt.kind].label}：${opt.name}`);
      }

      if (opt.description !== node.description) {
        node.description = opt.description;
        node.descEl.textContent = opt.description;
      }

      const spriteKey = `${opt.id}|${opt.kind}|${opt.element}|${opt.spriteId}`;
      if (spriteKey !== node.spriteKey) {
        node.spriteKey = spriteKey;
        if (node.unwatchIcon) {
          node.unwatchIcon();
          node.unwatchIcon = null;
        }
        node.iconEl.classList.remove("rg-spr-loaded");
        const slice = resolveForgeOptionIcon(opt.id, opt.kind, opt.element, opt.spriteId);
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

      const safeCost = Math.max(0, Math.floor(opt.costCoins));
      if (
        safeCost !== node.costCoins ||
        opt.canAfford !== node.canAfford ||
        opt.applied !== node.applied
      ) {
        node.costCoins = safeCost;
        node.canAfford = opt.canAfford;
        node.applied = opt.applied;

        const clickable = !opt.applied && opt.canAfford;
        node.buttonEl.disabled = !clickable;
        node.buttonEl.dataset.applied = opt.applied ? "true" : "false";
        node.buttonEl.dataset.affordable = opt.canAfford ? "true" : "false";

        if (opt.applied) {
          node.costEl.textContent = "已施加";
          node.ctaEl.textContent = "已淬炼完成";
        } else if (!opt.canAfford) {
          node.costEl.textContent = `${safeCost} 灵石`;
          node.ctaEl.textContent = `灵石不足（需 ${safeCost}）`;
        } else {
          node.costEl.textContent = `${safeCost} 灵石`;
          node.ctaEl.textContent = `${FORGE_OPTION_KIND_META[opt.kind].ctaLabel} · ${safeCost} 灵石`;
        }
      }
    }
  }

  private createCardNode(): ForgeOptionCardNode {
    const buttonEl = this.doc.createElement("button");
    buttonEl.type = "button";
    buttonEl.className = "rg-panel rg-forge-card";
    buttonEl.setAttribute("role", "listitem");

    const topRow = this.doc.createElement("div");
    topRow.className = "rg-forge-card-top";

    const kindEl = this.doc.createElement("span");
    kindEl.className = "rg-forge-kind-tag";

    const elBadgeEl = this.doc.createElement("span");
    elBadgeEl.className = "rg-forge-card-el";

    const elIconEl = this.doc.createElement("span");
    elIconEl.className = "rg-spr rg-forge-card-el-icon";
    const elFallbackEl = this.doc.createElement("span");
    elFallbackEl.className = "rg-spr-fallback";
    elIconEl.appendChild(elFallbackEl);
    this.wuxingIconEls.add(elIconEl);

    const elLabelEl = this.doc.createElement("span");
    elLabelEl.className = "rg-forge-card-el-label";
    elBadgeEl.append(elIconEl, elLabelEl);

    const costEl = this.doc.createElement("span");
    costEl.className = "rg-forge-card-cost";

    topRow.append(kindEl, elBadgeEl, costEl);

    const heroRow = this.doc.createElement("div");
    heroRow.className = "rg-forge-card-hero";

    const iconBox = this.doc.createElement("div");
    iconBox.className = "rg-forge-card-icon-box";

    const iconEl = this.doc.createElement("span");
    iconEl.className = "rg-spr rg-forge-card-icon";
    const iconFallbackEl = this.doc.createElement("span");
    iconFallbackEl.className = "rg-spr-fallback";
    iconFallbackEl.textContent = "淬";
    iconEl.appendChild(iconFallbackEl);
    iconBox.appendChild(iconEl);

    const nameEl = this.doc.createElement("div");
    nameEl.className = "rg-forge-card-name";

    heroRow.append(iconBox, nameEl);

    const descEl = this.doc.createElement("div");
    descEl.className = "rg-forge-card-desc";

    const ctaEl = this.doc.createElement("div");
    ctaEl.className = "rg-forge-card-cta";

    buttonEl.append(topRow, heroRow, descEl, ctaEl);

    const node: ForgeOptionCardNode = {
      buttonEl,
      kindEl,
      elBadgeEl,
      elIconEl,
      elFallbackEl,
      elLabelEl,
      costEl,
      iconEl,
      iconFallbackEl,
      nameEl,
      descEl,
      ctaEl,
      onClick: () => {
        if (node.applied === true || node.canAfford !== true || node.optionId.length === 0) {
          return;
        }
        this.callbacks.onForgeSelectOption?.(node.optionId);
      },
      unwatchIcon: null,
      optionId: "",
      kind: null,
      element: null,
      name: "",
      description: "",
      costCoins: -1,
      canAfford: null,
      applied: null,
      spriteKey: "",
    };

    buttonEl.addEventListener("click", node.onClick);
    return node;
  }
}

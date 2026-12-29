import type {
  BreakthroughStateSnapshot,
  CultivationArtChoiceSnapshot,
  CultivationArtRarity,
  CultivationRealmId,
  GamePhase,
  UiCallbacks,
  WuXingElement,
} from "./contract.js";
import {
  CULTIVATION_RARITY_META,
  CULTIVATION_REALM_META,
  WUXING_THEMES,
} from "./constants.js";
import {
  applySpriteSlice,
  resolveCultivationArtIcon,
  UI_SPRITE_SHEETS,
  type HudSpritePreloader,
} from "./sprites.js";

interface BreakthroughCardNode {
  readonly buttonEl: HTMLButtonElement;
  readonly hotkeyEl: HTMLSpanElement;
  readonly rarityEl: HTMLSpanElement;
  readonly stacksEl: HTMLSpanElement;
  readonly iconBoxEl: HTMLDivElement;
  readonly iconEl: HTMLSpanElement;
  readonly iconFallbackEl: HTMLSpanElement;
  readonly nameEl: HTMLDivElement;
  readonly elBadgeEl: HTMLSpanElement;
  readonly elIconEl: HTMLSpanElement;
  readonly elFallbackEl: HTMLSpanElement;
  readonly elLabelEl: HTMLSpanElement;
  readonly tagEl: HTMLSpanElement;
  readonly descEl: HTMLDivElement;
  readonly ctaEl: HTMLDivElement;
  readonly onClick: () => void;
  unwatchIcon: (() => void) | null;
  artId: string;
  name: string;
  description: string;
  rarity: CultivationArtRarity | null;
  element: WuXingElement | null;
  spriteKey: string;
  stacksKey: string;
  tagLabel: string;
  ctaText: string;
}

/**
 * Full-screen ancient Xianxia scroll overlay for `gamePhase === "breakthrough"`.
 *
 * - Strictly consumes `BreakthroughStateSnapshot` with field-level dirty checking (0 redundant writes at 60Hz).
 * - Triggers `callbacks.onSelectBreakthroughArt?.(choice.id)` on card click/tap.
 * - Does NOT attach a global keydown listener for `1/2/3` because keyboard `1/2/3` interception
 *   in `breakthrough` phase is owned by the engine input loop (preventing duplicate selection triggers).
 * - Adapts cleanly to PC & short-height mobile landscape viewports (667x375 / 844x390 / 915x412)
 *   with safe-area insets and >= 44x44px touch targets.
 */
export class BreakthroughOverlayController {
  public readonly overlayEl: HTMLDivElement;

  private readonly doc: Document;
  private readonly callbacks: UiCallbacks;
  private readonly preloader: HudSpritePreloader;

  private readonly realmGlyphEl: HTMLSpanElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly levelBadgeEl: HTMLSpanElement;
  private readonly hintEl: HTMLDivElement;
  private readonly cardsGridEl: HTMLDivElement;

  private readonly cardPool: BreakthroughCardNode[] = [];
  private readonly wuxingIconEls = new Set<HTMLElement>();
  private readonly unwatchWuxing: () => void;
  private wuxingLoaded = false;

  private lastVisible: boolean | null = null;
  private lastTouchLayout: boolean | null = null;
  private lastRealmId: CultivationRealmId | null = null;
  private lastRealmName = "";
  private lastLevel = -1;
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
    this.overlayEl.className = "rg-breakthrough-overlay";
    this.overlayEl.dataset.visible = "false";
    this.overlayEl.setAttribute("role", "dialog");
    this.overlayEl.setAttribute("aria-modal", "true");
    this.overlayEl.setAttribute("aria-label", "境界突破 · 三选一心法");

    const shell = doc.createElement("div");
    shell.className = "rg-bt-shell";

    const headerPanel = doc.createElement("header");
    headerPanel.className = "rg-panel rg-bt-header";
    attachCorners(headerPanel);

    const emblemRow = doc.createElement("div");
    emblemRow.className = "rg-bt-emblem-row";

    this.realmGlyphEl = doc.createElement("span");
    this.realmGlyphEl.className = "rg-bt-realm-glyph";
    this.realmGlyphEl.textContent = "境";

    const headerCopy = doc.createElement("div");
    headerCopy.className = "rg-bt-header-copy";

    const subtitle = doc.createElement("div");
    subtitle.className = "rg-bt-subtitle";
    subtitle.textContent = "REALM BREAKTHROUGH · 渡劫破境";

    const titleRow = doc.createElement("div");
    titleRow.className = "rg-bt-title-row";

    this.titleEl = doc.createElement("h2");
    this.titleEl.className = "rg-bt-title";
    this.titleEl.textContent = "突破成功";

    this.levelBadgeEl = doc.createElement("span");
    this.levelBadgeEl.className = "rg-bt-level-badge";
    this.levelBadgeEl.textContent = "第 2 境";

    titleRow.append(this.titleEl, this.levelBadgeEl);

    this.hintEl = doc.createElement("div");
    this.hintEl.className = "rg-bt-hint";
    this.hintEl.textContent = "择一门本命心法融会贯通（点击卷轴或按 1 / 2 / 3 快捷选定）";

    headerCopy.append(subtitle, titleRow, this.hintEl);
    emblemRow.append(this.realmGlyphEl, headerCopy);
    headerPanel.appendChild(emblemRow);

    this.cardsGridEl = doc.createElement("div");
    this.cardsGridEl.className = "rg-bt-cards";
    this.cardsGridEl.setAttribute("role", "list");
    this.cardsGridEl.setAttribute("aria-label", "可选本命心法列表");

    shell.append(headerPanel, this.cardsGridEl);
    this.overlayEl.appendChild(shell);

    this.unwatchWuxing = preloader.watch(UI_SPRITE_SHEETS.wuxing.relativePath, (ok) => {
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
    breakthrough: BreakthroughStateSnapshot | null,
    isTouchLayout: boolean,
  ): void {
    if (this.disposed) {
      return;
    }

    const visible =
      phase === "breakthrough" &&
      breakthrough !== null &&
      breakthrough.choices.length > 0;

    if (visible !== this.lastVisible) {
      this.lastVisible = visible;
      this.overlayEl.dataset.visible = visible ? "true" : "false";
    }

    if (isTouchLayout !== this.lastTouchLayout) {
      this.lastTouchLayout = isTouchLayout;
      this.overlayEl.dataset.touch = isTouchLayout ? "true" : "false";
      this.hintEl.textContent = isTouchLayout
        ? "轻触下方心法卷轴择一领悟，立即加持本局修为"
        : "择一门本命心法融会贯通（点击卷轴或按 1 / 2 / 3 快捷选定）";
    }

    if (!visible || !breakthrough) {
      return;
    }

    if (
      breakthrough.targetRealmId !== this.lastRealmId ||
      breakthrough.targetRealmName !== this.lastRealmName ||
      breakthrough.level !== this.lastLevel
    ) {
      this.lastRealmId = breakthrough.targetRealmId;
      this.lastRealmName = breakthrough.targetRealmName;
      this.lastLevel = breakthrough.level;

      const realmMeta = CULTIVATION_REALM_META[breakthrough.targetRealmId];
      const realmLabel =
        breakthrough.targetRealmName.trim().length > 0
          ? breakthrough.targetRealmName.trim()
          : realmMeta.label;

      this.realmGlyphEl.textContent = realmMeta.glyph;
      this.realmGlyphEl.style.setProperty("--rg-realm-accent", realmMeta.accentColor);
      this.realmGlyphEl.style.setProperty("--rg-realm-bg", realmMeta.badgeBg);
      this.titleEl.textContent = `突破成功 · 晋入${realmLabel}境！`;
      this.levelBadgeEl.textContent = `第 ${Math.max(1, Math.floor(breakthrough.level))} 境`;
      this.levelBadgeEl.style.setProperty("--rg-realm-accent", realmMeta.accentColor);
    }

    this.syncChoices(breakthrough.choices, isTouchLayout);
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.unwatchWuxing();
    for (const node of this.cardPool) {
      node.buttonEl.removeEventListener("click", node.onClick);
      if (node.unwatchIcon) {
        node.unwatchIcon();
        node.unwatchIcon = null;
      }
    }
    this.cardPool.length = 0;
    this.wuxingIconEls.clear();
  }

  private syncChoices(
    choices: ReadonlyArray<CultivationArtChoiceSnapshot>,
    isTouchLayout: boolean,
  ): void {
    while (this.cardPool.length < choices.length) {
      const idx = this.cardPool.length;
      const node = this.createCardNode(idx);
      this.cardsGridEl.appendChild(node.buttonEl);
      this.cardPool.push(node);
    }

    while (this.cardPool.length > choices.length) {
      const popped = this.cardPool.pop()!;
      popped.buttonEl.removeEventListener("click", popped.onClick);
      if (popped.unwatchIcon) {
        popped.unwatchIcon();
        popped.unwatchIcon = null;
      }
      this.wuxingIconEls.delete(popped.elIconEl);
      popped.buttonEl.remove();
    }

    const ctaText = isTouchLayout ? "轻触领悟" : "点击领悟";

    for (let i = 0; i < choices.length; i++) {
      const choice = choices[i]!;
      const node = this.cardPool[i]!;

      if (choice.id !== node.artId) {
        node.artId = choice.id;
        node.buttonEl.dataset.artId = choice.id;
      }

      if (choice.rarity !== node.rarity) {
        node.rarity = choice.rarity;
        const rarityMeta = CULTIVATION_RARITY_META[choice.rarity];
        node.buttonEl.dataset.rarity = choice.rarity;
        node.buttonEl.style.setProperty("--rg-rarity-border", rarityMeta.borderColor);
        node.buttonEl.style.setProperty("--rg-rarity-glow", rarityMeta.glowColor);
        node.buttonEl.style.setProperty("--rg-rarity-badge-bg", rarityMeta.badgeBg);
        node.buttonEl.style.setProperty("--rg-rarity-text", rarityMeta.textColor);
        node.rarityEl.textContent = rarityMeta.label;
      }

      if (choice.element !== node.element) {
        node.element = choice.element;
        const elTheme = WUXING_THEMES[choice.element];
        node.buttonEl.dataset.element = choice.element;
        node.elBadgeEl.style.setProperty("--rg-el-outline", elTheme.outlineColor);
        node.elBadgeEl.style.setProperty("--rg-el-dark", elTheme.darkColor);
        node.elLabelEl.textContent = elTheme.label;
        node.elFallbackEl.textContent = elTheme.shortLabel;
        if (elTheme.spriteCol !== null) {
          node.elIconEl.dataset.hasSprite = "true";
          applySpriteSlice(node.elIconEl, UI_SPRITE_SHEETS.wuxing, elTheme.spriteCol, 0);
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

      if (choice.name !== node.name) {
        node.name = choice.name;
        node.nameEl.textContent = choice.name;
        node.iconFallbackEl.textContent = choice.name.length > 0 ? choice.name.slice(0, 1) : "诀";
        node.buttonEl.setAttribute("aria-label", `选择心法：${choice.name}`);
      }

      if (choice.tagLabel !== node.tagLabel) {
        node.tagLabel = choice.tagLabel;
        node.tagEl.textContent = choice.tagLabel;
      }

      if (choice.description !== node.description) {
        node.description = choice.description;
        node.descEl.textContent = choice.description;
      }

      const curStacks = Math.max(0, Math.floor(choice.currentStacks));
      const maxStacks = Math.max(1, Math.floor(choice.maxStacks));
      const stacksKey = `${curStacks}/${maxStacks}`;
      if (stacksKey !== node.stacksKey) {
        node.stacksKey = stacksKey;
        node.stacksEl.dataset.upgrading = curStacks > 0 ? "true" : "false";
        node.stacksEl.textContent =
          curStacks > 0 ? `层数 ${curStacks}/${maxStacks} ↑` : `层数 ${curStacks}/${maxStacks}`;
      }

      const spriteKey = `${choice.id}|${choice.spriteId}`;
      if (spriteKey !== node.spriteKey) {
        node.spriteKey = spriteKey;
        if (node.unwatchIcon) {
          node.unwatchIcon();
          node.unwatchIcon = null;
        }
        node.iconEl.classList.remove("rg-spr-loaded");
        const slice = resolveCultivationArtIcon(choice.id, choice.spriteId);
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

      if (ctaText !== node.ctaText) {
        node.ctaText = ctaText;
        node.ctaEl.textContent = ctaText;
      }
    }
  }

  private createCardNode(index: number): BreakthroughCardNode {
    const buttonEl = this.doc.createElement("button");
    buttonEl.type = "button";
    buttonEl.className = "rg-panel rg-bt-card";
    buttonEl.setAttribute("role", "listitem");

    const topRow = this.doc.createElement("div");
    topRow.className = "rg-bt-card-top";

    const hotkeyEl = this.doc.createElement("span");
    hotkeyEl.className = "rg-bt-hotkey";
    hotkeyEl.textContent = `[${index + 1}]`;

    const rarityEl = this.doc.createElement("span");
    rarityEl.className = "rg-bt-rarity";

    const stacksEl = this.doc.createElement("span");
    stacksEl.className = "rg-bt-stacks";

    topRow.append(hotkeyEl, rarityEl, stacksEl);

    const heroRow = this.doc.createElement("div");
    heroRow.className = "rg-bt-card-hero";

    const iconBoxEl = this.doc.createElement("div");
    iconBoxEl.className = "rg-bt-icon-box";

    const iconEl = this.doc.createElement("span");
    iconEl.className = "rg-spr rg-bt-icon";
    const iconFallbackEl = this.doc.createElement("span");
    iconFallbackEl.className = "rg-spr-fallback";
    iconFallbackEl.textContent = "诀";
    iconEl.appendChild(iconFallbackEl);
    iconBoxEl.appendChild(iconEl);

    const titleMeta = this.doc.createElement("div");
    titleMeta.className = "rg-bt-card-title-meta";

    const nameEl = this.doc.createElement("div");
    nameEl.className = "rg-bt-card-name";

    const pillsRow = this.doc.createElement("div");
    pillsRow.className = "rg-bt-card-pills";

    const elBadgeEl = this.doc.createElement("span");
    elBadgeEl.className = "rg-bt-el-badge";

    const elIconEl = this.doc.createElement("span");
    elIconEl.className = "rg-spr rg-bt-el-icon";
    const elFallbackEl = this.doc.createElement("span");
    elFallbackEl.className = "rg-spr-fallback";
    elIconEl.appendChild(elFallbackEl);
    this.wuxingIconEls.add(elIconEl);

    const elLabelEl = this.doc.createElement("span");
    elLabelEl.className = "rg-bt-el-label";

    elBadgeEl.append(elIconEl, elLabelEl);

    const tagEl = this.doc.createElement("span");
    tagEl.className = "rg-bt-tag";

    pillsRow.append(elBadgeEl, tagEl);
    titleMeta.append(nameEl, pillsRow);
    heroRow.append(iconBoxEl, titleMeta);

    const descEl = this.doc.createElement("div");
    descEl.className = "rg-bt-card-desc";

    const ctaEl = this.doc.createElement("div");
    ctaEl.className = "rg-bt-card-cta";
    ctaEl.textContent = "点击领悟";

    buttonEl.append(topRow, heroRow, descEl, ctaEl);

    const node: BreakthroughCardNode = {
      buttonEl,
      hotkeyEl,
      rarityEl,
      stacksEl,
      iconBoxEl,
      iconEl,
      iconFallbackEl,
      nameEl,
      elBadgeEl,
      elIconEl,
      elFallbackEl,
      elLabelEl,
      tagEl,
      descEl,
      ctaEl,
      onClick: () => {
        if (node.artId.length > 0) {
          this.callbacks.onSelectBreakthroughArt?.(node.artId);
        }
      },
      unwatchIcon: null,
      artId: "",
      name: "",
      description: "",
      rarity: null,
      element: null,
      spriteKey: "",
      stacksKey: "",
      tagLabel: "",
      ctaText: "点击领悟",
    };

    buttonEl.addEventListener("click", node.onClick);
    return node;
  }
}

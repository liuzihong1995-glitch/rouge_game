import type {
  EncounterChoiceSnapshot,
  EncounterStateSnapshot,
  GamePhase,
  UiCallbacks,
} from "./contract.js";
import { resolveEncounterRiskMeta } from "./constants.js";
import {
  applySpriteSlice,
  resolveNpcOrEncounterIcon,
  type HudSpritePreloader,
} from "./sprites.js";

interface EncounterChoiceNode {
  readonly buttonEl: HTMLButtonElement;
  readonly labelEl: HTMLSpanElement;
  readonly riskEl: HTMLSpanElement;
  readonly costRowEl: HTMLDivElement;
  readonly costValEl: HTMLSpanElement;
  readonly rewardValEl: HTMLSpanElement;
  readonly disabledReasonEl: HTMLDivElement;
  readonly onClick: () => void;
  choiceId: string;
  label: string;
  costText: string;
  rewardText: string;
  riskTag: string;
  available: boolean | null;
  disabledReason: string;
}

/**
 * Full-screen dark mystic Xianxia scroll overlay for `gamePhase === "encounter"`.
 *
 * - Strictly consumes `EncounterStateSnapshot` with field-level dirty checking (0 redundant writes at 60Hz).
 * - Renders encounter title, optional NPC name/portrait, narrative scroll, and choice cards
 *   showing `costText`, `rewardText`, `riskTag`, and grayed-out `disabledReason` when unavailable.
 * - After resolution (`resolved === true`), displays `outcomeText` and the primary "继续前行" button
 *   triggering `callbacks.onEncounterClose?.()`.
 * - Adapts cleanly to PC & short-height mobile landscape viewports with `env(safe-area-inset-*)`,
 *   smooth vertical scrolling, and >= 44x44px touch targets.
 */
export class EncounterOverlayController {
  public readonly overlayEl: HTMLDivElement;

  private readonly doc: Document;
  private readonly callbacks: UiCallbacks;
  private readonly preloader: HudSpritePreloader;

  private readonly emblemIconEl: HTMLSpanElement;
  private readonly emblemFallbackEl: HTMLSpanElement;
  private readonly titleEl: HTMLHeadingElement;
  private readonly npcBadgeEl: HTMLSpanElement;
  private readonly descEl: HTMLDivElement;
  private readonly choicesGridEl: HTMLDivElement;
  private readonly outcomeBoxEl: HTMLDivElement;
  private readonly outcomeTextEl: HTMLDivElement;
  private readonly footerHintEl: HTMLDivElement;
  private readonly closeBtnEl: HTMLButtonElement;

  private readonly choicePool: EncounterChoiceNode[] = [];
  private readonly onCloseClick: () => void;
  private unwatchEmblem: (() => void) | null = null;

  private lastVisible: boolean | null = null;
  private lastTouchLayout: boolean | null = null;
  private lastEncounterId = "";
  private lastTitle = "";
  private lastDescription = "";
  private lastNpcName = "";
  private lastSpriteKey = "";
  private lastResolved: boolean | null = null;
  private lastOutcomeText = "";
  private lastShowCloseBtn: boolean | null = null;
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
    this.overlayEl.className = "rg-encounter-overlay";
    this.overlayEl.dataset.visible = "false";
    this.overlayEl.dataset.resolved = "false";
    this.overlayEl.setAttribute("role", "dialog");
    this.overlayEl.setAttribute("aria-modal", "true");
    this.overlayEl.setAttribute("aria-label", "秘境奇遇抉择");

    const shell = doc.createElement("div");
    shell.className = "rg-panel rg-enc-shell";
    attachCorners(shell);

    // ==================== Header ====================
    const header = doc.createElement("header");
    header.className = "rg-enc-header";

    const emblemBox = doc.createElement("div");
    emblemBox.className = "rg-enc-emblem-box";

    this.emblemIconEl = doc.createElement("span");
    this.emblemIconEl.className = "rg-spr rg-enc-emblem-icon";
    this.emblemFallbackEl = doc.createElement("span");
    this.emblemFallbackEl.className = "rg-spr-fallback";
    this.emblemFallbackEl.textContent = "缘";
    this.emblemIconEl.appendChild(this.emblemFallbackEl);
    emblemBox.appendChild(this.emblemIconEl);

    const headCopy = doc.createElement("div");
    headCopy.className = "rg-enc-head-copy";

    const subtitle = doc.createElement("div");
    subtitle.className = "rg-enc-subtitle";
    subtitle.textContent = "MYSTIC ENCOUNTER · 秘境奇遇";

    const titleRow = doc.createElement("div");
    titleRow.className = "rg-enc-title-row";

    this.titleEl = doc.createElement("h2");
    this.titleEl.className = "rg-enc-title";
    this.titleEl.textContent = "秘境奇遇";

    this.npcBadgeEl = doc.createElement("span");
    this.npcBadgeEl.className = "rg-enc-npc-badge";
    this.npcBadgeEl.dataset.visible = "false";

    titleRow.append(this.titleEl, this.npcBadgeEl);
    headCopy.append(subtitle, titleRow);
    header.append(emblemBox, headCopy);

    // ==================== Scrollable Content Body ====================
    const bodyScroll = doc.createElement("div");
    bodyScroll.className = "rg-enc-body-scroll";

    this.descEl = doc.createElement("div");
    this.descEl.className = "rg-enc-desc";

    this.choicesGridEl = doc.createElement("div");
    this.choicesGridEl.className = "rg-enc-choices";
    this.choicesGridEl.dataset.visible = "true";
    this.choicesGridEl.setAttribute("role", "list");
    this.choicesGridEl.setAttribute("aria-label", "奇遇抉择选项");

    this.outcomeBoxEl = doc.createElement("div");
    this.outcomeBoxEl.className = "rg-enc-outcome-box";
    this.outcomeBoxEl.dataset.visible = "false";
    this.outcomeBoxEl.setAttribute("role", "status");
    this.outcomeBoxEl.setAttribute("aria-live", "polite");

    const outcomeHeading = doc.createElement("div");
    outcomeHeading.className = "rg-enc-outcome-heading";
    outcomeHeading.textContent = "✦ 因果既定 · 奇遇结语 ✦";

    this.outcomeTextEl = doc.createElement("div");
    this.outcomeTextEl.className = "rg-enc-outcome-text";

    this.outcomeBoxEl.append(outcomeHeading, this.outcomeTextEl);
    bodyScroll.append(this.descEl, this.choicesGridEl, this.outcomeBoxEl);

    // ==================== Footer ====================
    const footer = doc.createElement("footer");
    footer.className = "rg-enc-footer";

    this.footerHintEl = doc.createElement("div");
    this.footerHintEl.className = "rg-enc-footer-hint";
    this.footerHintEl.textContent = "审度因果，择一机缘前行";

    this.closeBtnEl = doc.createElement("button");
    this.closeBtnEl.type = "button";
    this.closeBtnEl.className = "rg-btn rg-btn-primary rg-enc-close-btn";
    this.closeBtnEl.dataset.visible = "false";
    this.closeBtnEl.textContent = "继续前行";

    this.onCloseClick = () => {
      this.callbacks.onEncounterClose?.();
    };
    this.closeBtnEl.addEventListener("click", this.onCloseClick);

    footer.append(this.footerHintEl, this.closeBtnEl);
    shell.append(header, bodyScroll, footer);
    this.overlayEl.appendChild(shell);
  }

  public update(
    phase: GamePhase,
    encounter: EncounterStateSnapshot | null,
    isTouchLayout: boolean,
  ): void {
    if (this.disposed) {
      return;
    }

    const visible = phase === "encounter" && encounter !== null;
    if (visible !== this.lastVisible) {
      this.lastVisible = visible;
      this.overlayEl.dataset.visible = visible ? "true" : "false";
    }

    if (isTouchLayout !== this.lastTouchLayout) {
      this.lastTouchLayout = isTouchLayout;
      this.overlayEl.dataset.touch = isTouchLayout ? "true" : "false";
    }

    if (!visible || !encounter) {
      return;
    }

    if (encounter.id !== this.lastEncounterId) {
      this.lastEncounterId = encounter.id;
      this.overlayEl.dataset.encounterId = encounter.id;
    }

    if (encounter.title !== this.lastTitle) {
      this.lastTitle = encounter.title;
      this.titleEl.textContent = encounter.title;
      this.emblemFallbackEl.textContent =
        encounter.title.length > 0 ? encounter.title.slice(0, 1) : "缘";
    }

    const cleanNpcName =
      typeof encounter.npcName === "string" ? encounter.npcName.trim() : "";
    if (cleanNpcName !== this.lastNpcName) {
      this.lastNpcName = cleanNpcName;
      const hasNpc = cleanNpcName.length > 0;
      this.npcBadgeEl.dataset.visible = hasNpc ? "true" : "false";
      this.npcBadgeEl.textContent = hasNpc ? `人物 · ${cleanNpcName}` : "";
    }

    if (encounter.description !== this.lastDescription) {
      this.lastDescription = encounter.description;
      this.descEl.textContent = encounter.description;
    }

    const spriteKey = `${encounter.id}|${encounter.spriteId}`;
    if (spriteKey !== this.lastSpriteKey) {
      this.lastSpriteKey = spriteKey;
      if (this.unwatchEmblem) {
        this.unwatchEmblem();
        this.unwatchEmblem = null;
      }
      this.emblemIconEl.classList.remove("rg-spr-loaded");
      const slice = resolveNpcOrEncounterIcon(encounter.id, encounter.spriteId);
      if (slice) {
        applySpriteSlice(this.emblemIconEl, slice.sheet, slice.col, slice.row);
        this.unwatchEmblem = this.preloader.watch(slice.sheet.relativePath, (ok) => {
          if (ok && this.lastSpriteKey === spriteKey && !this.disposed) {
            this.emblemIconEl.classList.add("rg-spr-loaded");
          }
        });
      } else {
        this.emblemIconEl.style.backgroundImage = "";
      }
    }

    const resolved = Boolean(encounter.resolved);
    const showCloseBtn = resolved || encounter.choices.length === 0;

    if (resolved !== this.lastResolved) {
      this.lastResolved = resolved;
      this.overlayEl.dataset.resolved = resolved ? "true" : "false";
      this.choicesGridEl.dataset.visible = resolved ? "false" : "true";
      this.outcomeBoxEl.dataset.visible = resolved ? "true" : "false";
      this.footerHintEl.textContent = resolved
        ? "奇遇已尘埃落定，整顿灵气继续探索秘境"
        : "审度因果，择一机缘前行";
    }

    if (showCloseBtn !== this.lastShowCloseBtn) {
      this.lastShowCloseBtn = showCloseBtn;
      this.closeBtnEl.dataset.visible = showCloseBtn ? "true" : "false";
    }

    const outcomeText =
      typeof encounter.outcomeText === "string" && encounter.outcomeText.trim().length > 0
        ? encounter.outcomeText.trim()
        : resolved
          ? "因果既定，灵雾散去。"
          : "";
    if (outcomeText !== this.lastOutcomeText) {
      this.lastOutcomeText = outcomeText;
      this.outcomeTextEl.textContent = outcomeText;
    }

    if (!resolved) {
      this.syncChoices(encounter.choices);
    }
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.closeBtnEl.removeEventListener("click", this.onCloseClick);
    if (this.unwatchEmblem) {
      this.unwatchEmblem();
      this.unwatchEmblem = null;
    }
    for (const node of this.choicePool) {
      node.buttonEl.removeEventListener("click", node.onClick);
    }
    this.choicePool.length = 0;
  }

  private syncChoices(choices: ReadonlyArray<EncounterChoiceSnapshot>): void {
    while (this.choicePool.length < choices.length) {
      const node = this.createChoiceNode();
      this.choicesGridEl.appendChild(node.buttonEl);
      this.choicePool.push(node);
    }

    while (this.choicePool.length > choices.length) {
      const popped = this.choicePool.pop()!;
      popped.buttonEl.removeEventListener("click", popped.onClick);
      popped.buttonEl.remove();
    }

    for (let i = 0; i < choices.length; i++) {
      const choice = choices[i]!;
      const node = this.choicePool[i]!;

      if (choice.id !== node.choiceId) {
        node.choiceId = choice.id;
        node.buttonEl.dataset.choiceId = choice.id;
      }

      if (choice.label !== node.label) {
        node.label = choice.label;
        node.labelEl.textContent = choice.label;
        node.buttonEl.setAttribute("aria-label", choice.label);
      }

      if (choice.riskTag !== node.riskTag) {
        node.riskTag = choice.riskTag;
        const meta = resolveEncounterRiskMeta(choice.riskTag);
        node.buttonEl.dataset.risk = meta.key;
        node.buttonEl.style.setProperty("--rg-enc-risk-border", meta.borderColor);
        node.riskEl.style.setProperty("--rg-enc-risk-border", meta.borderColor);
        node.riskEl.style.setProperty("--rg-enc-risk-bg", meta.bgColor);
        node.riskEl.style.setProperty("--rg-enc-risk-text", meta.textColor);
        node.riskEl.textContent = meta.label;
      }

      const costText = choice.costText.trim().length > 0 ? choice.costText.trim() : "无代价";
      if (costText !== node.costText) {
        node.costText = costText;
        node.costValEl.textContent = costText;
        node.costRowEl.dataset.free = costText === "无代价" ? "true" : "false";
      }

      const rewardText =
        choice.rewardText.trim().length > 0 ? choice.rewardText.trim() : "未知机缘";
      if (rewardText !== node.rewardText) {
        node.rewardText = rewardText;
        node.rewardValEl.textContent = rewardText;
      }

      const reason =
        !choice.available
          ? typeof choice.disabledReason === "string" && choice.disabledReason.trim().length > 0
            ? choice.disabledReason.trim()
            : "暂不满足此抉择条件"
          : "";
      if (choice.available !== node.available || reason !== node.disabledReason) {
        node.available = choice.available;
        node.disabledReason = reason;
        node.buttonEl.disabled = !choice.available;
        node.buttonEl.dataset.available = choice.available ? "true" : "false";
        node.disabledReasonEl.dataset.visible = !choice.available ? "true" : "false";
        node.disabledReasonEl.textContent = reason;
      }
    }
  }

  private createChoiceNode(): EncounterChoiceNode {
    const buttonEl = this.doc.createElement("button");
    buttonEl.type = "button";
    buttonEl.className = "rg-panel rg-enc-choice";
    buttonEl.setAttribute("role", "listitem");

    const topRow = this.doc.createElement("div");
    topRow.className = "rg-enc-choice-top";

    const labelEl = this.doc.createElement("span");
    labelEl.className = "rg-enc-choice-label";

    const riskEl = this.doc.createElement("span");
    riskEl.className = "rg-enc-risk-tag";

    topRow.append(labelEl, riskEl);

    const details = docCreateDetails(this.doc);

    const disabledReasonEl = this.doc.createElement("div");
    disabledReasonEl.className = "rg-enc-disabled-reason";
    disabledReasonEl.dataset.visible = "false";

    buttonEl.append(topRow, details.wrapEl, disabledReasonEl);

    const node: EncounterChoiceNode = {
      buttonEl,
      labelEl,
      riskEl,
      costRowEl: details.costRowEl,
      costValEl: details.costValEl,
      rewardValEl: details.rewardValEl,
      disabledReasonEl,
      onClick: () => {
        if (node.available !== true || node.choiceId.length === 0) {
          return;
        }
        this.callbacks.onEncounterSelectChoice?.(node.choiceId);
      },
      choiceId: "",
      label: "",
      costText: "",
      rewardText: "",
      riskTag: "",
      available: null,
      disabledReason: "",
    };

    buttonEl.addEventListener("click", node.onClick);
    return node;
  }
}

function docCreateDetails(doc: Document): {
  wrapEl: HTMLDivElement;
  costRowEl: HTMLDivElement;
  costValEl: HTMLSpanElement;
  rewardValEl: HTMLSpanElement;
} {
  const wrapEl = doc.createElement("div");
  wrapEl.className = "rg-enc-choice-details";

  const costRowEl = doc.createElement("div");
  costRowEl.className = "rg-enc-detail-row rg-enc-cost-row";
  costRowEl.dataset.free = "true";

  const costKey = doc.createElement("span");
  costKey.className = "rg-enc-detail-key";
  costKey.textContent = "代价";

  const costValEl = doc.createElement("span");
  costValEl.className = "rg-enc-detail-val rg-enc-cost-val";

  costRowEl.append(costKey, costValEl);

  const rewardRowEl = doc.createElement("div");
  rewardRowEl.className = "rg-enc-detail-row rg-enc-reward-row";

  const rewardKey = doc.createElement("span");
  rewardKey.className = "rg-enc-detail-key";
  rewardKey.textContent = "机缘";

  const rewardValEl = doc.createElement("span");
  rewardValEl.className = "rg-enc-detail-val rg-enc-reward-val";

  rewardRowEl.append(rewardKey, rewardValEl);
  wrapEl.append(costRowEl, rewardRowEl);

  return { wrapEl, costRowEl, costValEl, rewardValEl };
}

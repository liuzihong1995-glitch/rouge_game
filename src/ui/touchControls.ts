import type {
  ActiveItemSnapshot,
  GamePhase,
  HudStateSnapshot,
  InteractableHintSnapshot,
  TouchActionKind,
  TouchVector,
  UiCallbacks,
  WeaponSlotSnapshot,
  WuXingElement,
} from "./contract.js";
import { clamp01, WUXING_THEMES } from "./constants.js";
import {
  applySpriteSlice,
  resolveSpriteDescriptor,
  UI_SPRITE_SHEETS,
  type HudSpritePreloader,
} from "./sprites.js";

const LEFT_MAX_RADIUS_PX = 42;
const LEFT_DEADZONE_PX = 8;
const RIGHT_MAX_RADIUS_PX = 40;
const RIGHT_DEADZONE_PX = 8;
const RIGHT_MIN_MANUAL_MAG = 0.2;

interface SkillButtonRecord {
  readonly action: TouchActionKind;
  readonly buttonEl: HTMLButtonElement;
  readonly onPointerDown: (e: PointerEvent) => void;
  readonly onPointerEnd: (e: PointerEvent) => void;
  pointerId: number | null;
}

function safeSetPointerCapture(el: Element, pointerId: number): void {
  try {
    if (typeof el.setPointerCapture === "function") {
      el.setPointerCapture(pointerId);
    }
  } catch {
    // Graceful fallback in synthetic DOM or environments without pointer capture
  }
}

function safeReleasePointerCapture(el: Element, pointerId: number): void {
  try {
    if (
      typeof el.hasPointerCapture === "function" &&
      typeof el.releasePointerCapture === "function" &&
      el.hasPointerCapture(pointerId)
    ) {
      el.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore if capture was already released
  }
}

function clampUnitVector(vx: number, vy: number): TouchVector {
  if (!Number.isFinite(vx) || !Number.isFinite(vy)) {
    return { x: 0, y: 0 };
  }
  const len = Math.hypot(vx, vy);
  if (len <= 1) {
    return { x: vx, y: vy };
  }
  return { x: vx / len, y: vy / len };
}

function formatInteractLabel(hint: InteractableHintSnapshot): string {
  const base = hint.label.trim().length > 0 ? hint.label.trim() : "互动";
  if (
    typeof hint.costCoins === "number" &&
    Number.isFinite(hint.costCoins) &&
    hint.costCoins > 0 &&
    !base.includes("灵石") &&
    !base.includes(String(hint.costCoins))
  ) {
    return `${base}(${Math.floor(hint.costCoins)}灵石)`;
  }
  return base;
}

export class TouchControlsController {
  public readonly layerEl: HTMLDivElement;

  private readonly doc: Document;
  private readonly win: Window | null;
  private readonly callbacks: UiCallbacks;
  private readonly preloader: HudSpritePreloader;

  private readonly leftZoneEl: HTMLDivElement;
  private readonly leftBaseEl: HTMLDivElement;
  private readonly leftKnobEl: HTMLDivElement;

  private readonly rightZoneEl: HTMLDivElement;
  private readonly rightBaseEl: HTMLDivElement;
  private readonly rightKnobEl: HTMLDivElement;

  private readonly dodgeBtnEl: HTMLButtonElement;
  private readonly blankBtnEl: HTMLButtonElement;
  private readonly blankCountEl: HTMLSpanElement;
  private readonly activeBtnEl: HTMLButtonElement;
  private readonly activeIconEl: HTMLSpanElement;
  private readonly activeIconFallbackEl: HTMLSpanElement;
  private readonly activeCdRingEl: HTMLSpanElement;
  private readonly activeBadgeEl: HTMLSpanElement;
  private readonly reloadBtnEl: HTMLButtonElement;
  private readonly reloadRingEl: HTMLSpanElement;
  private readonly cycleBtnEl: HTMLButtonElement;
  private readonly interactBtnEl: HTMLButtonElement;
  private readonly interactIconEl: HTMLSpanElement;
  private readonly interactFallbackEl: HTMLSpanElement;
  private readonly interactLabelEl: HTMLSpanElement;

  private readonly mobileIconEls: HTMLElement[] = [];
  private readonly resourceIconEls: HTMLElement[] = [];
  private readonly skillButtons: SkillButtonRecord[] = [];
  private readonly unwatchMobileSheet: () => void;
  private readonly unwatchResourceSheet: () => void;
  private readonly unwatchChaosRiftSheet: () => void;
  private unwatchActiveItemSprite: (() => void) | null = null;
  private ornamentsLoaded = false;
  private chaosRiftLoaded = false;

  // Multi-touch isolated pointer state
  private leftPointerId: number | null = null;
  private leftOriginX = 0;
  private leftOriginY = 0;
  private leftEmittedX = 0;
  private leftEmittedY = 0;
  private leftActiveSent = false;

  private rightPointerId: number | null = null;
  private rightOriginX = 0;
  private rightOriginY = 0;
  private rightEmittedX = 0;
  private rightEmittedY = 0;
  private rightFiringSent = false;

  private lastProcessedEvent: Event | null = null;
  private controlsEnabled = false;
  private disposed = false;

  // Dirty-check caches for 60Hz zero-write fast path
  private lastBlanks = -1;
  private lastActivePresent: boolean | null = null;
  private lastActiveSpriteId = "";
  private lastActiveName = "";
  private lastActiveReady: boolean | null = null;
  private lastActiveCdPct = -1;
  private lastReloading: boolean | null = null;
  private lastReloadPct = -1;
  private lastCycleElement: WuXingElement | null = null;
  private lastInteractKey = "";

  // Bound event listeners for full teardown in dispose()
  private readonly onLeftDown: (e: PointerEvent) => void;
  private readonly onLeftMove: (e: PointerEvent) => void;
  private readonly onLeftEnd: (e: PointerEvent) => void;
  private readonly onRightDown: (e: PointerEvent) => void;
  private readonly onRightMove: (e: PointerEvent) => void;
  private readonly onRightEnd: (e: PointerEvent) => void;
  private readonly onWinMove: (e: PointerEvent) => void;
  private readonly onWinEnd: (e: PointerEvent) => void;
  private readonly onWindowBlur: () => void;
  private readonly onVisibilityChange: () => void;

  public constructor(
    doc: Document,
    callbacks: UiCallbacks,
    preloader: HudSpritePreloader,
  ) {
    this.doc = doc;
    this.win = doc.defaultView;
    this.callbacks = callbacks;
    this.preloader = preloader;

    this.layerEl = doc.createElement("div");
    this.layerEl.className = "rg-touch-layer";
    this.layerEl.dataset.visible = "false";
    this.layerEl.setAttribute("aria-label", "移动端触控操控层");

    // ==================== Left Move Joystick Zone ====================
    this.leftZoneEl = doc.createElement("div");
    this.leftZoneEl.className = "rg-touch-zone rg-touch-zone-left";
    this.leftZoneEl.dataset.stick = "move";
    this.leftZoneEl.setAttribute("aria-label", "左移动摇杆");

    this.leftBaseEl = doc.createElement("div");
    this.leftBaseEl.className = "rg-joy-base rg-joy-base-left";
    this.leftBaseEl.dataset.active = "false";

    const leftRing = doc.createElement("span");
    leftRing.className = "rg-joy-compass-ring";

    const leftTag = doc.createElement("span");
    leftTag.className = "rg-joy-center-glyph";
    leftTag.textContent = "步";

    this.leftKnobEl = doc.createElement("div");
    this.leftKnobEl.className = "rg-joy-knob rg-joy-knob-left";

    this.leftBaseEl.append(leftRing, leftTag, this.leftKnobEl);
    this.leftZoneEl.appendChild(this.leftBaseEl);

    // ==================== Right Aim Joystick + Thumb Arc Cluster ====================
    const rightCluster = doc.createElement("div");
    rightCluster.className = "rg-touch-right-cluster";

    this.rightZoneEl = doc.createElement("div");
    this.rightZoneEl.className = "rg-touch-zone rg-touch-zone-right";
    this.rightZoneEl.dataset.stick = "aim";
    this.rightZoneEl.setAttribute("aria-label", "右瞄准发射摇杆");

    this.rightBaseEl = doc.createElement("div");
    this.rightBaseEl.className = "rg-joy-base rg-joy-base-right";
    this.rightBaseEl.dataset.active = "false";
    this.rightBaseEl.dataset.autoFiring = "false";

    const rightRing = doc.createElement("span");
    rightRing.className = "rg-joy-compass-ring";

    const rightTag = doc.createElement("span");
    rightTag.className = "rg-joy-center-glyph";
    rightTag.textContent = "剑";

    this.rightKnobEl = doc.createElement("div");
    this.rightKnobEl.className = "rg-joy-knob rg-joy-knob-right";

    this.rightBaseEl.append(rightRing, rightTag, this.rightKnobEl);
    this.rightZoneEl.appendChild(this.rightBaseEl);

    // ==================== Right Thumb Arc Skill Buttons ====================
    // 1. Dodge (primary large thumb button)
    this.dodgeBtnEl = this.createSkillButton("dodge", "rg-skill-btn rg-skill-dodge", "身法翻滚");
    const dodgeIcon = this.createOrnamentIcon(9, "闪");
    const dodgeText = doc.createElement("span");
    dodgeText.className = "rg-skill-label";
    dodgeText.textContent = "翻滚";
    this.dodgeBtnEl.append(dodgeIcon, dodgeText);

    // 2. Blank talisman (with count badge & 0-count disabled visual)
    this.blankBtnEl = this.createSkillButton("blank", "rg-skill-btn rg-skill-blank", "破阵符清弹");
    this.blankBtnEl.dataset.disabled = "false";
    const blankIcon = doc.createElement("span");
    blankIcon.className = "rg-spr rg-skill-icon";
    applySpriteSlice(blankIcon, UI_SPRITE_SHEETS.resources, 0, 0);
    const blankFallback = doc.createElement("span");
    blankFallback.className = "rg-spr-fallback";
    blankFallback.textContent = "符";
    blankIcon.appendChild(blankFallback);
    this.resourceIconEls.push(blankIcon);

    this.blankCountEl = doc.createElement("span");
    this.blankCountEl.className = "rg-skill-badge";
    this.blankCountEl.textContent = "0";

    const blankLabel = doc.createElement("span");
    blankLabel.className = "rg-skill-label";
    blankLabel.textContent = "破阵";
    this.blankBtnEl.append(blankIcon, blankLabel, this.blankCountEl);

    // 3. Active treasure (dynamic sprite + radial charge progress + ready gold glow)
    this.activeBtnEl = this.createSkillButton(
      "active_item",
      "rg-skill-btn rg-skill-active",
      "催动主动法宝",
    );
    this.activeBtnEl.dataset.empty = "true";
    this.activeBtnEl.dataset.ready = "false";

    this.activeCdRingEl = doc.createElement("span");
    this.activeCdRingEl.className = "rg-skill-cd-ring";

    this.activeIconEl = doc.createElement("span");
    this.activeIconEl.className = "rg-spr rg-skill-icon";
    this.activeIconFallbackEl = doc.createElement("span");
    this.activeIconFallbackEl.className = "rg-spr-fallback";
    this.activeIconFallbackEl.textContent = "宝";
    this.activeIconEl.appendChild(this.activeIconFallbackEl);

    this.activeBadgeEl = doc.createElement("span");
    this.activeBadgeEl.className = "rg-skill-badge rg-skill-active-badge";
    this.activeBadgeEl.textContent = "0%";

    this.activeBtnEl.append(this.activeCdRingEl, this.activeIconEl, this.activeBadgeEl);

    // 4. Reload (qi breath reload)
    this.reloadBtnEl = this.createSkillButton("reload", "rg-skill-btn rg-skill-reload", "调息换弹");
    this.reloadBtnEl.dataset.reloading = "false";
    this.reloadRingEl = doc.createElement("span");
    this.reloadRingEl.className = "rg-skill-cd-ring rg-skill-reload-ring";
    const reloadIcon = this.createOrnamentIcon(10, "息");
    const reloadLabel = doc.createElement("span");
    reloadLabel.className = "rg-skill-label";
    reloadLabel.textContent = "换息";
    this.reloadBtnEl.append(this.reloadRingEl, reloadIcon, reloadLabel);

    // 5. Cycle weapon
    this.cycleBtnEl = this.createSkillButton(
      "cycle_weapon",
      "rg-skill-btn rg-skill-cycle",
      "切换法器",
    );
    const cycleIcon = this.createOrnamentIcon(11, "切");
    const cycleLabel = doc.createElement("span");
    cycleLabel.className = "rg-skill-label";
    cycleLabel.textContent = "切宝";
    this.cycleBtnEl.append(cycleIcon, cycleLabel);

    // 6. Dynamic highlight interact button
    this.interactBtnEl = this.createSkillButton(
      "interact",
      "rg-skill-btn rg-skill-interact",
      "互动",
    );
    this.interactBtnEl.dataset.available = "false";
    this.interactBtnEl.dataset.kind = "";
    this.interactBtnEl.dataset.chaosRift = "false";
    this.interactIconEl = this.createOrnamentIcon(12, "印");
    this.interactFallbackEl = this.interactIconEl.firstElementChild as HTMLSpanElement;
    this.interactLabelEl = doc.createElement("span");
    this.interactLabelEl.className = "rg-interact-label";
    this.interactLabelEl.textContent = "互动";
    this.interactBtnEl.append(this.interactIconEl, this.interactLabelEl);

    rightCluster.append(
      this.rightZoneEl,
      this.dodgeBtnEl,
      this.blankBtnEl,
      this.activeBtnEl,
      this.reloadBtnEl,
      this.cycleBtnEl,
      this.interactBtnEl,
    );

    this.layerEl.append(this.leftZoneEl, rightCluster);

    // ==================== Bind Pointer & Lifecycle Listeners ====================
    this.onLeftDown = (e: PointerEvent) => this.handleLeftDown(e);
    this.onLeftMove = (e: PointerEvent) => this.handleLeftMove(e);
    this.onLeftEnd = (e: PointerEvent) => this.handleLeftEnd(e);
    this.onRightDown = (e: PointerEvent) => this.handleRightDown(e);
    this.onRightMove = (e: PointerEvent) => this.handleRightMove(e);
    this.onRightEnd = (e: PointerEvent) => this.handleRightEnd(e);

    this.onWinMove = (e: PointerEvent) => {
      if (e === this.lastProcessedEvent) return;
      if (this.leftPointerId !== null && e.pointerId === this.leftPointerId) {
        this.handleLeftMove(e);
      } else if (this.rightPointerId !== null && e.pointerId === this.rightPointerId) {
        this.handleRightMove(e);
      }
    };

    this.onWinEnd = (e: PointerEvent) => {
      if (e === this.lastProcessedEvent) return;
      if (this.leftPointerId !== null && e.pointerId === this.leftPointerId) {
        this.handleLeftEnd(e);
      }
      if (this.rightPointerId !== null && e.pointerId === this.rightPointerId) {
        this.handleRightEnd(e);
      }
      for (const rec of this.skillButtons) {
        if (rec.pointerId !== null && e.pointerId === rec.pointerId) {
          this.releaseSkillButton(rec);
        }
      }
    };

    this.onWindowBlur = () => {
      this.releaseAll();
    };

    this.onVisibilityChange = () => {
      if (this.doc.hidden || this.doc.visibilityState !== "visible") {
        this.releaseAll();
      }
    };

    this.leftZoneEl.addEventListener("pointerdown", this.onLeftDown);
    this.leftZoneEl.addEventListener("pointermove", this.onLeftMove);
    this.leftZoneEl.addEventListener("pointerup", this.onLeftEnd);
    this.leftZoneEl.addEventListener("pointercancel", this.onLeftEnd);
    this.leftZoneEl.addEventListener("lostpointercapture", this.onLeftEnd);

    this.rightZoneEl.addEventListener("pointerdown", this.onRightDown);
    this.rightZoneEl.addEventListener("pointermove", this.onRightMove);
    this.rightZoneEl.addEventListener("pointerup", this.onRightEnd);
    this.rightZoneEl.addEventListener("pointercancel", this.onRightEnd);
    this.rightZoneEl.addEventListener("lostpointercapture", this.onRightEnd);

    if (this.win) {
      this.win.addEventListener("pointermove", this.onWinMove);
      this.win.addEventListener("pointerup", this.onWinEnd);
      this.win.addEventListener("pointercancel", this.onWinEnd);
      this.win.addEventListener("blur", this.onWindowBlur);
    }
    this.doc.addEventListener("visibilitychange", this.onVisibilityChange);

    // Watch sprite sheets
    this.unwatchMobileSheet = preloader.watch(
      UI_SPRITE_SHEETS.ornaments.relativePath,
      (ok) => {
        this.ornamentsLoaded = ok;
        if (ok) {
          for (const el of this.mobileIconEls) {
            if (el !== this.interactIconEl || this.interactBtnEl.dataset.chaosRift !== "true") {
              el.classList.add("rg-spr-loaded");
            }
          }
        }
      },
    );

    this.unwatchResourceSheet = preloader.watch(
      UI_SPRITE_SHEETS.resources.relativePath,
      (ok) => {
        if (ok) {
          for (const el of this.resourceIconEls) {
            el.classList.add("rg-spr-loaded");
          }
        }
      },
    );

    this.unwatchChaosRiftSheet = preloader.watch(
      UI_SPRITE_SHEETS.chaosRiftProp.relativePath,
      (ok) => {
        this.chaosRiftLoaded = ok;
        if (ok && this.interactBtnEl.dataset.chaosRift === "true") {
          this.interactIconEl.classList.add("rg-spr-loaded");
        }
      },
    );
  }

  public setEnvironment(
    isTouchLayout: boolean,
    gamePhase: GamePhase,
    isPortraitBlocked: boolean,
  ): void {
    const nextEnabled = isTouchLayout && gamePhase === "playing" && !isPortraitBlocked;
    if (nextEnabled !== this.controlsEnabled) {
      this.controlsEnabled = nextEnabled;
      this.layerEl.dataset.visible = nextEnabled ? "true" : "false";
    }
    if (!nextEnabled) {
      this.releaseAll();
    }
  }

  public updateSnapshot(snapshot: HudStateSnapshot): void {
    if (!snapshot.isTouchLayout) {
      return;
    }

    // 1. Blank count badge & disabled visual state
    const safeBlanks = Math.max(0, Math.floor(snapshot.blanks));
    if (safeBlanks !== this.lastBlanks) {
      this.lastBlanks = safeBlanks;
      this.blankCountEl.textContent = String(safeBlanks);
      const isDisabled = safeBlanks <= 0;
      this.blankBtnEl.dataset.disabled = isDisabled ? "true" : "false";
      this.blankBtnEl.setAttribute("aria-disabled", isDisabled ? "true" : "false");
    }

    // 2. Active item button
    this.updateActiveItemButton(snapshot.activeItem);

    // 3. Reload & cycle weapon accents from active weapon
    this.updateWeaponButtons(snapshot.weapons);

    // 4. Dynamic interactable button
    this.updateInteractButton(snapshot.nearbyInteractable ?? null);
  }

  /**
   * Immediately releases all active touch joysticks and skill buttons,
   * guaranteeing zeroed move/aim callbacks so the character never gets stuck.
   */
  public releaseAll(): void {
    this.releaseLeftStick();
    this.releaseRightStick();
    for (const rec of this.skillButtons) {
      if (rec.pointerId !== null) {
        this.releaseSkillButton(rec);
      }
    }
  }

  public dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.releaseAll();

    this.leftZoneEl.removeEventListener("pointerdown", this.onLeftDown);
    this.leftZoneEl.removeEventListener("pointermove", this.onLeftMove);
    this.leftZoneEl.removeEventListener("pointerup", this.onLeftEnd);
    this.leftZoneEl.removeEventListener("pointercancel", this.onLeftEnd);
    this.leftZoneEl.removeEventListener("lostpointercapture", this.onLeftEnd);

    this.rightZoneEl.removeEventListener("pointerdown", this.onRightDown);
    this.rightZoneEl.removeEventListener("pointermove", this.onRightMove);
    this.rightZoneEl.removeEventListener("pointerup", this.onRightEnd);
    this.rightZoneEl.removeEventListener("pointercancel", this.onRightEnd);
    this.rightZoneEl.removeEventListener("lostpointercapture", this.onRightEnd);

    for (const rec of this.skillButtons) {
      rec.buttonEl.removeEventListener("pointerdown", rec.onPointerDown);
      rec.buttonEl.removeEventListener("pointerup", rec.onPointerEnd);
      rec.buttonEl.removeEventListener("pointercancel", rec.onPointerEnd);
      rec.buttonEl.removeEventListener("lostpointercapture", rec.onPointerEnd);
    }
    this.skillButtons.length = 0;

    if (this.win) {
      this.win.removeEventListener("pointermove", this.onWinMove);
      this.win.removeEventListener("pointerup", this.onWinEnd);
      this.win.removeEventListener("pointercancel", this.onWinEnd);
      this.win.removeEventListener("blur", this.onWindowBlur);
    }
    this.doc.removeEventListener("visibilitychange", this.onVisibilityChange);

    this.unwatchMobileSheet();
    this.unwatchResourceSheet();
    this.unwatchChaosRiftSheet();
    if (this.unwatchActiveItemSprite) {
      this.unwatchActiveItemSprite();
      this.unwatchActiveItemSprite = null;
    }
  }

  // ==================== Skill Button Construction ====================

  private createOrnamentIcon(col: number, fallbackGlyph: string): HTMLSpanElement {
    const icon = this.doc.createElement("span");
    icon.className = "rg-spr rg-skill-icon";
    applySpriteSlice(icon, UI_SPRITE_SHEETS.ornaments, col, 0);
    const fb = this.doc.createElement("span");
    fb.className = "rg-spr-fallback";
    fb.textContent = fallbackGlyph;
    icon.appendChild(fb);
    this.mobileIconEls.push(icon);
    return icon;
  }

  private createSkillButton(
    action: TouchActionKind,
    className: string,
    ariaLabel: string,
  ): HTMLButtonElement {
    const btn = this.doc.createElement("button");
    btn.type = "button";
    btn.className = className;
    btn.dataset.action = action;
    btn.dataset.pressed = "false";
    btn.setAttribute("aria-label", ariaLabel);

    const rec: SkillButtonRecord = {
      action,
      buttonEl: btn,
      pointerId: null,
      onPointerDown: (e: PointerEvent) => {
        this.lastProcessedEvent = e;
        if (!this.controlsEnabled) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();

        if (action === "blank" && this.lastBlanks <= 0) {
          return;
        }
        if (action === "active_item" && this.lastActivePresent === false) {
          return;
        }
        if (action === "interact" && this.lastInteractKey.length === 0) {
          return;
        }
        if (this.isPointerOwned(e.pointerId)) {
          return;
        }

        rec.pointerId = e.pointerId;
        btn.dataset.pressed = "true";
        safeSetPointerCapture(btn, e.pointerId);
        this.callbacks.onTouchAction?.(action);
      },
      onPointerEnd: (e: PointerEvent) => {
        this.lastProcessedEvent = e;
        if (rec.pointerId === null || e.pointerId !== rec.pointerId) {
          return;
        }
        this.releaseSkillButton(rec);
      },
    };

    btn.addEventListener("pointerdown", rec.onPointerDown);
    btn.addEventListener("pointerup", rec.onPointerEnd);
    btn.addEventListener("pointercancel", rec.onPointerEnd);
    btn.addEventListener("lostpointercapture", rec.onPointerEnd);
    this.skillButtons.push(rec);
    return btn;
  }

  private releaseSkillButton(rec: SkillButtonRecord): void {
    const pid = rec.pointerId;
    rec.pointerId = null;
    rec.buttonEl.dataset.pressed = "false";
    if (pid !== null) {
      safeReleasePointerCapture(rec.buttonEl, pid);
    }
  }

  private isPointerOwned(pointerId: number): boolean {
    if (this.leftPointerId === pointerId || this.rightPointerId === pointerId) {
      return true;
    }
    for (const rec of this.skillButtons) {
      if (rec.pointerId === pointerId) {
        return true;
      }
    }
    return false;
  }

  // ==================== Left Move Joystick Handlers ====================

  private handleLeftDown(e: PointerEvent): void {
    this.lastProcessedEvent = e;
    if (!this.controlsEnabled || this.leftPointerId !== null || this.isPointerOwned(e.pointerId)) {
      return;
    }
    e.preventDefault();
    this.leftPointerId = e.pointerId;
    this.leftOriginX = e.clientX;
    this.leftOriginY = e.clientY;

    // Position floating compass base at touch origin (clamped inside left zone bounds)
    const rect = this.leftZoneEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const halfBase = 48;
      const localX = Math.max(
        halfBase,
        Math.min(rect.width - halfBase, e.clientX - rect.left),
      );
      const localY = Math.max(
        halfBase,
        Math.min(rect.height - halfBase, e.clientY - rect.top),
      );
      this.leftBaseEl.style.left = `${Math.round(localX - halfBase)}px`;
      this.leftBaseEl.style.top = `${Math.round(localY - halfBase)}px`;
      this.leftBaseEl.style.bottom = "auto";
    }

    this.leftBaseEl.dataset.active = "true";
    this.leftKnobEl.style.transform = "translate3d(0px, 0px, 0px)";
    safeSetPointerCapture(this.leftZoneEl, e.pointerId);
  }

  private handleLeftMove(e: PointerEvent): void {
    this.lastProcessedEvent = e;
    if (this.leftPointerId === null || e.pointerId !== this.leftPointerId) {
      return;
    }
    if (!this.controlsEnabled) {
      this.releaseLeftStick();
      return;
    }
    e.preventDefault();

    const dx = e.clientX - this.leftOriginX;
    const dy = e.clientY - this.leftOriginY;
    const dist = Math.hypot(dx, dy);

    const visualDist = Math.min(dist, LEFT_MAX_RADIUS_PX);
    const kx = dist > 0 ? (dx / dist) * visualDist : 0;
    const ky = dist > 0 ? (dy / dist) * visualDist : 0;
    this.leftKnobEl.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0px)`;

    if (dist <= LEFT_DEADZONE_PX) {
      this.emitMove(0, 0);
      return;
    }

    const mag = Math.min(
      1,
      (dist - LEFT_DEADZONE_PX) / (LEFT_MAX_RADIUS_PX - LEFT_DEADZONE_PX),
    );
    const vec = clampUnitVector((dx / dist) * mag, (dy / dist) * mag);
    this.emitMove(vec.x, vec.y);
  }

  private handleLeftEnd(e: PointerEvent): void {
    this.lastProcessedEvent = e;
    if (this.leftPointerId === null || e.pointerId !== this.leftPointerId) {
      return;
    }
    this.releaseLeftStick();
  }

  private emitMove(x: number, y: number): void {
    const isZero = x === 0 && y === 0;
    if (isZero && !this.leftActiveSent && this.leftEmittedX === 0 && this.leftEmittedY === 0) {
      return;
    }
    if (x === this.leftEmittedX && y === this.leftEmittedY) {
      return;
    }
    this.leftEmittedX = x;
    this.leftEmittedY = y;
    this.leftActiveSent = !isZero;
    this.callbacks.onTouchMove?.({ x, y });
  }

  private releaseLeftStick(): void {
    const pid = this.leftPointerId;
    const wasHeld = pid !== null;
    this.leftPointerId = null;

    if (pid !== null) {
      safeReleasePointerCapture(this.leftZoneEl, pid);
    }
    if (wasHeld || this.leftBaseEl.dataset.active === "true") {
      this.leftBaseEl.dataset.active = "false";
      this.leftBaseEl.style.left = "";
      this.leftBaseEl.style.top = "";
      this.leftBaseEl.style.bottom = "";
      this.leftKnobEl.style.transform = "translate3d(0px, 0px, 0px)";
    }

    if (wasHeld || this.leftActiveSent || this.leftEmittedX !== 0 || this.leftEmittedY !== 0) {
      this.leftEmittedX = 0;
      this.leftEmittedY = 0;
      this.leftActiveSent = false;
      this.callbacks.onTouchMove?.({ x: 0, y: 0 });
    }
  }

  // ==================== Right Aim & Fire Joystick Handlers ====================

  private handleRightDown(e: PointerEvent): void {
    this.lastProcessedEvent = e;
    if (!this.controlsEnabled || this.rightPointerId !== null || this.isPointerOwned(e.pointerId)) {
      return;
    }
    e.preventDefault();
    this.rightPointerId = e.pointerId;
    this.rightOriginX = e.clientX;
    this.rightOriginY = e.clientY;

    this.rightBaseEl.dataset.active = "true";
    this.rightBaseEl.dataset.autoFiring = "true";
    this.rightKnobEl.style.transform = "translate3d(0px, 0px, 0px)";
    safeSetPointerCapture(this.rightZoneEl, e.pointerId);

    // Center tap / hold inside deadzone fires with auto-aim ({ x: 0, y: 0 }, true)
    this.emitAim(0, 0, true);
  }

  private handleRightMove(e: PointerEvent): void {
    this.lastProcessedEvent = e;
    if (this.rightPointerId === null || e.pointerId !== this.rightPointerId) {
      return;
    }
    if (!this.controlsEnabled) {
      this.releaseRightStick();
      return;
    }
    e.preventDefault();

    const dx = e.clientX - this.rightOriginX;
    const dy = e.clientY - this.rightOriginY;
    const dist = Math.hypot(dx, dy);

    const visualDist = Math.min(dist, RIGHT_MAX_RADIUS_PX);
    const kx = dist > 0 ? (dx / dist) * visualDist : 0;
    const ky = dist > 0 ? (dy / dist) * visualDist : 0;
    this.rightKnobEl.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0px)`;

    if (dist <= RIGHT_DEADZONE_PX) {
      if (this.rightBaseEl.dataset.autoFiring !== "true") {
        this.rightBaseEl.dataset.autoFiring = "true";
      }
      this.emitAim(0, 0, true);
      return;
    }

    if (this.rightBaseEl.dataset.autoFiring !== "false") {
      this.rightBaseEl.dataset.autoFiring = "false";
    }
    const ratio = Math.min(
      1,
      (dist - RIGHT_DEADZONE_PX) / (RIGHT_MAX_RADIUS_PX - RIGHT_DEADZONE_PX),
    );
    const mag = RIGHT_MIN_MANUAL_MAG + (1 - RIGHT_MIN_MANUAL_MAG) * ratio;
    const vec = clampUnitVector((dx / dist) * mag, (dy / dist) * mag);
    this.emitAim(vec.x, vec.y, true);
  }

  private handleRightEnd(e: PointerEvent): void {
    this.lastProcessedEvent = e;
    if (this.rightPointerId === null || e.pointerId !== this.rightPointerId) {
      return;
    }
    this.releaseRightStick();
  }

  private emitAim(x: number, y: number, firing: boolean): void {
    if (
      firing === this.rightFiringSent &&
      x === this.rightEmittedX &&
      y === this.rightEmittedY
    ) {
      return;
    }
    this.rightEmittedX = x;
    this.rightEmittedY = y;
    this.rightFiringSent = firing;
    this.callbacks.onTouchAim?.({ x, y }, firing);
  }

  private releaseRightStick(): void {
    const pid = this.rightPointerId;
    const wasHeld = pid !== null;
    this.rightPointerId = null;

    if (pid !== null) {
      safeReleasePointerCapture(this.rightZoneEl, pid);
    }
    if (wasHeld || this.rightBaseEl.dataset.active === "true") {
      this.rightBaseEl.dataset.active = "false";
      this.rightBaseEl.dataset.autoFiring = "false";
      this.rightKnobEl.style.transform = "translate3d(0px, 0px, 0px)";
    }

    if (wasHeld || this.rightFiringSent || this.rightEmittedX !== 0 || this.rightEmittedY !== 0) {
      this.rightEmittedX = 0;
      this.rightEmittedY = 0;
      this.rightFiringSent = false;
      this.callbacks.onTouchAim?.({ x: 0, y: 0 }, false);
    }
  }

  // ==================== Dynamic Skill Button State Sync ====================

  private updateActiveItemButton(activeItem: ActiveItemSnapshot | null): void {
    const present = activeItem !== null;
    if (present !== this.lastActivePresent) {
      this.lastActivePresent = present;
      this.activeBtnEl.dataset.empty = present ? "false" : "true";
      this.activeBtnEl.setAttribute("aria-disabled", present ? "false" : "true");
    }
    if (!activeItem) {
      return;
    }

    if (activeItem.name !== this.lastActiveName) {
      this.lastActiveName = activeItem.name;
      this.activeIconFallbackEl.textContent =
        activeItem.name.length > 0 ? activeItem.name.slice(0, 1) : "宝";
      this.activeBtnEl.setAttribute("aria-label", `主动法宝：${activeItem.name}`);
    }

    if (activeItem.spriteId !== this.lastActiveSpriteId) {
      this.lastActiveSpriteId = activeItem.spriteId;
      if (this.unwatchActiveItemSprite) {
        this.unwatchActiveItemSprite();
        this.unwatchActiveItemSprite = null;
      }
      this.activeIconEl.classList.remove("rg-spr-loaded");
      const desc = resolveSpriteDescriptor(activeItem.spriteId, "item");
      if (desc) {
        applySpriteSlice(this.activeIconEl, desc, 0, 0);
        this.unwatchActiveItemSprite = this.preloader.watch(desc.relativePath, (ok) => {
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
      const fillPct = activeItem.ready ? 100 : cdPct;
      this.activeBtnEl.dataset.ready = activeItem.ready ? "true" : "false";
      this.activeCdRingEl.style.setProperty("--rg-cd-deg", `${Math.round(fillPct * 3.6)}deg`);
      this.activeBadgeEl.textContent = activeItem.ready ? "就绪" : `${cdPct}%`;
    }
  }

  private updateWeaponButtons(weapons: ReadonlyArray<WeaponSlotSnapshot>): void {
    let activeWeapon: WeaponSlotSnapshot | null = null;
    for (let i = 0; i < weapons.length; i++) {
      const w = weapons[i]!;
      if (w.isActive) {
        activeWeapon = w;
        break;
      }
    }
    if (!activeWeapon && weapons.length > 0) {
      activeWeapon = weapons[0]!;
    }

    const isReloading = activeWeapon ? activeWeapon.isReloading : false;
    const reloadPct =
      activeWeapon && activeWeapon.isReloading
        ? Math.round(clamp01(activeWeapon.reloadProgress01) * 100)
        : 0;

    if (isReloading !== this.lastReloading) {
      this.lastReloading = isReloading;
      this.reloadBtnEl.dataset.reloading = isReloading ? "true" : "false";
    }
    if (reloadPct !== this.lastReloadPct) {
      this.lastReloadPct = reloadPct;
      this.reloadRingEl.style.setProperty("--rg-cd-deg", `${Math.round(reloadPct * 3.6)}deg`);
    }

    const el: WuXingElement = activeWeapon ? activeWeapon.element : "none";
    if (el !== this.lastCycleElement) {
      this.lastCycleElement = el;
      const theme = WUXING_THEMES[el];
      this.cycleBtnEl.style.setProperty("--rg-el-outline", theme.outlineColor);
    }
  }

  private updateInteractButton(hint: InteractableHintSnapshot | null): void {
    const key = hint ? `${hint.kind}|${hint.label}|${hint.costCoins ?? ""}` : "";
    if (key === this.lastInteractKey) {
      return;
    }
    this.lastInteractKey = key;

    if (!hint) {
      this.interactBtnEl.dataset.available = "false";
      this.interactBtnEl.dataset.kind = "";
      this.interactBtnEl.dataset.chaosRift = "false";
      this.interactBtnEl.setAttribute("aria-hidden", "true");
      this.interactBtnEl.setAttribute("aria-disabled", "true");
      return;
    }

    const isChaosRift = hint.kind === "chaos_rift";
    const label = formatInteractLabel(hint);
    this.interactBtnEl.dataset.available = "true";
    this.interactBtnEl.dataset.kind = hint.kind;
    this.interactBtnEl.dataset.chaosRift = isChaosRift ? "true" : "false";
    this.interactBtnEl.setAttribute("aria-hidden", "false");
    this.interactBtnEl.setAttribute("aria-disabled", "false");
    this.interactBtnEl.setAttribute("aria-label", label);
    this.interactLabelEl.textContent = label;
    if (isChaosRift) {
      applySpriteSlice(this.interactIconEl, UI_SPRITE_SHEETS.chaosRiftProp, 0, 0);
      this.interactFallbackEl.textContent = "裂";
      this.interactIconEl.classList.toggle("rg-spr-loaded", this.chaosRiftLoaded);
    } else {
      applySpriteSlice(this.interactIconEl, UI_SPRITE_SHEETS.ornaments, 12, 0);
      this.interactFallbackEl.textContent = "印";
      this.interactIconEl.classList.toggle("rg-spr-loaded", this.ornamentsLoaded);
    }
  }
}

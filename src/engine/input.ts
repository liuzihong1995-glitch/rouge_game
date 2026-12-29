import type { TouchActionKind, TouchVector } from "../ui/contract.js";

export const TOUCH_MOVE_DEADZONE = 0.12;
export const TOUCH_AIM_DEADZONE = 0.05;
export const TOUCH_AIM_PROJECTION_PX = 120;
export const GAMEPAD_MOVE_DEADZONE = 0.18;
export const GAMEPAD_AIM_DEADZONE = 0.2;
export const GAMEPAD_TRIGGER_THRESHOLD = 0.3;
/** Time window (ms) after touch activity during which browser-synthesized mousemove/mousedown events are ignored. */
export const SYNTHETIC_MOUSE_IGNORE_WINDOW_MS = 650;

export interface GamepadButtonLike {
  readonly pressed: boolean;
  readonly value: number;
}

export interface GamepadLike {
  readonly connected: boolean;
  readonly mapping?: string;
  readonly axes: readonly number[];
  readonly buttons: ReadonlyArray<GamepadButtonLike>;
}

export type GamepadProvider = () => readonly (GamepadLike | null)[];

export interface InputSnapshot {
  moveX: number;
  moveY: number;
  aimWorldX: number;
  aimWorldY: number;
  fireHeld: boolean;
  firePressed: boolean;
  /** True when firing via mobile right-stick/touch fire button (enables smooth twin-stick repeat on semi weapons). */
  touchFireHeld?: boolean;
  rollPressed: boolean;
  blankPressed: boolean;
  interactPressed: boolean;
  reloadPressed: boolean;
  activeItemPressed: boolean;
  pausePressed: boolean;
  debugTogglePressed: boolean;
  resetPressed: boolean;
  weaponSlotPressed: number | null;
  weaponWheelDelta: number;
  /** True when a standard Web Gamepad controller is currently connected. */
  gamepadConnected?: boolean;
}

export function createEmptyInput(overrides?: Partial<InputSnapshot>): InputSnapshot {
  return {
    moveX: 0,
    moveY: 0,
    aimWorldX: 0,
    aimWorldY: 0,
    fireHeld: false,
    firePressed: false,
    touchFireHeld: false,
    rollPressed: false,
    blankPressed: false,
    interactPressed: false,
    reloadPressed: false,
    activeItemPressed: false,
    pausePressed: false,
    debugTogglePressed: false,
    resetPressed: false,
    weaponSlotPressed: null,
    weaponWheelDelta: 0,
    gamepadConnected: false,
    ...overrides,
  };
}

export interface ScreenToWorldConverter {
  (canvasX: number, canvasY: number): { x: number; y: number };
}

export interface AimResolutionContext {
  readonly playerX: number;
  readonly playerY: number;
  readonly playerFacingAngleRad: number;
  readonly nearestEnemyPos: { readonly x: number; readonly y: number } | null;
  readonly isTouchLayout?: boolean;
  readonly autoAimEnabled?: boolean;
}

export interface TouchDetectionEnv {
  readonly search?: string;
  readonly maxTouchPoints?: number;
  readonly coarsePointer?: boolean;
}

/**
 * Resolves whether touch layout should be enabled from URL debug params (?touch=1 / ?touch=0)
 * or device touch/coarse-pointer capabilities.
 */
export function resolveTouchLayoutFromEnv(env: TouchDetectionEnv): {
  isTouchLayout: boolean;
  forced: boolean;
} {
  const params = new URLSearchParams(env.search ?? "");
  const touchParam = params.get("touch")?.trim().toLowerCase();
  if (touchParam === "1" || touchParam === "true") {
    return { isTouchLayout: true, forced: true };
  }
  if (touchParam === "0" || touchParam === "false") {
    return { isTouchLayout: false, forced: true };
  }
  const hasTouch = (env.maxTouchPoints ?? 0) > 0 || Boolean(env.coarsePointer);
  return { isTouchLayout: hasTouch, forced: false };
}

/**
 * Applies deadzone filtering and magnitude clamping (<= 1) to a raw virtual joystick vector.
 */
export function sanitizeTouchVector(
  vec: TouchVector | null | undefined,
  deadzone: number,
): { x: number; y: number } {
  const rx = vec && Number.isFinite(vec.x) ? vec.x : 0;
  const ry = vec && Number.isFinite(vec.y) ? vec.y : 0;
  const len = Math.hypot(rx, ry);
  if (len < deadzone || len <= 1e-6) {
    return { x: 0, y: 0 };
  }
  if (len > 1) {
    return { x: rx / len, y: ry / len };
  }
  return { x: rx, y: ry };
}

/**
 * Applies radial deadzone filtering and rescaling to a standard Gamepad analog stick.
 */
export function sanitizeGamepadStick(
  rawX: number | undefined,
  rawY: number | undefined,
  deadzone: number,
): { x: number; y: number } {
  const rx = typeof rawX === "number" && Number.isFinite(rawX) ? rawX : 0;
  const ry = typeof rawY === "number" && Number.isFinite(rawY) ? rawY : 0;
  const len = Math.hypot(rx, ry);
  if (len < deadzone || len <= 1e-6) {
    return { x: 0, y: 0 };
  }
  const scaledMag = Math.min(1, (len - deadzone) / Math.max(1e-4, 1 - deadzone));
  return {
    x: (rx / len) * scaledMag,
    y: (ry / len) * scaledMag,
  };
}

/**
 * Safely reads connected browser Gamepads; returns an empty array in Node/headless/SSR environments.
 */
export function readBrowserGamepadsSafe(): readonly (GamepadLike | null)[] {
  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.getGamepads === "function"
    ) {
      const pads = navigator.getGamepads();
      if (!pads) {
        return [];
      }
      const list: (GamepadLike | null)[] = [];
      for (let i = 0; i < pads.length; i++) {
        list.push((pads[i] as GamepadLike | null) ?? null);
      }
      return list;
    }
  } catch {
    return [];
  }
  return [];
}

function isGamepadButtonDown(
  pad: GamepadLike,
  index: number,
  threshold = 0.5,
): boolean {
  const btn = pad.buttons[index];
  if (!btn) {
    return false;
  }
  return Boolean(btn.pressed) || (Number.isFinite(btn.value) && btn.value > threshold);
}

export interface DualInputControllerOptions {
  screenToWorld?: ScreenToWorldConverter;
  moveDeadzone?: number;
  aimDeadzone?: number;
  gamepadMoveDeadzone?: number;
  gamepadAimDeadzone?: number;
  gamepadProvider?: GamepadProvider | null;
  initialAutoAimEnabled?: boolean;
  initialIsTouchLayout?: boolean;
  syntheticMouseWindowMs?: number;
  nowFn?: () => number;
}

/**
 * Pure, DOM-free dual-end (keyboard/mouse + mobile twin-stick touch + auto-aim) input controller.
 * Edge-triggered presses (including single-shot touch actions) are buffered until consumed once
 * by `consumeTickSnapshot()`, preventing sticky repeat fires.
 */
export class DualInputController {
  private readonly keysHeld = new Set<string>();
  private readonly screenToWorld: ScreenToWorldConverter;
  private readonly moveDeadzone: number;
  private readonly aimDeadzone: number;
  private readonly gamepadMoveDeadzone: number;
  private readonly gamepadAimDeadzone: number;
  private readonly gamepadProvider: GamepadProvider;
  private readonly syntheticMouseWindowMs: number;
  private readonly nowFn: () => number;
  private lastTouchTimestampMs = Number.NEGATIVE_INFINITY;

  private mouseFireHeld = false;
  private touchFireHeld = false;
  private gamepadFireHeld = false;
  private gamepadConnectedState = false;
  private touchMoveVec: { x: number; y: number } = { x: 0, y: 0 };
  private touchAimVec: { x: number; y: number } = { x: 0, y: 0 };
  private gamepadMoveVec: { x: number; y: number } = { x: 0, y: 0 };
  private gamepadAimVec: { x: number; y: number } = { x: 0, y: 0 };
  private lastManualTouchAimDir: { x: number; y: number } | null = null;
  private lastGamepadAimDir: { x: number; y: number } | null = null;
  private prevGamepadButtons = {
    a: false,
    lb: false,
    b: false,
    rb: false,
    x: false,
    y: false,
    start: false,
    rt: false,
  };
  private aimSource: "mouse" | "touch" | "gamepad";
  private autoAimEnabledState: boolean;
  private isTouchLayoutState: boolean;

  private firePressedBuffer = false;
  private rollPressedBuffer = false;
  private blankPressedBuffer = false;
  private interactPressedBuffer = false;
  private reloadPressedBuffer = false;
  private activeItemPressedBuffer = false;
  private pausePressedBuffer = false;
  private debugTogglePressedBuffer = false;
  private resetPressedBuffer = false;
  private weaponSlotBuffer: number | null = null;
  private weaponWheelBuffer = 0;

  private pointerCanvasX = 288;
  private pointerCanvasY = 192;

  constructor(options?: DualInputControllerOptions) {
    this.screenToWorld = options?.screenToWorld ?? ((x, y) => ({ x, y }));
    this.moveDeadzone = options?.moveDeadzone ?? TOUCH_MOVE_DEADZONE;
    this.aimDeadzone = options?.aimDeadzone ?? TOUCH_AIM_DEADZONE;
    this.gamepadMoveDeadzone = options?.gamepadMoveDeadzone ?? GAMEPAD_MOVE_DEADZONE;
    this.gamepadAimDeadzone = options?.gamepadAimDeadzone ?? GAMEPAD_AIM_DEADZONE;
    this.gamepadProvider =
      options?.gamepadProvider === undefined
        ? readBrowserGamepadsSafe
        : (options.gamepadProvider ?? (() => []));
    this.syntheticMouseWindowMs = options?.syntheticMouseWindowMs ?? SYNTHETIC_MOUSE_IGNORE_WINDOW_MS;
    this.nowFn = options?.nowFn ?? (() => Date.now());
    this.isTouchLayoutState = options?.initialIsTouchLayout ?? false;
    this.autoAimEnabledState = options?.initialAutoAimEnabled ?? this.isTouchLayoutState;
    this.aimSource = this.isTouchLayoutState ? "touch" : "mouse";
  }

  public get autoAimEnabled(): boolean {
    return this.autoAimEnabledState;
  }

  public get isTouchLayout(): boolean {
    return this.isTouchLayoutState;
  }

  public get gamepadConnected(): boolean {
    return this.gamepadConnectedState;
  }

  public setTouchLayout(enabled: boolean): void {
    this.isTouchLayoutState = Boolean(enabled);
    if (this.isTouchLayoutState) {
      this.aimSource = "touch";
    }
  }

  public setAutoAimEnabled(enabled: boolean): boolean {
    this.autoAimEnabledState = Boolean(enabled);
    return this.autoAimEnabledState;
  }

  public toggleAutoAim(): boolean {
    this.autoAimEnabledState = !this.autoAimEnabledState;
    return this.autoAimEnabledState;
  }

  public setKeyDown(code: string): void {
    const wasHeld = this.keysHeld.has(code);
    this.keysHeld.add(code);

    if (!wasHeld) {
      if (code === "Space") this.rollPressedBuffer = true;
      if (code === "KeyQ") this.blankPressedBuffer = true;
      if (code === "KeyE") this.interactPressedBuffer = true;
      if (code === "KeyR") this.reloadPressedBuffer = true;
      if (code === "KeyF") this.activeItemPressedBuffer = true;
      if (code === "Escape") this.pausePressedBuffer = true;
      if (code === "F2") this.debugTogglePressedBuffer = true;
      if (code === "F1" || code === "Backspace") this.resetPressedBuffer = true;

      if (code.startsWith("Digit")) {
        const digit = Number.parseInt(code.slice(5), 10);
        if (digit >= 1 && digit <= 9) {
          this.weaponSlotBuffer = digit - 1;
        }
      }
    }
  }

  public setKeyUp(code: string): void {
    this.keysHeld.delete(code);
  }

  public recordTouchEvent(): void {
    this.lastTouchTimestampMs = this.nowFn();
  }

  public isWithinSyntheticMouseWindow(): boolean {
    if (!Number.isFinite(this.lastTouchTimestampMs)) {
      return false;
    }
    const elapsed = this.nowFn() - this.lastTouchTimestampMs;
    return elapsed >= 0 && elapsed < this.syntheticMouseWindowMs;
  }

  public setMouseCanvasPos(canvasX: number, canvasY: number): boolean {
    if (this.isWithinSyntheticMouseWindow()) {
      return false;
    }
    this.pointerCanvasX = canvasX;
    this.pointerCanvasY = canvasY;
    this.aimSource = "mouse";
    return true;
  }

  public setMouseButton(button: number, pressed: boolean): boolean {
    if (pressed && this.isWithinSyntheticMouseWindow()) {
      return false;
    }
    if (button === 0) {
      if (pressed) {
        this.aimSource = "mouse";
        if (!this.mouseFireHeld) {
          this.firePressedBuffer = true;
        }
        this.mouseFireHeld = true;
      } else {
        this.mouseFireHeld = false;
      }
    } else if (button === 2 && pressed) {
      this.rollPressedBuffer = true;
    }
    return true;
  }

  public addWeaponWheelDelta(delta: number): void {
    if (delta > 0) {
      this.weaponWheelBuffer += 1;
    } else if (delta < 0) {
      this.weaponWheelBuffer -= 1;
    }
  }

  /**
   * Updates the continuous left virtual joystick vector (deadzone filtered & magnitude clamped <= 1).
   */
  public setTouchMove(vec: TouchVector): void {
    if (this.isTouchLayoutState) {
      this.recordTouchEvent();
    }
    this.touchMoveVec = sanitizeTouchVector(vec, this.moveDeadzone);
  }

  /**
   * Updates the right virtual aim/fire joystick vector & firing state.
   * - Dragging past `aimDeadzone` immediately prioritizes manual 360° aiming.
   * - Holding/tapping with `firing === true` inside deadzone delegates to Auto-Aim Assist when enabled.
   */
  public setTouchAim(vec: TouchVector, firing: boolean): void {
    if (this.isTouchLayoutState) {
      this.recordTouchEvent();
    }
    const sanitized = sanitizeTouchVector(vec, this.aimDeadzone);
    const len = Math.hypot(sanitized.x, sanitized.y);
    this.touchAimVec = sanitized;

    if (len > 0) {
      this.lastManualTouchAimDir = { x: sanitized.x / len, y: sanitized.y / len };
      this.aimSource = "touch";
    } else if (firing) {
      this.aimSource = "touch";
    }

    if (firing && !this.touchFireHeld) {
      this.firePressedBuffer = true;
    }
    this.touchFireHeld = Boolean(firing);
  }

  /**
   * Buffers a single-shot mobile skill/action button press.
   * Consumed exactly once on the next `consumeTickSnapshot()` call.
   */
  public triggerTouchAction(action: TouchActionKind): void {
    if (this.isTouchLayoutState) {
      this.recordTouchEvent();
    }
    switch (action) {
      case "dodge":
        this.rollPressedBuffer = true;
        break;
      case "blank":
        this.blankPressedBuffer = true;
        break;
      case "interact":
        this.interactPressedBuffer = true;
        break;
      case "active_item":
        this.activeItemPressedBuffer = true;
        break;
      case "reload":
        this.reloadPressedBuffer = true;
        break;
      case "cycle_weapon":
        this.weaponWheelBuffer += 1;
        break;
    }
  }

  /**
   * Polls W3C Standard Gamepad API state (or an injected mock Gamepad array for deterministic tests).
   * Safe No-Op in Node/headless environments without `navigator.getGamepads`.
   *
   * Standard mapping (docs/v1.2-s1-contract.md §4.2):
   * - Left stick axes[0,1] (deadzone 0.18): movement
   * - Right stick axes[2,3] (deadzone 0.20): 360° aiming (keeps last valid direction)
   * - RT / R2 buttons[7] (value > 0.3 or pressed): fire
   * - A buttons[0] / LB buttons[4]: dodge roll (rising edge)
   * - B buttons[1] / RB buttons[5]: blank (rising edge)
   * - X buttons[2]: interact (rising edge)
   * - Y buttons[3]: cycle weapon (rising edge)
   * - Start buttons[9]: pause / close overlay (rising edge)
   */
  public pollGamepads(explicitGamepads?: readonly (GamepadLike | null)[] | null): boolean {
    let pads: readonly (GamepadLike | null)[];
    if (explicitGamepads !== undefined) {
      pads = explicitGamepads ?? [];
    } else {
      try {
        pads = this.gamepadProvider();
      } catch {
        pads = [];
      }
    }

    let activePad: GamepadLike | null = null;
    for (let i = 0; i < pads.length; i++) {
      const candidate = pads[i];
      if (!candidate || !candidate.connected) continue;
      if (!activePad || candidate.mapping === "standard") {
        activePad = candidate;
        if (candidate.mapping === "standard") {
          break;
        }
      }
    }

    if (!activePad) {
      this.gamepadConnectedState = false;
      this.gamepadMoveVec = { x: 0, y: 0 };
      this.gamepadAimVec = { x: 0, y: 0 };
      this.gamepadFireHeld = false;
      this.prevGamepadButtons = {
        a: false,
        lb: false,
        b: false,
        rb: false,
        x: false,
        y: false,
        start: false,
        rt: false,
      };
      return false;
    }

    this.gamepadConnectedState = true;

    const move = sanitizeGamepadStick(
      activePad.axes[0],
      activePad.axes[1],
      this.gamepadMoveDeadzone,
    );
    const aim = sanitizeGamepadStick(
      activePad.axes[2],
      activePad.axes[3],
      this.gamepadAimDeadzone,
    );
    this.gamepadMoveVec = move;
    this.gamepadAimVec = aim;

    const aimLen = Math.hypot(aim.x, aim.y);
    if (aimLen > 0) {
      this.lastGamepadAimDir = { x: aim.x / aimLen, y: aim.y / aimLen };
      this.aimSource = "gamepad";
    }

    const rtDown = isGamepadButtonDown(activePad, 7, GAMEPAD_TRIGGER_THRESHOLD);
    const aDown = isGamepadButtonDown(activePad, 0);
    const lbDown = isGamepadButtonDown(activePad, 4);
    const bDown = isGamepadButtonDown(activePad, 1);
    const rbDown = isGamepadButtonDown(activePad, 5);
    const xDown = isGamepadButtonDown(activePad, 2);
    const yDown = isGamepadButtonDown(activePad, 3);
    const startDown = isGamepadButtonDown(activePad, 9);

    if (rtDown && !this.prevGamepadButtons.rt) {
      this.firePressedBuffer = true;
      this.aimSource = "gamepad";
    }
    this.gamepadFireHeld = rtDown;

    if ((aDown && !this.prevGamepadButtons.a) || (lbDown && !this.prevGamepadButtons.lb)) {
      this.rollPressedBuffer = true;
    }
    if ((bDown && !this.prevGamepadButtons.b) || (rbDown && !this.prevGamepadButtons.rb)) {
      this.blankPressedBuffer = true;
    }
    if (xDown && !this.prevGamepadButtons.x) {
      this.interactPressedBuffer = true;
    }
    if (yDown && !this.prevGamepadButtons.y) {
      this.weaponWheelBuffer += 1;
    }
    if (startDown && !this.prevGamepadButtons.start) {
      this.pausePressedBuffer = true;
    }

    this.prevGamepadButtons = {
      a: aDown,
      lb: lbDown,
      b: bDown,
      rb: rbDown,
      x: xDown,
      y: yDown,
      start: startDown,
      rt: rtDown,
    };

    return true;
  }

  public clearAllHeld(): void {
    this.keysHeld.clear();
    this.mouseFireHeld = false;
    this.touchFireHeld = false;
    this.gamepadFireHeld = false;
    this.touchMoveVec = { x: 0, y: 0 };
    this.touchAimVec = { x: 0, y: 0 };
    this.gamepadMoveVec = { x: 0, y: 0 };
    this.gamepadAimVec = { x: 0, y: 0 };
  }

  public consumeTickSnapshot(aimContext?: AimResolutionContext): InputSnapshot {
    // 1. Fuse PC keyboard WASD/arrows, mobile left joystick, and Gamepad left stick cleanly without conflict
    let kbX = 0;
    let kbY = 0;
    if (this.keysHeld.has("KeyA") || this.keysHeld.has("ArrowLeft")) kbX -= 1;
    if (this.keysHeld.has("KeyD") || this.keysHeld.has("ArrowRight")) kbX += 1;
    if (this.keysHeld.has("KeyW") || this.keysHeld.has("ArrowUp")) kbY -= 1;
    if (this.keysHeld.has("KeyS") || this.keysHeld.has("ArrowDown")) kbY += 1;

    let moveX = kbX + this.touchMoveVec.x + this.gamepadMoveVec.x;
    let moveY = kbY + this.touchMoveVec.y + this.gamepadMoveVec.y;
    const combinedLen = Math.hypot(moveX, moveY);
    const hasAnalogMove =
      this.touchMoveVec.x !== 0 ||
      this.touchMoveVec.y !== 0 ||
      this.gamepadMoveVec.x !== 0 ||
      this.gamepadMoveVec.y !== 0;
    // Preserve classic WASD diagonal values when only keyboard is active, or clamp fused analog vector <= 1
    if (hasAnalogMove && combinedLen > 1) {
      moveX /= combinedLen;
      moveY /= combinedLen;
    }

    // 2. Resolve world aim position (manual touch/gamepad 360° > auto-aim assist > mouse world pos)
    const worldAim = this.resolveAimWorld(moveX, moveY, aimContext);

    const snapshot: InputSnapshot = {
      moveX,
      moveY,
      aimWorldX: worldAim.x,
      aimWorldY: worldAim.y,
      fireHeld: this.mouseFireHeld || this.touchFireHeld || this.gamepadFireHeld,
      firePressed: this.firePressedBuffer,
      touchFireHeld: this.touchFireHeld || this.gamepadFireHeld,
      rollPressed: this.rollPressedBuffer,
      blankPressed: this.blankPressedBuffer,
      interactPressed: this.interactPressedBuffer,
      reloadPressed: this.reloadPressedBuffer,
      activeItemPressed: this.activeItemPressedBuffer,
      pausePressed: this.pausePressedBuffer,
      debugTogglePressed: this.debugTogglePressedBuffer,
      resetPressed: this.resetPressedBuffer,
      weaponSlotPressed: this.weaponSlotBuffer,
      weaponWheelDelta: this.weaponWheelBuffer,
      gamepadConnected: this.gamepadConnectedState,
    };

    // Consume all one-shot buffers immediately
    this.firePressedBuffer = false;
    this.rollPressedBuffer = false;
    this.blankPressedBuffer = false;
    this.interactPressedBuffer = false;
    this.reloadPressedBuffer = false;
    this.activeItemPressedBuffer = false;
    this.pausePressedBuffer = false;
    this.debugTogglePressedBuffer = false;
    this.resetPressedBuffer = false;
    this.weaponSlotBuffer = null;
    this.weaponWheelBuffer = 0;

    return snapshot;
  }

  private resolveAimWorld(
    moveX: number,
    moveY: number,
    ctx?: AimResolutionContext,
  ): { x: number; y: number } {
    const manualTouchLen = Math.hypot(this.touchAimVec.x, this.touchAimVec.y);
    const manualGamepadLen = Math.hypot(this.gamepadAimVec.x, this.gamepadAimVec.y);
    const effectiveTouchLayout = ctx?.isTouchLayout ?? this.isTouchLayoutState;
    const effectiveAutoAim = ctx?.autoAimEnabled ?? this.autoAimEnabledState;

    // Priority 1a: Manual right-stick touch drag beyond deadzone ALWAYS overrides auto-aim
    if (manualTouchLen > 0) {
      const dirX = this.touchAimVec.x / manualTouchLen;
      const dirY = this.touchAimVec.y / manualTouchLen;
      if (ctx) {
        return {
          x: ctx.playerX + dirX * TOUCH_AIM_PROJECTION_PX,
          y: ctx.playerY + dirY * TOUCH_AIM_PROJECTION_PX,
        };
      }
      return {
        x: dirX * TOUCH_AIM_PROJECTION_PX,
        y: dirY * TOUCH_AIM_PROJECTION_PX,
      };
    }

    // Priority 1b: Active Gamepad right stick beyond deadzone (360° aiming)
    if (manualGamepadLen > 0) {
      const dirX = this.gamepadAimVec.x / manualGamepadLen;
      const dirY = this.gamepadAimVec.y / manualGamepadLen;
      if (ctx) {
        return {
          x: ctx.playerX + dirX * TOUCH_AIM_PROJECTION_PX,
          y: ctx.playerY + dirY * TOUCH_AIM_PROJECTION_PX,
        };
      }
      return {
        x: dirX * TOUCH_AIM_PROJECTION_PX,
        y: dirY * TOUCH_AIM_PROJECTION_PX,
      };
    }

    // Priority 1c: Retained Gamepad aim direction when gamepad is the active aim source
    if (this.aimSource === "gamepad" && this.gamepadConnectedState) {
      if (this.lastGamepadAimDir) {
        if (ctx) {
          return {
            x: ctx.playerX + this.lastGamepadAimDir.x * TOUCH_AIM_PROJECTION_PX,
            y: ctx.playerY + this.lastGamepadAimDir.y * TOUCH_AIM_PROJECTION_PX,
          };
        }
        return {
          x: this.lastGamepadAimDir.x * TOUCH_AIM_PROJECTION_PX,
          y: this.lastGamepadAimDir.y * TOUCH_AIM_PROJECTION_PX,
        };
      }
      if (ctx) {
        const moveLen = Math.hypot(moveX, moveY);
        if (moveLen > 1e-4) {
          return {
            x: ctx.playerX + (moveX / moveLen) * TOUCH_AIM_PROJECTION_PX,
            y: ctx.playerY + (moveY / moveLen) * TOUCH_AIM_PROJECTION_PX,
          };
        }
        return {
          x: ctx.playerX + Math.cos(ctx.playerFacingAngleRad) * TOUCH_AIM_PROJECTION_PX,
          y: ctx.playerY + Math.sin(ctx.playerFacingAngleRad) * TOUCH_AIM_PROJECTION_PX,
        };
      }
    }

    // Priority 2: Touch firing inside deadzone OR touch-layout passive auto-aim (when mouse not actively aiming)
    const shouldUseTouchAimPipeline =
      this.touchFireHeld || (effectiveTouchLayout && this.aimSource !== "mouse");

    if (shouldUseTouchAimPipeline && ctx) {
      if (effectiveAutoAim && ctx.nearestEnemyPos) {
        return {
          x: ctx.nearestEnemyPos.x,
          y: ctx.nearestEnemyPos.y,
        };
      }

      // Fallback when auto-aim disabled or no enemy alive: last manual stick direction -> move dir -> current facing
      if (this.lastManualTouchAimDir) {
        return {
          x: ctx.playerX + this.lastManualTouchAimDir.x * TOUCH_AIM_PROJECTION_PX,
          y: ctx.playerY + this.lastManualTouchAimDir.y * TOUCH_AIM_PROJECTION_PX,
        };
      }
      const moveLen = Math.hypot(moveX, moveY);
      if (moveLen > 1e-4) {
        return {
          x: ctx.playerX + (moveX / moveLen) * TOUCH_AIM_PROJECTION_PX,
          y: ctx.playerY + (moveY / moveLen) * TOUCH_AIM_PROJECTION_PX,
        };
      }
      return {
        x: ctx.playerX + Math.cos(ctx.playerFacingAngleRad) * TOUCH_AIM_PROJECTION_PX,
        y: ctx.playerY + Math.sin(ctx.playerFacingAngleRad) * TOUCH_AIM_PROJECTION_PX,
      };
    }

    // Priority 3: Desktop mouse aiming (default PC behavior)
    return this.screenToWorld(this.pointerCanvasX, this.pointerCanvasY);
  }
}

export interface BrowserInputManagerOptions {
  getLogicalSize?: () => { width: number; height: number };
  initialAutoAimEnabled?: boolean;
  initialIsTouchLayout?: boolean;
}

/**
 * Browser keyboard + mouse + mobile virtual touch input manager producing deterministic per-tick snapshots.
 */
export class BrowserInputManager {
  private readonly controller: DualInputController;
  private readonly canvas: HTMLCanvasElement;
  private readonly getLogicalSize?: () => { width: number; height: number };

  constructor(
    canvas: HTMLCanvasElement,
    screenToWorld: ScreenToWorldConverter,
    options?: BrowserInputManagerOptions,
  ) {
    this.canvas = canvas;
    this.getLogicalSize = options?.getLogicalSize;
    this.controller = new DualInputController({
      screenToWorld,
      initialAutoAimEnabled: options?.initialAutoAimEnabled,
      initialIsTouchLayout: options?.initialIsTouchLayout,
    });
    this.attach();
  }

  public get autoAimEnabled(): boolean {
    return this.controller.autoAimEnabled;
  }

  public get gamepadConnected(): boolean {
    return this.controller.gamepadConnected;
  }

  public setTouchLayout(enabled: boolean): void {
    this.controller.setTouchLayout(enabled);
  }

  public setAutoAimEnabled(enabled: boolean): boolean {
    return this.controller.setAutoAimEnabled(enabled);
  }

  public toggleAutoAim(): boolean {
    return this.controller.toggleAutoAim();
  }

  public setTouchMove(vec: TouchVector): void {
    this.controller.setTouchMove(vec);
  }

  public setTouchAim(vec: TouchVector, firing: boolean): void {
    this.controller.setTouchAim(vec, firing);
  }

  public triggerTouchAction(action: TouchActionKind): void {
    this.controller.triggerTouchAction(action);
  }

  public clearAllHeld(): void {
    this.controller.clearAllHeld();
  }

  public consumeTickSnapshot(aimContext?: AimResolutionContext): InputSnapshot {
    this.controller.pollGamepads();
    return this.controller.consumeTickSnapshot(aimContext);
  }

  public dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    window.removeEventListener("touchstart", this.onTouchActivity);
    window.removeEventListener("touchmove", this.onTouchActivity);
    window.removeEventListener("touchend", this.onTouchActivity);
    window.removeEventListener("pointerdown", this.onTouchPointer);
    this.canvas.removeEventListener("mousemove", this.onMouseMove);
    this.canvas.removeEventListener("mousedown", this.onMouseDown);
    window.removeEventListener("mouseup", this.onMouseUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
  }

  private attach(): void {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    window.addEventListener("touchstart", this.onTouchActivity, { passive: true });
    window.addEventListener("touchmove", this.onTouchActivity, { passive: true });
    window.addEventListener("touchend", this.onTouchActivity, { passive: true });
    window.addEventListener("pointerdown", this.onTouchPointer, { passive: true });
    this.canvas.addEventListener("mousemove", this.onMouseMove);
    this.canvas.addEventListener("mousedown", this.onMouseDown);
    window.addEventListener("mouseup", this.onMouseUp);
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false });
    this.canvas.addEventListener("contextmenu", this.onContextMenu);
  }

  private readonly onTouchActivity = (): void => {
    this.controller.recordTouchEvent();
  };

  private readonly onTouchPointer = (e: PointerEvent): void => {
    if (e.pointerType === "touch") {
      this.controller.recordTouchEvent();
    }
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === "Space" ||
      code === "ArrowUp" ||
      code === "ArrowDown" ||
      code === "ArrowLeft" ||
      code === "ArrowRight" ||
      code === "F1" ||
      code === "F2"
    ) {
      e.preventDefault();
    }
    this.controller.setKeyDown(code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.controller.setKeyUp(e.code);
  };

  private readonly onBlur = (): void => {
    this.controller.clearAllHeld();
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (this.controller.isWithinSyntheticMouseWindow()) {
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const logical = this.getLogicalSize
      ? this.getLogicalSize()
      : { width: this.canvas.width, height: this.canvas.height };
    const scaleX = logical.width / rect.width;
    const scaleY = logical.height / rect.height;
    this.controller.setMouseCanvasPos(
      (e.clientX - rect.left) * scaleX,
      (e.clientY - rect.top) * scaleY,
    );
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    if (this.controller.isWithinSyntheticMouseWindow()) {
      return;
    }
    this.onMouseMove(e);
    this.controller.setMouseButton(e.button, true);
  };

  private readonly onMouseUp = (e: MouseEvent): void => {
    this.controller.setMouseButton(e.button, false);
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.controller.addWeaponWheelDelta(e.deltaY);
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };
}

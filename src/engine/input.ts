export interface InputSnapshot {
  moveX: number;
  moveY: number;
  aimWorldX: number;
  aimWorldY: number;
  fireHeld: boolean;
  firePressed: boolean;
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
}

export function createEmptyInput(overrides?: Partial<InputSnapshot>): InputSnapshot {
  return {
    moveX: 0,
    moveY: 0,
    aimWorldX: 0,
    aimWorldY: 0,
    fireHeld: false,
    firePressed: false,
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
    ...overrides,
  };
}

export interface ScreenToWorldConverter {
  (canvasX: number, canvasY: number): { x: number; y: number };
}

/**
 * Browser keyboard + mouse input manager producing deterministic per-tick snapshots.
 * Edge-triggered presses are buffered until consumed by a fixed physics step so no
 * inputs are lost between animation frames.
 */
export class BrowserInputManager {
  private readonly keysHeld = new Set<string>();
  private fireHeld = false;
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

  private readonly canvas: HTMLCanvasElement;
  private readonly screenToWorld: ScreenToWorldConverter;

  constructor(canvas: HTMLCanvasElement, screenToWorld: ScreenToWorldConverter) {
    this.canvas = canvas;
    this.screenToWorld = screenToWorld;
    this.attach();
  }

  public consumeTickSnapshot(): InputSnapshot {
    let moveX = 0;
    let moveY = 0;
    if (this.keysHeld.has("KeyA") || this.keysHeld.has("ArrowLeft")) moveX -= 1;
    if (this.keysHeld.has("KeyD") || this.keysHeld.has("ArrowRight")) moveX += 1;
    if (this.keysHeld.has("KeyW") || this.keysHeld.has("ArrowUp")) moveY -= 1;
    if (this.keysHeld.has("KeyS") || this.keysHeld.has("ArrowDown")) moveY += 1;

    const worldAim = this.screenToWorld(this.pointerCanvasX, this.pointerCanvasY);

    const snapshot: InputSnapshot = {
      moveX,
      moveY,
      aimWorldX: worldAim.x,
      aimWorldY: worldAim.y,
      fireHeld: this.fireHeld,
      firePressed: this.firePressedBuffer,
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
    };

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

  public dispose(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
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
    this.canvas.addEventListener("mousemove", this.onMouseMove);
    this.canvas.addEventListener("mousedown", this.onMouseDown);
    window.addEventListener("mouseup", this.onMouseUp);
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false });
    this.canvas.addEventListener("contextmenu", this.onContextMenu);
  }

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
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private readonly onBlur = (): void => {
    this.keysHeld.clear();
    this.fireHeld = false;
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }
    const scaleX = this.canvas.width / rect.width;
    const scaleY = this.canvas.height / rect.height;
    this.pointerCanvasX = (e.clientX - rect.left) * scaleX;
    this.pointerCanvasY = (e.clientY - rect.top) * scaleY;
  };

  private readonly onMouseDown = (e: MouseEvent): void => {
    this.onMouseMove(e);
    if (e.button === 0) {
      if (!this.fireHeld) {
        this.firePressedBuffer = true;
      }
      this.fireHeld = true;
    } else if (e.button === 2) {
      this.rollPressedBuffer = true;
    }
  };

  private readonly onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.fireHeld = false;
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (e.deltaY > 0) {
      this.weaponWheelBuffer += 1;
    } else if (e.deltaY < 0) {
      this.weaponWheelBuffer -= 1;
    }
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };
}

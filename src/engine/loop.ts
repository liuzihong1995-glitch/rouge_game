import { FIXED_DT, FIXED_DT_MS, MAX_FRAME_DELTA_MS } from "./constants.js";

/**
 * Pure deterministic fixed-timestep accumulator (60Hz).
 * Runs with zero DOM dependencies in both browser and Node/Vitest environments.
 */
export class FixedTimestepStepper {
  private accumulatorMs = 0;
  private tickCount = 0;
  private readonly fixedDtMs: number;
  private readonly fixedDtSec: number;
  private readonly maxDeltaMs: number;

  constructor(options?: { fixedDtMs?: number; maxDeltaMs?: number }) {
    this.fixedDtMs = options?.fixedDtMs ?? FIXED_DT_MS;
    this.fixedDtSec = this.fixedDtMs / 1000;
    this.maxDeltaMs = options?.maxDeltaMs ?? MAX_FRAME_DELTA_MS;
  }

  public get tick(): number {
    return this.tickCount;
  }

  public get alpha(): number {
    return Math.min(1, Math.max(0, this.accumulatorMs / this.fixedDtMs));
  }

  public get stepDtSec(): number {
    return this.fixedDtSec;
  }

  public reset(): void {
    this.accumulatorMs = 0;
    this.tickCount = 0;
  }

  /**
   * Advances simulation using fixed steps of `fixedDtSec` (default 1/60s).
   * Clamps `rawDeltaMs` to `[0, maxDeltaMs]` to prevent spiral-of-death lag spikes.
   */
  public advance(
    rawDeltaMs: number,
    onStep: (dtSec: number, tick: number) => void,
  ): number {
    if (!Number.isFinite(rawDeltaMs) || rawDeltaMs <= 0) {
      return 0;
    }

    const clampedDelta = Math.min(rawDeltaMs, this.maxDeltaMs);
    this.accumulatorMs += clampedDelta;

    let stepsExecuted = 0;
    // Use tiny epsilon to avoid floating point jitter (e.g. 16.666666 vs 16.666667)
    const threshold = this.fixedDtMs - 1e-6;
    while (this.accumulatorMs >= threshold) {
      this.accumulatorMs = Math.max(0, this.accumulatorMs - this.fixedDtMs);
      this.tickCount += 1;
      onStep(this.fixedDtSec, this.tickCount);
      stepsExecuted += 1;
    }

    return stepsExecuted;
  }
}

export interface GameLoopCallbacks {
  onFixedUpdate: (dtSec: number, tick: number) => void;
  onRender: (alpha: number) => void;
}

/**
 * Browser requestAnimationFrame driver wrapping FixedTimestepStepper.
 */
export class GameLoop {
  private readonly stepper: FixedTimestepStepper;
  private readonly callbacks: GameLoopCallbacks;
  private rafId: number | null = null;
  private lastTimestampMs: number | null = null;
  private running = false;

  constructor(callbacks: GameLoopCallbacks) {
    this.stepper = new FixedTimestepStepper({
      fixedDtMs: FIXED_DT * 1000,
      maxDeltaMs: MAX_FRAME_DELTA_MS,
    });
    this.callbacks = callbacks;
  }

  public start(): void {
    if (this.running) {
      return;
    }
    this.running = true;
    this.lastTimestampMs = null;
    this.rafId = window.requestAnimationFrame(this.frame);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.lastTimestampMs = null;
  }

  private readonly frame = (timestampMs: number): void => {
    if (!this.running) {
      return;
    }

    if (this.lastTimestampMs === null) {
      this.lastTimestampMs = timestampMs;
    }
    const deltaMs = timestampMs - this.lastTimestampMs;
    this.lastTimestampMs = timestampMs;

    this.stepper.advance(deltaMs, this.callbacks.onFixedUpdate);
    this.callbacks.onRender(this.stepper.alpha);

    this.rafId = window.requestAnimationFrame(this.frame);
  };
}

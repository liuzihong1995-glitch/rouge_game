import type { CharacterConfig, Vec2 } from "../engine/types/schemas.js";

export type DodgeRollState = "IDLE" | "ROLL_INVULNERABLE" | "ROLL_RECOVERY";

export interface DodgeRollStepResult {
  state: DodgeRollState;
  justLanded: boolean;
  justFinished: boolean;
}

/**
 * Two-phase deterministic Dodge Roll state machine (docs/architecture.md §3.2):
 *  - ROLL_INVULNERABLE: immune to bullets/contact, airborne over pits/spikes/flat tables, no shooting.
 *  - ROLL_RECOVERY: vulnerable & grounded (pit landing triggers fall), slowed, no shooting/chaining.
 *  - IDLE: normal control, subject to cooldown before next roll.
 */
export class DodgeRollMachine {
  private readonly config: CharacterConfig["dodgeRoll"];
  private bonusInvulnerableMs = 0;
  private cooldownReductionRatio = 0;
  private recoveryReductionRatio = 0;
  private currentState: DodgeRollState = "IDLE";
  private phaseRemainingMs = 0;
  private cooldownRemainingMs = 0;
  private lockedDir: Vec2 = { x: 1, y: 0 };

  constructor(config: CharacterConfig["dodgeRoll"]) {
    this.config = { ...config };
  }

  public get state(): DodgeRollState {
    return this.currentState;
  }

  public get isRolling(): boolean {
    return this.currentState !== "IDLE";
  }

  public get isInvulnerable(): boolean {
    return this.currentState === "ROLL_INVULNERABLE";
  }

  public get isAirborne(): boolean {
    return this.currentState === "ROLL_INVULNERABLE";
  }

  public get canShoot(): boolean {
    return this.currentState === "IDLE";
  }

  public get canRoll(): boolean {
    return this.currentState === "IDLE" && this.cooldownRemainingMs <= 0;
  }

  public get cooldownMs(): number {
    return this.cooldownRemainingMs;
  }

  public get direction(): Readonly<Vec2> {
    return this.lockedDir;
  }

  public getSpeedMultiplier(): number {
    if (this.currentState === "ROLL_INVULNERABLE") {
      return this.config.speedMultiplier;
    }
    if (this.currentState === "ROLL_RECOVERY") {
      return this.config.recoverySpeedMultiplier;
    }
    return 1;
  }

  public setBonusInvulnerableMs(bonusMs: number): void {
    this.bonusInvulnerableMs = Math.max(0, bonusMs);
  }

  public setCooldownReductionRatio(ratio: number): void {
    this.cooldownReductionRatio = Math.min(0.8, Math.max(0, ratio));
  }

  public setRecoveryReductionRatio(ratio: number): void {
    this.recoveryReductionRatio = Math.min(0.6, Math.max(0, ratio));
  }

  public get effectiveInvulnerableMs(): number {
    return this.config.invulnerableMs + this.bonusInvulnerableMs;
  }

  public get effectiveRecoveryMs(): number {
    return Math.max(0, Math.round(this.config.recoveryMs * (1 - this.recoveryReductionRatio)));
  }

  public get effectiveCooldownMs(): number {
    return Math.max(0, Math.round(this.config.cooldownMs * (1 - this.cooldownReductionRatio)));
  }

  /**
   * Attempts to start a dodge roll. Locks normalized direction for the entire roll.
   * Rejects if already rolling, on cooldown, or direction vector is zero.
   */
  public tryStart(dirX: number, dirY: number): boolean {
    if (!this.canRoll) {
      return false;
    }
    const len = Math.hypot(dirX, dirY);
    if (len < 1e-6) {
      return false;
    }

    this.lockedDir = { x: dirX / len, y: dirY / len };
    this.currentState = "ROLL_INVULNERABLE";
    this.phaseRemainingMs = this.effectiveInvulnerableMs;
    return true;
  }

  /**
   * Advances state machine by `dtMs`.
   */
  public step(dtMs: number): DodgeRollStepResult {
    let justLanded = false;
    let justFinished = false;

    if (this.currentState === "IDLE") {
      if (this.cooldownRemainingMs > 0) {
        this.cooldownRemainingMs = Math.max(0, this.cooldownRemainingMs - dtMs);
      }
      return { state: this.currentState, justLanded, justFinished };
    }

    this.phaseRemainingMs -= dtMs;

    if (this.currentState === "ROLL_INVULNERABLE" && this.phaseRemainingMs <= 0) {
      const overflowMs = -this.phaseRemainingMs;
      justLanded = true;
      const effRecoveryMs = this.effectiveRecoveryMs;
      if (effRecoveryMs > 0) {
        this.currentState = "ROLL_RECOVERY";
        this.phaseRemainingMs = effRecoveryMs - overflowMs;
      } else {
        this.currentState = "IDLE";
        this.phaseRemainingMs = 0;
        this.cooldownRemainingMs = Math.max(0, this.effectiveCooldownMs - overflowMs);
        justFinished = true;
      }
    }

    if (this.currentState === "ROLL_RECOVERY" && this.phaseRemainingMs <= 0) {
      const overflowMs = -this.phaseRemainingMs;
      this.currentState = "IDLE";
      this.phaseRemainingMs = 0;
      this.cooldownRemainingMs = Math.max(0, this.effectiveCooldownMs - overflowMs);
      justFinished = true;
    }

    return { state: this.currentState, justLanded, justFinished };
  }

  public reset(): void {
    this.currentState = "IDLE";
    this.phaseRemainingMs = 0;
    this.cooldownRemainingMs = 0;
  }
}

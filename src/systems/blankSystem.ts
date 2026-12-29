import type { ProjectilePool } from "./projectilePool.js";

export interface BlankAffectableEnemy {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly alive: boolean;
  readonly knockbackResistance: number;
  applyKnockback(vx: number, vy: number): void;
  interruptAttack(stunMs: number): void;
}

export interface SecretWallHost {
  openSecretWalls(): number;
}

export interface BlankTriggerOptions {
  originX: number;
  originY: number;
  projectilePool: ProjectilePool;
  enemies: readonly BlankAffectableEnemy[];
  secretWallHost?: SecretWallHost;
  consumeBlank?: boolean;
  canOpenSecret?: boolean;
  effectRadiusPx?: number;
  knockbackSpeedPxPerSec?: number;
  stunMs?: number;
}

export interface BlankTriggerResult {
  triggered: boolean;
  clearedEnemyProjectiles: number;
  affectedEnemyIds: string[];
  openedSecretWalls: number;
  remainingBlanks: number;
}

/**
 * Blank (清弹技) subsystem implementing docs/architecture.md §3.3:
 * - Consumes 1 blank (unless triggered passively via armor break with consumeBlank: false)
 * - Refills up to `minBlanksPerFloor` on entering a new floor without reducing surplus
 * - Clears all enemy-faction projectiles while preserving player projectiles
 * - Applies radial knockback & interrupts active enemy telegraphs/attacks
 * - Optionally opens cracked secret walls when `canOpenSecret` is true
 */
export class BlankSystem {
  private count: number;
  private readonly minPerFloor: number;

  constructor(startingBlanks: number, minBlanksPerFloor = 2) {
    this.count = Math.max(0, Math.floor(startingBlanks));
    this.minPerFloor = Math.max(0, Math.floor(minBlanksPerFloor));
  }

  public get blanks(): number {
    return this.count;
  }

  public get minBlanksPerFloor(): number {
    return this.minPerFloor;
  }

  public addBlanks(amount: number): void {
    if (amount > 0) {
      this.count += Math.floor(amount);
    }
  }

  public adjustBlanks(delta: number): void {
    if (delta === 0) return;
    this.count = Math.max(0, this.count + Math.trunc(delta));
  }

  /**
   * Floor transition refill rule: replenish to `targetMin` (default `minBlanksPerFloor`) if below,
   * keep surplus if already >= `targetMin`.
   */
  public refillForNewFloor(overrideMinBlanks?: number): number {
    const target =
      overrideMinBlanks !== undefined
        ? Math.max(0, Math.floor(overrideMinBlanks))
        : this.minPerFloor;
    if (this.count < target) {
      this.count = target;
    }
    return this.count;
  }

  public trigger(options: BlankTriggerOptions): BlankTriggerResult {
    const consumeBlank = options.consumeBlank ?? true;
    const canOpenSecret = options.canOpenSecret ?? true;
    const effectRadiusPx = options.effectRadiusPx ?? 360;
    const knockbackSpeed = options.knockbackSpeedPxPerSec ?? 220;
    const stunMs = options.stunMs ?? 450;

    if (consumeBlank && this.count <= 0) {
      return {
        triggered: false,
        clearedEnemyProjectiles: 0,
        affectedEnemyIds: [],
        openedSecretWalls: 0,
        remainingBlanks: this.count,
      };
    }

    if (consumeBlank) {
      this.count -= 1;
    }

    // Clear ONLY enemy-faction projectiles; player projectiles stay intact
    const clearedEnemyProjectiles = options.projectilePool.clearByFaction("enemy");

    // Knockback and interrupt enemies inside effective radius
    const affectedEnemyIds: string[] = [];
    for (const enemy of options.enemies) {
      if (!enemy.alive) {
        continue;
      }
      const dx = enemy.x - options.originX;
      const dy = enemy.y - options.originY;
      const dist = Math.hypot(dx, dy);
      if (dist > effectRadiusPx) {
        continue;
      }

      const resist = Math.min(1, Math.max(0, enemy.knockbackResistance));
      const force = knockbackSpeed * (1 - resist);
      if (force > 0) {
        const nx = dist > 1e-4 ? dx / dist : 1;
        const ny = dist > 1e-4 ? dy / dist : 0;
        enemy.applyKnockback(nx * force, ny * force);
      }
      enemy.interruptAttack(stunMs);
      affectedEnemyIds.push(enemy.id);
    }

    const openedSecretWalls =
      canOpenSecret && options.secretWallHost
        ? options.secretWallHost.openSecretWalls()
        : 0;

    return {
      triggered: true,
      clearedEnemyProjectiles,
      affectedEnemyIds,
      openedSecretWalls,
      remainingBlanks: this.count,
    };
  }
}

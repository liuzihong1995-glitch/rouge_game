import type {
  ElementType,
  EnemyAttackPattern,
  EnemyConfig,
  ProjectileConfig,
  Vec2,
  WuXingElement,
} from "../engine/types/schemas.js";
import type { BlankAffectableEnemy } from "./blankSystem.js";
import {
  createTargetElementState,
  type ElementReactionEngine,
  type TargetElementState,
} from "./elementReactionSystem.js";
import type { ProjectilePool } from "./projectilePool.js";

export type EnemyAiState = "MOVE" | "TELEGRAPH" | "BURST" | "RECOVERY" | "STUNNED";

export interface TelegraphLaserLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  progress: number;
}

export class EnemyEntity implements BlankAffectableEnemy {
  public readonly id: string;
  public readonly config: EnemyConfig;
  public x: number;
  public y: number;
  public hp: number;
  public alive = true;
  public facingAngleRad = Math.PI;
  public hitFlashMs = 0;

  // WuXing elemental shield & status mark state
  public shieldHp: number;
  public readonly maxShieldHp: number;
  public readonly shieldElement: WuXingElement | null;
  public shieldRegenTimerMs = 0;
  public readonly elementState: TargetElementState;

  public aiState: EnemyAiState = "MOVE";
  public stateTimerMs = 0;
  public attackCooldownMs = 450;
  public activePattern: EnemyAttackPattern | null = null;
  public burstRemaining = 0;
  public burstTimerMs = 0;
  public lockedAimAngleRad = Math.PI;
  public telegraphTotalMs = 0;

  public knockbackVx = 0;
  public knockbackVy = 0;

  constructor(id: string, config: EnemyConfig, x: number, y: number) {
    this.id = id;
    this.config = config;
    this.x = x;
    this.y = y;
    this.hp = config.stats.maxHp;

    const shieldCfg = config.elementalShield ?? null;
    this.maxShieldHp = shieldCfg ? shieldCfg.maxShieldHp : 0;
    this.shieldHp = this.maxShieldHp;
    this.shieldElement = shieldCfg ? shieldCfg.element : null;
    this.elementState = createTargetElementState();
  }

  public get element(): ElementType {
    return this.config.element;
  }

  public get knockbackResistance(): number {
    return this.config.stats.knockbackResistance;
  }

  public get halfW(): number {
    return this.config.hitbox.widthPx / 2;
  }

  public get halfH(): number {
    return this.config.hitbox.heightPx / 2;
  }

  public applyKnockback(vx: number, vy: number): void {
    this.knockbackVx += vx;
    this.knockbackVy += vy;
  }

  public interruptAttack(stunMs: number): void {
    if (!this.alive) {
      return;
    }
    this.activePattern = null;
    this.burstRemaining = 0;
    this.burstTimerMs = 0;
    this.telegraphTotalMs = 0;
    this.aiState = "STUNNED";
    this.stateTimerMs = Math.max(this.stateTimerMs, stunMs);
    this.attackCooldownMs = Math.max(this.attackCooldownMs, 350);
  }

  public takeDamage(amount: number, knockbackX = 0, knockbackY = 0): boolean {
    if (!this.alive || amount <= 0) {
      return false;
    }
    this.hp -= amount;
    this.hitFlashMs = 42;
    const resist = Math.min(1, Math.max(0, this.config.stats.knockbackResistance));
    this.knockbackVx += knockbackX * (1 - resist);
    this.knockbackVy += knockbackY * (1 - resist);

    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.activePattern = null;
      return true;
    }
    return false;
  }

  public getTelegraphLaserLine(maxLen = 420): TelegraphLaserLine | null {
    if (
      !this.alive ||
      this.aiState !== "TELEGRAPH" ||
      !this.activePattern ||
      this.activePattern.telegraphStyle !== "laser_line"
    ) {
      return null;
    }
    const progress =
      this.telegraphTotalMs > 0
        ? Math.min(1, Math.max(0, 1 - this.stateTimerMs / this.telegraphTotalMs))
        : 1;
    return {
      x1: this.x,
      y1: this.y,
      x2: this.x + Math.cos(this.lockedAimAngleRad) * maxLen,
      y2: this.y + Math.sin(this.lockedAimAngleRad) * maxLen,
      progress,
    };
  }
}

export interface EnemyMoveResolver {
  moveActor(
    x: number,
    y: number,
    dx: number,
    dy: number,
    halfW: number,
    halfH: number,
    allowPits: boolean,
  ): Vec2;
}

/**
 * Data-driven AI controller for EnemyConfig entities (wood puppet, flame cultivator, earth sniper, etc.).
 */
export class EnemySystem {
  private readonly enemies: EnemyEntity[] = [];
  private readonly projectileConfigs: ReadonlyMap<string, ProjectileConfig>;

  constructor(projectileConfigs: ReadonlyMap<string, ProjectileConfig>) {
    this.projectileConfigs = projectileConfigs;
  }

  public get allEnemies(): readonly EnemyEntity[] {
    return this.enemies;
  }

  public get aliveCount(): number {
    let count = 0;
    for (const e of this.enemies) {
      if (e.alive) count += 1;
    }
    return count;
  }

  public clear(): void {
    this.enemies.length = 0;
  }

  public spawn(id: string, config: EnemyConfig, x: number, y: number): EnemyEntity {
    const entity = new EnemyEntity(id, config, x, y);
    this.enemies.push(entity);
    return entity;
  }

  public step(
    dtSec: number,
    playerPos: Vec2,
    projectilePool: ProjectilePool,
    moveResolver: EnemyMoveResolver,
    elementEngine?: ElementReactionEngine,
  ): void {
    const dtMs = dtSec * 1000;

    for (const enemy of this.enemies) {
      if (!enemy.alive) {
        continue;
      }

      if (enemy.hitFlashMs > 0) {
        enemy.hitFlashMs = Math.max(0, enemy.hitFlashMs - dtMs);
      }

      // Tick deterministic WuXing element mark, reaction cooldowns, slow, and burn DoTs
      if (elementEngine) {
        const dotDamage = elementEngine.tickTargetState(enemy.elementState, dtMs);
        if (dotDamage > 0) {
          enemy.takeDamage(dotDamage);
          if (!enemy.alive) {
            continue;
          }
        }
      }

      // Optional elemental shield regeneration after break delay
      const shieldCfg = enemy.config.elementalShield;
      if (shieldCfg && enemy.shieldHp <= 0 && (shieldCfg.regenDelayMs ?? 0) > 0) {
        enemy.shieldRegenTimerMs += dtMs;
        if (enemy.shieldRegenTimerMs >= (shieldCfg.regenDelayMs ?? 0)) {
          enemy.shieldHp = enemy.maxShieldHp;
          enemy.shieldRegenTimerMs = 0;
        }
      }

      // Apply knockback decay
      let moveDx = enemy.knockbackVx * dtSec;
      let moveDy = enemy.knockbackVy * dtSec;
      const decay = Math.exp(-10 * dtSec);
      enemy.knockbackVx *= decay;
      enemy.knockbackVy *= decay;
      if (Math.hypot(enemy.knockbackVx, enemy.knockbackVy) < 4) {
        enemy.knockbackVx = 0;
        enemy.knockbackVy = 0;
      }

      const toPlayerX = playerPos.x - enemy.x;
      const toPlayerY = playerPos.y - enemy.y;
      const distToPlayer = Math.hypot(toPlayerX, toPlayerY);
      const angleToPlayer = Math.atan2(toPlayerY, toPlayerX);

      if (enemy.aiState === "STUNNED") {
        enemy.stateTimerMs -= dtMs;
        if (enemy.stateTimerMs <= 0) {
          enemy.aiState = "MOVE";
          enemy.stateTimerMs = 0;
        }
      } else if (enemy.aiState === "RECOVERY") {
        enemy.facingAngleRad = angleToPlayer;
        enemy.stateTimerMs -= dtMs;
        if (enemy.stateTimerMs <= 0) {
          enemy.aiState = "MOVE";
          enemy.stateTimerMs = 0;
        }
      } else if (enemy.aiState === "TELEGRAPH") {
        const progress =
          enemy.telegraphTotalMs > 0
            ? 1 - enemy.stateTimerMs / enemy.telegraphTotalMs
            : 1;
        if (progress < 0.8) {
          enemy.lockedAimAngleRad = angleToPlayer;
          enemy.facingAngleRad = angleToPlayer;
        }
        enemy.stateTimerMs -= dtMs;
        if (enemy.stateTimerMs <= 0 && enemy.activePattern) {
          this.executePatternShot(enemy, enemy.activePattern, projectilePool);
        }
      } else if (enemy.aiState === "BURST") {
        enemy.facingAngleRad = angleToPlayer;
        enemy.burstTimerMs -= dtMs;
        if (enemy.burstTimerMs <= 0 && enemy.activePattern) {
          enemy.lockedAimAngleRad = angleToPlayer;
          this.firePatternVolley(enemy, enemy.activePattern, projectilePool);
          enemy.burstRemaining -= 1;
          if (enemy.burstRemaining <= 0) {
            this.enterRecovery(enemy, enemy.activePattern);
          } else {
            enemy.burstTimerMs = enemy.activePattern.burstIntervalMs ?? 160;
          }
        }
      } else {
        enemy.facingAngleRad = angleToPlayer;
        enemy.attackCooldownMs = Math.max(0, enemy.attackCooldownMs - dtMs);

        const aggroRange = enemy.config.stats.aggroRangePx ?? 480;
        const preferredRange = enemy.config.stats.preferredRangePx ?? 140;
        const speed =
          enemy.config.stats.moveSpeedPxPerSec * enemy.elementState.slowMultiplier;

        if (distToPlayer <= aggroRange && speed > 0) {
          if (distToPlayer > preferredRange + 18) {
            moveDx += (toPlayerX / Math.max(1, distToPlayer)) * speed * dtSec;
            moveDy += (toPlayerY / Math.max(1, distToPlayer)) * speed * dtSec;
          } else if (distToPlayer < preferredRange - 36) {
            moveDx -= (toPlayerX / Math.max(1, distToPlayer)) * speed * 0.65 * dtSec;
            moveDy -= (toPlayerY / Math.max(1, distToPlayer)) * speed * 0.65 * dtSec;
          }
        }

        if (distToPlayer <= aggroRange && enemy.attackCooldownMs <= 0) {
          const pattern = enemy.config.attackPatterns[0];
          if (pattern) {
            enemy.activePattern = pattern;
            enemy.lockedAimAngleRad = angleToPlayer;
            const telegraphMs = pattern.telegraphMs ?? enemy.config.telegraphMs;
            if (telegraphMs > 0) {
              enemy.aiState = "TELEGRAPH";
              enemy.telegraphTotalMs = telegraphMs;
              enemy.stateTimerMs = telegraphMs;
            } else {
              this.executePatternShot(enemy, pattern, projectilePool);
            }
          }
        }
      }

      if (Math.abs(moveDx) > 1e-5 || Math.abs(moveDy) > 1e-5) {
        const nextPos = moveResolver.moveActor(
          enemy.x,
          enemy.y,
          moveDx,
          moveDy,
          enemy.halfW,
          enemy.halfH,
          false,
        );
        enemy.x = nextPos.x;
        enemy.y = nextPos.y;
      }
    }
  }

  private executePatternShot(
    enemy: EnemyEntity,
    pattern: EnemyAttackPattern,
    projectilePool: ProjectilePool,
  ): void {
    const burstCount = pattern.burstCount ?? 1;
    this.firePatternVolley(enemy, pattern, projectilePool);

    if (burstCount > 1) {
      enemy.aiState = "BURST";
      enemy.burstRemaining = burstCount - 1;
      enemy.burstTimerMs = pattern.burstIntervalMs ?? 160;
    } else {
      this.enterRecovery(enemy, pattern);
    }
  }

  private enterRecovery(enemy: EnemyEntity, pattern: EnemyAttackPattern): void {
    enemy.attackCooldownMs = pattern.cooldownMs;
    enemy.activePattern = null;
    enemy.telegraphTotalMs = 0;
    if (pattern.recoveryWindowMs > 0) {
      enemy.aiState = "RECOVERY";
      enemy.stateTimerMs = pattern.recoveryWindowMs;
    } else {
      enemy.aiState = "MOVE";
      enemy.stateTimerMs = 0;
    }
  }

  private firePatternVolley(
    enemy: EnemyEntity,
    pattern: EnemyAttackPattern,
    projectilePool: ProjectilePool,
  ): void {
    if (!pattern.projectileId) {
      return;
    }
    const projCfg = this.projectileConfigs.get(pattern.projectileId);
    if (!projCfg) {
      return;
    }

    const bulletCount = pattern.bulletCount ?? 1;
    const spreadRad = ((pattern.spreadDeg ?? 0) * Math.PI) / 180;
    const spawnDist = Math.max(enemy.halfW, enemy.halfH) + 3;

    if (pattern.patternType === "radial_ring") {
      for (let i = 0; i < bulletCount; i++) {
        const angle = enemy.lockedAimAngleRad + (i / bulletCount) * Math.PI * 2;
        projectilePool.acquire({
          config: projCfg,
          ownerId: enemy.id,
          x: enemy.x + Math.cos(angle) * spawnDist,
          y: enemy.y + Math.sin(angle) * spawnDist,
          angleRad: angle,
        });
      }
      return;
    }

    for (let i = 0; i < bulletCount; i++) {
      const t = bulletCount === 1 ? 0 : i / (bulletCount - 1) - 0.5;
      const angle = enemy.lockedAimAngleRad + t * spreadRad;
      projectilePool.acquire({
        config: projCfg,
        ownerId: enemy.id,
        x: enemy.x + Math.cos(angle) * spawnDist,
        y: enemy.y + Math.sin(angle) * spawnDist,
        angleRad: angle,
      });
    }
  }
}

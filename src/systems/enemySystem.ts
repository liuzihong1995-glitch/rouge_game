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
import type { RngFn } from "./weaponSystem.js";

export type EnemyAiState = "MOVE" | "TELEGRAPH" | "BURST" | "DASH" | "RECOVERY" | "STUNNED";

export interface TelegraphLaserLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  progress: number;
}

export interface EnemySummonEvent {
  summoner: EnemyEntity;
  enemyId: string;
  count: number;
}

export interface EnemyHazardZoneSpawnEvent {
  enemy: EnemyEntity;
  x: number;
  y: number;
  radiusPx: number;
  durationMs: number;
  damage: number;
  element: ElementType;
  snareSlowMultiplier?: number;
}

export interface EnemyThunderStrikeSpawnEvent {
  enemy: EnemyEntity;
  x: number;
  y: number;
  radiusPx: number;
  delayMs: number;
  damage: number;
  element: WuXingElement;
}

export interface EnemyPhaseTransitionEvent {
  enemy: EnemyEntity;
  phaseIndex: number;
  totalPhases: number;
  newShieldElement: WuXingElement | null;
}

export interface EnemyShieldRefreshEvent {
  caster: EnemyEntity;
  target: EnemyEntity;
}

export interface EnemyScalingOptions {
  hpMultiplier?: number;
  damageMultiplier?: number;
  moveSpeedMultiplier?: number;
  bulletSpeedMultiplier?: number;
}

export interface EnemyStepEvents {
  summons: EnemySummonEvent[];
  killedByDot: EnemyEntity[];
  dotDamageDealt: Array<{ enemy: EnemyEntity; damage: number }>;
  dashImpacts: Array<{ enemy: EnemyEntity; x: number; y: number }>;
  hazardZonesSpawned: EnemyHazardZoneSpawnEvent[];
  thunderStrikesSpawned: EnemyThunderStrikeSpawnEvent[];
  phaseTransitions: EnemyPhaseTransitionEvent[];
  shieldRefreshes: EnemyShieldRefreshEvent[];
  chargerDetonations: Array<{ enemy: EnemyEntity; x: number; y: number }>;
  pitFalls: EnemyEntity[];
}

const WUXING_SHIELD_ROTATION: readonly WuXingElement[] = [
  "metal",
  "wood",
  "water",
  "fire",
  "earth",
];

function isTribulationBoss(enemy: EnemyEntity): boolean {
  return enemy.config.id === "boss_taixu_wuxing_lord";
}

function isFloodDragonBoss(enemy: EnemyEntity): boolean {
  return enemy.config.id === "boss_xuanming_flood_dragon";
}

export function isChaosSovereignBoss(enemy: EnemyEntity): boolean {
  return enemy.config.id === "boss_taichu_chaos_sovereign";
}

export class EnemyEntity implements BlankAffectableEnemy {
  public readonly id: string;
  public readonly config: EnemyConfig;
  public x: number;
  public y: number;
  public hp: number;
  public maxHp: number;
  public alive = true;
  public facingAngleRad = Math.PI;
  public hitFlashMs = 0;
  public animTimeMs = 0;
  public deathAnimRemainingMs = 0;

  // WuXing elemental shield & status mark state
  public shieldHp: number;
  public maxShieldHp: number;
  public shieldElement: WuXingElement | null;
  public shieldRegenTimerMs = 0;
  public readonly elementState: TargetElementState;

  // P3-B enemy role, curse elite, mimic disguise, abyss & slow-field flags
  public isMimicDisguised: boolean;
  public warnedByFamiliar = false;
  public isCursedElite = false;
  public isFlying = false;
  public isImmortal = false;
  public elementOverride: ElementType | null = null;
  public shieldRegenDelayOverrideMs = 0;
  public shieldStaggerOverrideMs = 0;
  public pitFallKilled = false;
  public detonatedSelf = false;
  public externalSlowMultiplier = 1;
  public spiralBaseAngleRad = 0;
  public hazardZoneTargetPos: Vec2 | null = null;

  public aiState: EnemyAiState = "MOVE";
  public stateTimerMs = 0;
  public attackCooldownMs = 450;
  public activePattern: EnemyAttackPattern | null = null;
  public burstRemaining = 0;
  public burstTimerMs = 0;
  public burstShotIndex = 0;
  public lockedAimAngleRad = Math.PI;
  public telegraphTotalMs = 0;

  // Dash attack state (Boss blazing_dash_charge)
  public dashVx = 0;
  public dashVy = 0;

  // Pattern rotation & Boss phase tracking
  public readonly patternCooldowns = new Map<string, number>();
  public lastPatternId: string | null = null;
  public readonly executedPatternIds: string[] = [];
  public phase2Triggered = false;
  public phase3Triggered = false;
  public pendingPhaseTransition = false;
  public phase2PatternCounter = 0;
  public shieldRotationTimerMs = 0;
  public readonly damageMultiplier: number;
  public readonly moveSpeedMultiplier: number;
  public readonly bulletSpeedMultiplier: number;

  public knockbackVx = 0;
  public knockbackVy = 0;
  public isMoving = false;

  constructor(
    id: string,
    config: EnemyConfig,
    x: number,
    y: number,
    scaling?: EnemyScalingOptions,
  ) {
    this.id = id;
    this.config = config;
    this.x = x;
    this.y = y;
    const hpMult = Math.max(0.1, scaling?.hpMultiplier ?? 1);
    this.damageMultiplier = Math.max(0.1, scaling?.damageMultiplier ?? 1);
    this.moveSpeedMultiplier = Math.max(0.25, scaling?.moveSpeedMultiplier ?? 1);
    this.bulletSpeedMultiplier = Math.max(0.25, scaling?.bulletSpeedMultiplier ?? 1);
    this.maxHp = Math.max(1, Math.round(config.stats.maxHp * hpMult));
    this.hp = this.maxHp;

    const shieldCfg = config.elementalShield ?? null;
    this.maxShieldHp = shieldCfg ? Math.max(1, Math.round(shieldCfg.maxShieldHp * hpMult)) : 0;
    this.shieldHp = this.maxShieldHp;
    this.shieldElement = shieldCfg ? shieldCfg.element : null;
    this.elementState = createTargetElementState();
    this.isMimicDisguised = config.role === "mimic";
  }

  public get effectiveContactDamage(): number {
    if (this.config.stats.contactDamage <= 0) {
      return 0;
    }
    return Math.max(1, Math.round(this.config.stats.contactDamage * this.damageMultiplier));
  }

  public rotateWuXingShield(): WuXingElement | null {
    if (this.maxShieldHp <= 0) {
      return null;
    }
    const curIdx = this.shieldElement ? WUXING_SHIELD_ROTATION.indexOf(this.shieldElement) : -1;
    const nextElem = WUXING_SHIELD_ROTATION[(curIdx + 1) % WUXING_SHIELD_ROTATION.length]!;
    this.shieldElement = nextElem;
    return nextElem;
  }

  public get element(): ElementType {
    return this.elementOverride ?? this.config.element;
  }

  /**
   * Configures the immortal training dummy's active WuXing element and regenerable elemental shield.
   */
  public configureTrainingElement(element: ElementType): void {
    this.elementOverride = element;
    this.elementState.activeMark = null;
    this.elementState.activeDots.length = 0;
    this.shieldRegenTimerMs = 0;
    if (element !== "none") {
      this.maxShieldHp = 80;
      this.shieldHp = 80;
      this.shieldElement = element;
      this.shieldRegenDelayOverrideMs = 3500;
      this.shieldStaggerOverrideMs = 900;
    } else {
      this.maxShieldHp = 0;
      this.shieldHp = 0;
      this.shieldElement = null;
      this.shieldRegenDelayOverrideMs = 0;
      this.shieldStaggerOverrideMs = 0;
    }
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

  public get hpRatio(): number {
    return this.hp / Math.max(1, this.maxHp);
  }

  public awakenMimic(): boolean {
    if (!this.isMimicDisguised) {
      return false;
    }
    this.isMimicDisguised = false;
    this.aiState = "MOVE";
    this.attackCooldownMs = 350;
    this.hitFlashMs = 60;
    return true;
  }

  public promoteToCursedElite(): void {
    if (this.isCursedElite || this.config.isBoss) {
      return;
    }
    this.isCursedElite = true;
    this.maxHp = Math.round(this.maxHp * 1.45);
    this.hp = this.maxHp;
  }

  public refreshElementalShield(
    fallbackElement: WuXingElement = "wood",
    fallbackAmount = 25,
  ): boolean {
    if (!this.alive) return false;
    if (this.maxShieldHp > 0) {
      if (this.shieldHp >= this.maxShieldHp) {
        return false;
      }
      this.shieldHp = this.maxShieldHp;
      this.shieldRegenTimerMs = 0;
      return true;
    }
    this.maxShieldHp = Math.max(10, fallbackAmount);
    this.shieldHp = this.maxShieldHp;
    this.shieldElement = this.config.element !== "none" ? this.config.element : fallbackElement;
    this.shieldRegenTimerMs = 0;
    return true;
  }

  /**
   * 0-based phase index for Boss HUD:
   * - Standard Bosses (2 phases): 0 (>50% HP), 1 (<=50% HP)
   * - Ultimate Secret Boss `boss_taichu_chaos_sovereign` (3 phases):
   *   0 (100% ~ >66% HP), 1 (<=66% ~ >33% HP), 2 (<=33% HP)
   */
  public get phaseIndex(): number {
    if (!this.config.isBoss) {
      return 0;
    }
    if (isChaosSovereignBoss(this)) {
      if (this.hpRatio <= 0.33 || this.phase3Triggered) {
        return 2;
      }
      if (this.hpRatio <= 0.66 || this.phase2Triggered) {
        return 1;
      }
      return 0;
    }
    return this.hpRatio <= 0.5 ? 1 : 0;
  }

  public get totalPhases(): number {
    if (!this.config.isBoss) {
      return 1;
    }
    return isChaosSovereignBoss(this) ? 3 : 2;
  }

  public getAnimationState(): { animation: string; frameIndex: number } {
    if (!this.alive) {
      const idx = this.deathAnimRemainingMs > 120 ? 0 : 1;
      return { animation: "death", frameIndex: idx };
    }
    if (this.hitFlashMs > 0) {
      return { animation: "hurt", frameIndex: Math.floor(this.animTimeMs / 80) % 2 };
    }
    if (this.aiState === "TELEGRAPH") {
      return { animation: "telegraph", frameIndex: Math.floor(this.animTimeMs / 100) % 2 };
    }
    if (this.aiState === "BURST" || this.aiState === "DASH") {
      return { animation: "attack", frameIndex: Math.floor(this.animTimeMs / 85) % 2 };
    }
    if (this.isMoving) {
      return { animation: "move", frameIndex: Math.floor(this.animTimeMs / 125) % 4 };
    }
    return { animation: "idle", frameIndex: Math.floor(this.animTimeMs / 165) % 4 };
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
    this.burstShotIndex = 0;
    this.telegraphTotalMs = 0;
    this.dashVx = 0;
    this.dashVy = 0;
    this.aiState = "STUNNED";
    this.stateTimerMs = Math.max(this.stateTimerMs, stunMs);
    this.attackCooldownMs = Math.max(this.attackCooldownMs, 350);
  }

  public takeDamage(amount: number, knockbackX = 0, knockbackY = 0): boolean {
    if (!this.alive || amount <= 0) {
      return false;
    }
    if (this.isMimicDisguised) {
      this.awakenMimic();
    }
    if (this.isImmortal) {
      this.hitFlashMs = 42;
      this.hp = this.maxHp;
      return false;
    }
    this.hp -= amount;
    this.hitFlashMs = 42;
    const resist = Math.min(1, Math.max(0, this.config.stats.knockbackResistance));
    this.knockbackVx += knockbackX * (1 - resist);
    this.knockbackVy += knockbackY * (1 - resist);

    if (this.config.isBoss && this.hp > 0) {
      if (isChaosSovereignBoss(this)) {
        if (!this.phase2Triggered && this.hpRatio <= 0.66) {
          this.phase2Triggered = true;
          this.pendingPhaseTransition = true;
          if (this.maxShieldHp <= 0) {
            this.maxShieldHp = Math.max(180, Math.round(this.maxHp * 0.12));
          }
          this.rotateWuXingShield();
          this.shieldHp = this.maxShieldHp;
          this.shieldRegenTimerMs = 0;
          this.shieldRotationTimerMs = 0;
        }
        if (!this.phase3Triggered && this.hpRatio <= 0.33) {
          this.phase3Triggered = true;
          this.pendingPhaseTransition = true;
          if (this.maxShieldHp > 0) {
            this.rotateWuXingShield();
            this.shieldHp = Math.max(this.shieldHp, Math.round(this.maxShieldHp * 0.75));
            this.shieldRegenTimerMs = 0;
          }
          this.shieldRotationTimerMs = 0;
        }
      } else if (!this.phase2Triggered && this.hpRatio <= 0.5) {
        this.phase2Triggered = true;
        this.pendingPhaseTransition = true;
        if (isTribulationBoss(this)) {
          // TaiXu WuXing Lord rotates WuXing elemental shield on entering Phase 2 & reinforces shield
          this.rotateWuXingShield();
          if (this.maxShieldHp > 0) {
            this.shieldHp = Math.max(this.shieldHp, Math.round(this.maxShieldHp * 0.75));
            this.shieldRegenTimerMs = 0;
          }
        } else if (this.maxShieldHp > 0 && this.shieldHp <= 0) {
          // Entering phase 2 restores half shield if broken for dramatic elemental phase break
          this.shieldHp = Math.round(this.maxShieldHp * 0.5);
          this.shieldRegenTimerMs = 0;
        }
      }
    }

    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.activePattern = null;
      this.dashVx = 0;
      this.dashVy = 0;
      this.deathAnimRemainingMs = 240;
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
  isOverPit?: (x: number, y: number) => boolean;
}

/**
 * Data-driven AI controller for regular WuXing enemies & Floor 1 Boss「赤煞妖尊」:
 * - Weighted deterministic pattern rotation with per-pattern cooldowns & HP-ratio gates
 * - Supports aimed_single, aimed_burst, fan_spread (cross-weave multi-burst),
 *   radial_ring (alternating multi-burst), sniper_laser, dash_charge (wall-impact embers),
 *   and summon (phase-2 wood puppets).
 * - Preserves clear 0.8~1.5s recovery output windows between Boss patterns.
 */
export class EnemySystem {
  private readonly enemies: EnemyEntity[] = [];
  private readonly projectileConfigs: ReadonlyMap<string, ProjectileConfig>;
  private readonly rng: RngFn;

  constructor(
    projectileConfigs: ReadonlyMap<string, ProjectileConfig>,
    rng: RngFn = Math.random,
  ) {
    this.projectileConfigs = projectileConfigs;
    this.rng = rng;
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

  public getAliveBoss(): EnemyEntity | null {
    for (const e of this.enemies) {
      if (e.alive && e.config.isBoss) {
        return e;
      }
    }
    return null;
  }

  public getAliveBosses(): EnemyEntity[] {
    const result: EnemyEntity[] = [];
    for (const e of this.enemies) {
      if (e.alive && e.config.isBoss) {
        result.push(e);
      }
    }
    return result;
  }

  public clear(): void {
    this.enemies.length = 0;
  }

  public spawn(
    id: string,
    config: EnemyConfig,
    x: number,
    y: number,
    scaling?: EnemyScalingOptions,
  ): EnemyEntity {
    const entity = new EnemyEntity(id, config, x, y, scaling);
    this.enemies.push(entity);
    return entity;
  }

  public step(
    dtSec: number,
    playerPos: Vec2,
    projectilePool: ProjectilePool,
    moveResolver: EnemyMoveResolver,
    elementEngine?: ElementReactionEngine,
  ): EnemyStepEvents {
    const dtMs = dtSec * 1000;
    const events: EnemyStepEvents = {
      summons: [],
      killedByDot: [],
      dotDamageDealt: [],
      dashImpacts: [],
      hazardZonesSpawned: [],
      thunderStrikesSpawned: [],
      phaseTransitions: [],
      shieldRefreshes: [],
      chargerDetonations: [],
      pitFalls: [],
    };

    for (const enemy of this.enemies) {
      if (!enemy.alive) {
        if (enemy.deathAnimRemainingMs > 0) {
          enemy.deathAnimRemainingMs = Math.max(0, enemy.deathAnimRemainingMs - dtMs);
        }
        continue;
      }

      enemy.animTimeMs += dtMs;
      enemy.isMoving = false;

      if (enemy.pendingPhaseTransition) {
        enemy.pendingPhaseTransition = false;
        events.phaseTransitions.push({
          enemy,
          phaseIndex: enemy.phaseIndex,
          totalPhases: enemy.totalPhases,
          newShieldElement: enemy.shieldElement,
        });
      }

      if (enemy.hitFlashMs > 0) {
        enemy.hitFlashMs = Math.max(0, enemy.hitFlashMs - dtMs);
      }

      // Tick per-pattern cooldowns
      for (const [patId, cd] of enemy.patternCooldowns.entries()) {
        const nextCd = cd - dtMs;
        if (nextCd <= 0) {
          enemy.patternCooldowns.delete(patId);
        } else {
          enemy.patternCooldowns.set(patId, nextCd);
        }
      }

      // Tick deterministic WuXing element mark, reaction cooldowns, slow, and burn DoTs
      if (elementEngine) {
        const dotDamage = elementEngine.tickTargetState(enemy.elementState, dtMs);
        if (dotDamage > 0) {
          const died = enemy.takeDamage(dotDamage);
          events.dotDamageDealt.push({ enemy, damage: dotDamage });
          if (died) {
            events.killedByDot.push(enemy);
            continue;
          }
        }
      }

      // Optional elemental shield regeneration after break delay
      const shieldCfg = enemy.config.elementalShield;
      const effectiveRegenDelayMs =
        enemy.shieldRegenDelayOverrideMs > 0
          ? enemy.shieldRegenDelayOverrideMs
          : (shieldCfg?.regenDelayMs ?? 0);
      if (enemy.maxShieldHp > 0 && enemy.shieldHp <= 0 && effectiveRegenDelayMs > 0) {
        enemy.shieldRegenTimerMs += dtMs;
        if (enemy.shieldRegenTimerMs >= effectiveRegenDelayMs) {
          if (isTribulationBoss(enemy) || isChaosSovereignBoss(enemy)) {
            enemy.rotateWuXingShield();
          }
          enemy.shieldHp = enemy.maxShieldHp;
          enemy.shieldRegenTimerMs = 0;
          enemy.shieldRotationTimerMs = 0;
        }
      } else if (
        isChaosSovereignBoss(enemy) &&
        enemy.phase2Triggered &&
        enemy.maxShieldHp > 0 &&
        enemy.shieldHp > 0
      ) {
        // Chaos Sovereign periodically cycles full WuXing shield (metal -> wood -> water -> fire -> earth) in P2/P3
        enemy.shieldRotationTimerMs += dtMs;
        if (enemy.shieldRotationTimerMs >= 12000) {
          enemy.shieldRotationTimerMs = 0;
          enemy.rotateWuXingShield();
        }
      }

      // Stationary immortal training dummy skips movement & attack AI
      if (enemy.isImmortal) {
        if (enemy.aiState === "STUNNED") {
          enemy.stateTimerMs -= dtMs;
          if (enemy.stateTimerMs <= 0) {
            enemy.aiState = "MOVE";
            enemy.stateTimerMs = 0;
          }
        }
        continue;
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

      // Dormant disguised Mimic stays still as a chest until player approaches, interacts, or hits it
      if (enemy.isMimicDisguised) {
        if (distToPlayer <= 42) {
          enemy.awakenMimic();
        } else {
          continue;
        }
      }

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
      } else if (enemy.aiState === "DASH") {
        enemy.isMoving = true;
        const slowFactor = Math.max(0.15, enemy.externalSlowMultiplier);
        const dashDx = enemy.dashVx * slowFactor * dtSec;
        const dashDy = enemy.dashVy * slowFactor * dtSec;
        const beforeX = enemy.x;
        const beforeY = enemy.y;
        const nextPos = moveResolver.moveActor(
          enemy.x,
          enemy.y,
          dashDx,
          dashDy,
          enemy.halfW,
          enemy.halfH,
          false,
        );
        enemy.x = nextPos.x;
        enemy.y = nextPos.y;

        // Charger Bomber self-detonates on close player proximity during dash
        if (
          enemy.config.role === "charger" &&
          Math.hypot(playerPos.x - enemy.x, playerPos.y - enemy.y) <= enemy.halfW + 14
        ) {
          enemy.detonatedSelf = true;
          enemy.hp = 0;
          enemy.alive = false;
          enemy.activePattern = null;
          enemy.dashVx = 0;
          enemy.dashVy = 0;
          enemy.deathAnimRemainingMs = 240;
          events.chargerDetonations.push({ enemy, x: enemy.x, y: enemy.y });
          continue;
        }

        const actualStep = Math.hypot(nextPos.x - beforeX, nextPos.y - beforeY);
        const expectedStep = Math.hypot(dashDx, dashDy);
        const hitWall = expectedStep > 0.5 && actualStep < expectedStep * 0.45;

        enemy.stateTimerMs -= dtMs;
        if (hitWall || enemy.stateTimerMs <= 0) {
          const pattern = enemy.activePattern;
          if (pattern) {
            this.fireRadialRing(enemy, pattern, projectilePool, 0);
            events.dashImpacts.push({ enemy, x: enemy.x, y: enemy.y });
            this.enterRecovery(enemy, pattern);
          } else {
            enemy.aiState = "MOVE";
            enemy.stateTimerMs = 0;
          }
          enemy.dashVx = 0;
          enemy.dashVy = 0;
        }
        continue;
      } else if (enemy.aiState === "TELEGRAPH") {
        const progress =
          enemy.telegraphTotalMs > 0
            ? 1 - enemy.stateTimerMs / enemy.telegraphTotalMs
            : 1;
        // Track player for first 75% of telegraph, then lock angle/target for fair dodge reaction
        if (progress < 0.75) {
          enemy.lockedAimAngleRad = angleToPlayer;
          enemy.facingAngleRad = angleToPlayer;
          if (enemy.activePattern?.patternType === "hazard_zone") {
            enemy.hazardZoneTargetPos = { x: playerPos.x, y: playerPos.y };
          }
        }
        enemy.stateTimerMs -= dtMs;
        if (enemy.stateTimerMs <= 0 && enemy.activePattern) {
          this.executePattern(enemy, enemy.activePattern, projectilePool, events);
        }
      } else if (enemy.aiState === "BURST") {
        enemy.facingAngleRad = angleToPlayer;
        enemy.burstTimerMs -= dtMs;
        if (enemy.burstTimerMs <= 0 && enemy.activePattern) {
          if (enemy.activePattern.patternType !== "radial_ring") {
            enemy.lockedAimAngleRad = angleToPlayer;
          }
          enemy.burstShotIndex += 1;
          this.firePatternVolley(enemy, enemy.activePattern, projectilePool, enemy.burstShotIndex);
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
        const eliteSpeedMult = enemy.isCursedElite ? 1.15 : 1;
        const speed =
          enemy.config.stats.moveSpeedPxPerSec *
          enemy.moveSpeedMultiplier *
          eliteSpeedMult *
          enemy.elementState.slowMultiplier *
          enemy.externalSlowMultiplier;

        if (distToPlayer <= aggroRange && speed > 0) {
          if (distToPlayer > preferredRange + 18) {
            moveDx += (toPlayerX / Math.max(1, distToPlayer)) * speed * dtSec;
            moveDy += (toPlayerY / Math.max(1, distToPlayer)) * speed * dtSec;
            enemy.isMoving = true;
          } else if (distToPlayer < preferredRange - 36) {
            moveDx -= (toPlayerX / Math.max(1, distToPlayer)) * speed * 0.65 * dtSec;
            moveDy -= (toPlayerY / Math.max(1, distToPlayer)) * speed * 0.65 * dtSec;
            enemy.isMoving = true;
          }
        }

        if (distToPlayer <= aggroRange && enemy.attackCooldownMs <= 0) {
          const pattern = this.selectNextPattern(enemy);
          if (pattern) {
            enemy.activePattern = pattern;
            enemy.burstShotIndex = 0;
            enemy.lockedAimAngleRad = angleToPlayer;
            const telegraphMs = pattern.telegraphMs ?? enemy.config.telegraphMs;
            if (telegraphMs > 0) {
              enemy.aiState = "TELEGRAPH";
              enemy.telegraphTotalMs = telegraphMs;
              enemy.stateTimerMs = telegraphMs;
            } else {
              this.executePattern(enemy, pattern, projectilePool, events);
            }
          }
        }
      }

      if (Math.abs(moveDx) > 1e-5 || Math.abs(moveDy) > 1e-5) {
        const beingKnockedBack = Math.hypot(enemy.knockbackVx, enemy.knockbackVy) > 40;
        const allowPitPush = beingKnockedBack && !enemy.config.isBoss && !enemy.isFlying;
        const nextPos = moveResolver.moveActor(
          enemy.x,
          enemy.y,
          moveDx,
          moveDy,
          enemy.halfW,
          enemy.halfH,
          allowPitPush,
        );
        enemy.x = nextPos.x;
        enemy.y = nextPos.y;

        // Abyss push-fall instant kill for non-boss, non-flying regular enemies
        if (
          !enemy.config.isBoss &&
          !enemy.isFlying &&
          moveResolver.isOverPit?.(enemy.x, enemy.y)
        ) {
          enemy.pitFallKilled = true;
          enemy.hp = 0;
          enemy.alive = false;
          enemy.activePattern = null;
          enemy.knockbackVx = 0;
          enemy.knockbackVy = 0;
          enemy.deathAnimRemainingMs = 240;
          events.pitFalls.push(enemy);
          continue;
        }
      }
    }

    return events;
  }

  private selectNextPattern(enemy: EnemyEntity): EnemyAttackPattern | null {
    const patterns = enemy.config.attackPatterns;
    if (patterns.length === 0) {
      return null;
    }
    if (patterns.length === 1) {
      return patterns[0]!;
    }

    const ratio = enemy.hpRatio;
    const hpEligible = patterns.filter((p) => {
      const minR = p.minHpRatio ?? 0;
      const maxR = p.maxHpRatio ?? 1;
      return ratio >= minR && ratio <= maxR;
    });
    if (hpEligible.length === 0) {
      return patterns[0]!;
    }

    // Prefer patterns whose per-pattern cooldown has elapsed
    const offCooldown = hpEligible.filter((p) => (enemy.patternCooldowns.get(p.id) ?? 0) <= 0);
    const pool = offCooldown.length > 0 ? offCooldown : hpEligible;

    // Prioritize newly unlocked phase-gated signature moves (e.g. Boss Phase 2 summon_wood_guards)
    const freshPhaseSignature = pool.find(
      (p) => (p.maxHpRatio ?? 1) < 1 && !enemy.executedPatternIds.includes(p.id),
    );
    if (freshPhaseSignature) {
      return freshPhaseSignature;
    }

    // Avoid immediately repeating the exact same pattern when alternatives exist
    const nonRepeating =
      enemy.lastPatternId && pool.length > 1
        ? pool.filter((p) => p.id !== enemy.lastPatternId)
        : pool;

    let totalWeight = 0;
    for (const p of nonRepeating) {
      totalWeight += Math.max(0.05, p.weight ?? 1);
    }
    let roll = this.rng() * totalWeight;
    for (const p of nonRepeating) {
      roll -= Math.max(0.05, p.weight ?? 1);
      if (roll <= 0) {
        return p;
      }
    }
    return nonRepeating[nonRepeating.length - 1]!;
  }

  private executePattern(
    enemy: EnemyEntity,
    pattern: EnemyAttackPattern,
    projectilePool: ProjectilePool,
    events: EnemyStepEvents,
  ): void {
    enemy.lastPatternId = pattern.id;
    enemy.executedPatternIds.push(pattern.id);
    enemy.patternCooldowns.set(pattern.id, pattern.cooldownMs);

    // TaiXu WuXing Lord & Chaos Sovereign periodically rotate WuXing elemental shield during P2/P3
    if ((isTribulationBoss(enemy) || isChaosSovereignBoss(enemy)) && enemy.phase2Triggered) {
      enemy.phase2PatternCounter += 1;
      if (enemy.phase2PatternCounter % 2 === 0 && enemy.shieldHp > 0) {
        enemy.rotateWuXingShield();
        enemy.shieldRotationTimerMs = 0;
      }
    }

    if (pattern.patternType === "dash_charge") {
      const dashSpeed = pattern.dashSpeedPxPerSec ?? 320;
      const dashDurationMs = pattern.dashDurationMs ?? 550;
      enemy.dashVx = Math.cos(enemy.lockedAimAngleRad) * dashSpeed;
      enemy.dashVy = Math.sin(enemy.lockedAimAngleRad) * dashSpeed;
      enemy.aiState = "DASH";
      enemy.stateTimerMs = dashDurationMs;
      return;
    }

    if (pattern.patternType === "hazard_zone") {
      const target = enemy.hazardZoneTargetPos ?? { x: enemy.x, y: enemy.y };
      const scaledDmg = Math.max(1, Math.round(1 * enemy.damageMultiplier));
      const isThunderPattern =
        isTribulationBoss(enemy) ||
        isChaosSovereignBoss(enemy) ||
        pattern.id.includes("thunder") ||
        pattern.id.includes("tribulation") ||
        pattern.id.includes("lightning");

      if (isThunderPattern) {
        const strikeElement: WuXingElement =
          enemy.shieldElement ?? (enemy.element !== "none" ? enemy.element : "metal");
        events.thunderStrikesSpawned.push({
          enemy,
          x: target.x,
          y: target.y,
          radiusPx: 42,
          delayMs: 850,
          damage: scaledDmg,
          element: strikeElement,
        });
        if (isChaosSovereignBoss(enemy)) {
          // Chaos Sovereign also leaves a WuXing calamity zone in P2 and spawns a 3-point celestial thunder array in P2/P3
          if (enemy.phase2Triggered) {
            events.hazardZonesSpawned.push({
              enemy,
              x: target.x,
              y: target.y,
              radiusPx: 44,
              durationMs: 3800,
              damage: scaledDmg,
              element: strikeElement,
            });
            const offsets = enemy.phase3Triggered
              ? [
                  { dx: -64, dy: 28 },
                  { dx: 64, dy: -28 },
                  { dx: 0, dy: -62 },
                ]
              : [
                  { dx: -58, dy: 24 },
                  { dx: 58, dy: -24 },
                ];
            for (const offset of offsets) {
              events.thunderStrikesSpawned.push({
                enemy,
                x: target.x + offset.dx,
                y: target.y + offset.dy,
                radiusPx: 38,
                delayMs: 960,
                damage: scaledDmg,
                element: strikeElement,
              });
            }
          }
        } else if (enemy.phase2Triggered) {
          // Phase 2 summons 2 additional flanking thunder tribulation strikes
          for (const offset of [
            { dx: -56, dy: 22 },
            { dx: 56, dy: -22 },
          ]) {
            events.thunderStrikesSpawned.push({
              enemy,
              x: target.x + offset.dx,
              y: target.y + offset.dy,
              radiusPx: 38,
              delayMs: 980,
              damage: scaledDmg,
              element: strikeElement,
            });
          }
        }
      } else {
        const isSnare = isFloodDragonBoss(enemy) || pattern.id.includes("vine") || pattern.id.includes("mire");
        events.hazardZonesSpawned.push({
          enemy,
          x: target.x,
          y: target.y,
          radiusPx: isSnare ? 46 : 38,
          durationMs: isSnare ? 4200 : 3600,
          damage: scaledDmg,
          element: enemy.element,
          snareSlowMultiplier: isSnare ? 0.62 : undefined,
        });
      }
      enemy.hazardZoneTargetPos = null;
      this.enterRecovery(enemy, pattern);
      return;
    }

    if (pattern.patternType === "summon") {
      if (pattern.summonEnemyId) {
        events.summons.push({
          summoner: enemy,
          enemyId: pattern.summonEnemyId,
          count: pattern.summonCount ?? 2,
        });
      }
      // Support summoners also refresh/grant elemental shield on a nearby ally
      if (enemy.config.role === "support") {
        const ally = this.enemies.find(
          (other) =>
            other.alive &&
            other.id !== enemy.id &&
            !other.isMimicDisguised &&
            (other.maxShieldHp === 0 || other.shieldHp < other.maxShieldHp),
        );
        if (ally && ally.refreshElementalShield(enemy.shieldElement ?? "wood", 25)) {
          events.shieldRefreshes.push({ caster: enemy, target: ally });
        }
      }
      this.enterRecovery(enemy, pattern);
      return;
    }

    if (pattern.patternType === "spiral") {
      enemy.spiralBaseAngleRad = enemy.lockedAimAngleRad;
    }

    const burstCount = pattern.burstCount ?? 1;
    enemy.burstShotIndex = 0;
    this.firePatternVolley(enemy, pattern, projectilePool, 0);

    if (burstCount > 1) {
      enemy.aiState = "BURST";
      enemy.burstRemaining = burstCount - 1;
      enemy.burstTimerMs = pattern.burstIntervalMs ?? 160;
    } else {
      this.enterRecovery(enemy, pattern);
    }
  }

  private enterRecovery(enemy: EnemyEntity, pattern: EnemyAttackPattern): void {
    // For multi-pattern bosses, global attack pacing is driven primarily by recoveryWindowMs
    // while each pattern enforces its own cooldown in `patternCooldowns`.
    enemy.attackCooldownMs = enemy.config.isBoss ? 150 : pattern.cooldownMs;
    enemy.activePattern = null;
    enemy.telegraphTotalMs = 0;
    if (pattern.recoveryWindowMs > 0) {
      enemy.aiState = "RECOVERY";
      // Chaos Sovereign strictly enforces a fair 900~1400ms attack output window between moves
      enemy.stateTimerMs = isChaosSovereignBoss(enemy)
        ? Math.max(900, Math.min(1400, pattern.recoveryWindowMs))
        : pattern.recoveryWindowMs;
    } else {
      enemy.aiState = "MOVE";
      enemy.stateTimerMs = 0;
    }
  }

  private fireRadialRing(
    enemy: EnemyEntity,
    pattern: EnemyAttackPattern,
    projectilePool: ProjectilePool,
    burstIndex: number,
  ): void {
    if (!pattern.projectileId) return;
    const projCfg = this.projectileConfigs.get(pattern.projectileId);
    if (!projCfg) return;

    const bulletCount = Math.max(1, pattern.bulletCount ?? 8);
    const spawnDist = Math.max(enemy.halfW, enemy.halfH) + 4;
    const phaseOffset = burstIndex % 2 === 1 ? Math.PI / bulletCount : 0;
    const scaledDamage =
      enemy.damageMultiplier !== 1
        ? Math.max(1, Math.round(projCfg.damage * enemy.damageMultiplier))
        : undefined;
    const scaledSpeed =
      enemy.bulletSpeedMultiplier !== 1
        ? projCfg.speedPxPerSec * enemy.bulletSpeedMultiplier
        : undefined;

    for (let i = 0; i < bulletCount; i++) {
      const angle = enemy.lockedAimAngleRad + phaseOffset + (i / bulletCount) * Math.PI * 2;
      projectilePool.acquire({
        config: projCfg,
        ownerId: enemy.id,
        x: enemy.x + Math.cos(angle) * spawnDist,
        y: enemy.y + Math.sin(angle) * spawnDist,
        angleRad: angle,
        speedOverride: scaledSpeed,
        damageOverride: scaledDamage,
      });
    }

    // Chaos Sovereign P3 "Annihilation Cataclysm" layers a slower counter-phased inner ring with fair dodge gaps
    if (isChaosSovereignBoss(enemy) && enemy.phase3Triggered) {
      const innerCount = Math.max(6, Math.floor(bulletCount * 0.6));
      const innerPhase = Math.PI / innerCount;
      const innerSpeed = (scaledSpeed ?? projCfg.speedPxPerSec) * 0.72;
      for (let i = 0; i < innerCount; i++) {
        const angle = enemy.lockedAimAngleRad + innerPhase + (i / innerCount) * Math.PI * 2;
        projectilePool.acquire({
          config: projCfg,
          ownerId: enemy.id,
          x: enemy.x + Math.cos(angle) * spawnDist,
          y: enemy.y + Math.sin(angle) * spawnDist,
          angleRad: angle,
          speedOverride: innerSpeed,
          damageOverride: scaledDamage,
        });
      }
    }
  }

  private firePatternVolley(
    enemy: EnemyEntity,
    pattern: EnemyAttackPattern,
    projectilePool: ProjectilePool,
    burstIndex: number,
  ): void {
    if (!pattern.projectileId) {
      return;
    }
    const projCfg = this.projectileConfigs.get(pattern.projectileId);
    if (!projCfg) {
      return;
    }

    if (pattern.patternType === "radial_ring") {
      this.fireRadialRing(enemy, pattern, projectilePool, burstIndex);
      return;
    }

    const scaledDamage =
      enemy.damageMultiplier !== 1
        ? Math.max(1, Math.round(projCfg.damage * enemy.damageMultiplier))
        : undefined;
    const scaledSpeed =
      enemy.bulletSpeedMultiplier !== 1
        ? projCfg.speedPxPerSec * enemy.bulletSpeedMultiplier
        : undefined;

    if (pattern.patternType === "spiral") {
      const bulletCount = Math.max(2, pattern.bulletCount ?? 4);
      const spawnDist = Math.max(enemy.halfW, enemy.halfH) + 4;
      const twist = burstIndex * (Math.PI / 6);
      for (let i = 0; i < bulletCount; i++) {
        const angle = enemy.spiralBaseAngleRad + twist + (i / bulletCount) * Math.PI * 2;
        projectilePool.acquire({
          config: projCfg,
          ownerId: enemy.id,
          x: enemy.x + Math.cos(angle) * spawnDist,
          y: enemy.y + Math.sin(angle) * spawnDist,
          angleRad: angle,
          speedOverride: scaledSpeed,
          damageOverride: scaledDamage,
        });
      }
      // Chaos Sovereign P1+ emits counter-rotating dual spiral arms ("混沌初开双弹幕")
      if (isChaosSovereignBoss(enemy)) {
        const reverseCount = Math.max(2, Math.floor(bulletCount / 2));
        const reverseSpeed = (scaledSpeed ?? projCfg.speedPxPerSec) * 0.85;
        for (let i = 0; i < reverseCount; i++) {
          const revAngle =
            enemy.spiralBaseAngleRad -
            twist +
            Math.PI / reverseCount +
            (i / reverseCount) * Math.PI * 2;
          projectilePool.acquire({
            config: projCfg,
            ownerId: enemy.id,
            x: enemy.x + Math.cos(revAngle) * spawnDist,
            y: enemy.y + Math.sin(revAngle) * spawnDist,
            angleRad: revAngle,
            speedOverride: reverseSpeed,
            damageOverride: scaledDamage,
          });
        }
      }
      return;
    }

    const bulletCount = Math.max(1, pattern.bulletCount ?? 1);
    const spreadRad = ((pattern.spreadDeg ?? 0) * Math.PI) / 180;
    const spawnDist = Math.max(enemy.halfW, enemy.halfH) + 3;

    // Cross-weave angular alternation for multi-burst fans (e.g. Boss flame_wood_cross_volley)
    const crossShift =
      pattern.patternType === "fan_spread" && (pattern.burstCount ?? 1) > 1 && bulletCount > 1
        ? (burstIndex % 2 === 1 ? 1 : -1) * (spreadRad / (bulletCount * 2.2))
        : 0;

    for (let i = 0; i < bulletCount; i++) {
      const t = bulletCount === 1 ? 0 : i / (bulletCount - 1) - 0.5;
      const angle = enemy.lockedAimAngleRad + t * spreadRad + crossShift;
      projectilePool.acquire({
        config: projCfg,
        ownerId: enemy.id,
        x: enemy.x + Math.cos(angle) * spawnDist,
        y: enemy.y + Math.sin(angle) * spawnDist,
        angleRad: angle,
        speedOverride: scaledSpeed,
        damageOverride: scaledDamage,
      });
    }
  }
}

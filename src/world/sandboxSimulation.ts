import { PALETTE, TILE_SIZE, WUXING_PALETTE } from "../engine/constants.js";
import type { InputSnapshot } from "../engine/input.js";
import type { CameraTransform, IRenderer } from "../engine/renderer/IRenderer.js";
import type {
  CharacterConfig,
  ElementReactionConfig,
  EnemyConfig,
  ProjectileConfig,
  ReactionModifierConfig,
  ReadonlyHudSnapshot,
  RoomTemplateConfig,
  SpriteManifestConfig,
  Vec2,
  WeaponConfig,
} from "../engine/types/schemas.js";
import { BlankSystem } from "../systems/blankSystem.js";
import { DamagePipeline } from "../systems/damagePipeline.js";
import { DodgeRollMachine } from "../systems/dodgeRoll.js";
import {
  ElementReactionEngine,
  type ActiveHazardZone,
  type CounterRelation,
  type TriggeredReactionOutput,
} from "../systems/elementReactionSystem.js";
import { EnemySystem, type EnemyEntity } from "../systems/enemySystem.js";
import { GameFeelSystem } from "../systems/gameFeel.js";
import { ProjectilePool } from "../systems/projectilePool.js";
import {
  TableSystem,
  circleIntersectsRect,
  getTableRect,
} from "../systems/tableSystem.js";
import { computeWeaponTransform } from "../systems/weaponMath.js";
import { WeaponSystem, type RngFn } from "../systems/weaponSystem.js";
import { RoomWorld } from "./room.js";
import {
  SANDBOX_CHARACTER,
  SANDBOX_ELEMENT_REACTIONS,
  SANDBOX_ENEMIES,
  SANDBOX_PROJECTILES,
  SANDBOX_ROOM,
  SANDBOX_SPRITE_MANIFESTS,
  SANDBOX_WEAPONS,
} from "./sandboxData.js";

export interface SandboxSimulationConfig {
  character?: CharacterConfig;
  weapons?: readonly WeaponConfig[];
  projectiles?: readonly ProjectileConfig[];
  enemies?: readonly EnemyConfig[];
  room?: RoomTemplateConfig;
  spriteManifests?: readonly SpriteManifestConfig[];
  elementReactions?: ElementReactionConfig;
  reactionModifiers?: readonly ReactionModifierConfig[];
  projectilePoolCapacity?: number;
  rng?: RngFn;
}

export interface PlayerRuntimeState {
  x: number;
  y: number;
  halfHearts: number;
  maxHalfHearts: number;
  armor: number;
  hurtInvulnMs: number;
  hitFlashMs: number;
  facingAngleRad: number;
  lastMoveDir: Vec2;
  lastSafePos: Vec2;
  recoilVx: number;
  recoilVy: number;
  dead: boolean;
}

export interface ElementReactionEventRecord {
  tick: number;
  targetId: string;
  reactionId: string;
  name: string;
  effectType: TriggeredReactionOutput["effectType"];
  x: number;
  y: number;
  damage: number;
}

export function formatShieldBreakBanner(
  attackElement: ProjectileConfig["element"],
  shieldElement: ProjectileConfig["element"] | null | undefined,
  shieldRelation: CounterRelation | null,
): string {
  const shieldLabel = shieldElement ? WUXING_PALETTE[shieldElement].label : "";
  if (shieldRelation === "counter" && shieldElement && shieldElement !== "none") {
    return `克制破盾! (${WUXING_PALETTE[attackElement].label}克${shieldLabel})`;
  }
  return shieldLabel ? `破盾! (${shieldLabel}护盾击碎)` : "破盾!";
}

/**
 * Deterministic, DOM-free single-room WuXing Xianxia combat sandbox simulation.
 * Runs identically in browser 60Hz loop and Node/Vitest automated tests.
 */
export class CombatSandboxSimulation {
  public readonly characterConfig: CharacterConfig;
  public readonly spriteManifests: readonly SpriteManifestConfig[];
  public readonly projectileMap: ReadonlyMap<string, ProjectileConfig>;
  public readonly enemyConfigMap: ReadonlyMap<string, EnemyConfig>;

  public readonly room: RoomWorld;
  public readonly player: PlayerRuntimeState;
  public readonly dodgeRoll: DodgeRollMachine;
  public readonly weaponSystem: WeaponSystem;
  public readonly blankSystem: BlankSystem;
  public readonly tableSystem: TableSystem;
  public readonly enemySystem: EnemySystem;
  public readonly projectilePool: ProjectilePool;
  public readonly gameFeel: GameFeelSystem;
  public readonly damagePipeline: DamagePipeline;
  public readonly elementEngine: ElementReactionEngine;

  public readonly activeHazardZones: ActiveHazardZone[] = [];
  public readonly reactionEvents: ElementReactionEventRecord[] = [];

  private readonly reactionModifiers: readonly ReactionModifierConfig[];
  private readonly rng: RngFn;
  private tickCounter = 0;
  private nextZoneId = 1;
  private aimWorldPos: Vec2 = { x: 240, y: 192 };
  private lastReactionLabel: string | null = null;
  private lastReactionBannerMs = 0;

  constructor(options?: SandboxSimulationConfig) {
    this.characterConfig = options?.character ?? SANDBOX_CHARACTER;
    const weapons = options?.weapons ?? SANDBOX_WEAPONS;
    const projectiles = options?.projectiles ?? SANDBOX_PROJECTILES;
    const enemies = options?.enemies ?? SANDBOX_ENEMIES;
    const roomTemplate = options?.room ?? SANDBOX_ROOM;
    this.spriteManifests = options?.spriteManifests ?? SANDBOX_SPRITE_MANIFESTS;
    this.reactionModifiers = options?.reactionModifiers ?? [];
    this.rng = options?.rng ?? Math.random;

    const projMap = new Map<string, ProjectileConfig>();
    for (const p of projectiles) {
      projMap.set(p.id, p);
    }
    this.projectileMap = projMap;

    const enemyMap = new Map<string, EnemyConfig>();
    for (const e of enemies) {
      enemyMap.set(e.id, e);
    }
    this.enemyConfigMap = enemyMap;

    this.room = new RoomWorld(roomTemplate);
    this.dodgeRoll = new DodgeRollMachine(this.characterConfig.dodgeRoll);
    this.weaponSystem = new WeaponSystem(weapons, this.projectileMap, this.rng);
    this.blankSystem = new BlankSystem(
      this.characterConfig.stats.startingBlanks,
      this.characterConfig.stats.minBlanksPerFloor,
    );
    this.tableSystem = new TableSystem(32);
    this.enemySystem = new EnemySystem(this.projectileMap);
    this.projectilePool = new ProjectilePool(options?.projectilePoolCapacity ?? 512);
    this.gameFeel = new GameFeelSystem();
    this.damagePipeline = new DamagePipeline();
    this.elementEngine = new ElementReactionEngine(
      options?.elementReactions ?? SANDBOX_ELEMENT_REACTIONS,
    );

    const spawnX = 3 * this.room.tileSize + this.room.tileSize / 2;
    const spawnY = 7 * this.room.tileSize + this.room.tileSize / 2;

    this.player = {
      x: spawnX,
      y: spawnY,
      halfHearts: this.characterConfig.stats.maxHalfHearts,
      maxHalfHearts: this.characterConfig.stats.maxHalfHearts,
      armor: this.characterConfig.stats.startingArmor,
      hurtInvulnMs: 0,
      hitFlashMs: 0,
      facingAngleRad: 0,
      lastMoveDir: { x: 1, y: 0 },
      lastSafePos: { x: spawnX, y: spawnY },
      recoilVx: 0,
      recoilVy: 0,
      dead: false,
    };

    this.populateRoomEntities();
  }

  public get tick(): number {
    return this.tickCounter;
  }

  public registerSprites(renderer: IRenderer): void {
    for (const manifest of this.spriteManifests) {
      renderer.registerSpriteManifest(manifest);
    }
  }

  public reset(): void {
    const spawnX = 3 * this.room.tileSize + this.room.tileSize / 2;
    const spawnY = 7 * this.room.tileSize + this.room.tileSize / 2;

    this.player.x = spawnX;
    this.player.y = spawnY;
    this.player.halfHearts = this.characterConfig.stats.maxHalfHearts;
    this.player.maxHalfHearts = this.characterConfig.stats.maxHalfHearts;
    this.player.armor = this.characterConfig.stats.startingArmor;
    this.player.hurtInvulnMs = 0;
    this.player.hitFlashMs = 0;
    this.player.facingAngleRad = 0;
    this.player.lastMoveDir = { x: 1, y: 0 };
    this.player.lastSafePos = { x: spawnX, y: spawnY };
    this.player.recoilVx = 0;
    this.player.recoilVy = 0;
    this.player.dead = false;

    this.activeHazardZones.length = 0;
    this.reactionEvents.length = 0;
    this.lastReactionLabel = null;
    this.lastReactionBannerMs = 0;

    this.dodgeRoll.reset();
    this.weaponSystem.refillAllAmmo();
    this.weaponSystem.switchToSlot(0);
    this.blankSystem.refillForNewFloor();
    this.projectilePool.clearAll();
    this.gameFeel.clear();
    this.populateRoomEntities();
  }

  public step(dtSec: number, input: InputSnapshot): void {
    const dtMs = dtSec * 1000;
    this.tickCounter += 1;
    this.aimWorldPos = { x: input.aimWorldX, y: input.aimWorldY };

    if (input.resetPressed) {
      this.reset();
      return;
    }

    this.gameFeel.step(dtSec);
    if (this.lastReactionBannerMs > 0) {
      this.lastReactionBannerMs = Math.max(0, this.lastReactionBannerMs - dtMs);
      if (this.lastReactionBannerMs <= 0) {
        this.lastReactionLabel = null;
      }
    }

    if (this.gameFeel.consumeHitstop(dtMs)) {
      return;
    }

    if (this.player.dead) {
      return;
    }

    if (this.player.hurtInvulnMs > 0) {
      this.player.hurtInvulnMs = Math.max(0, this.player.hurtInvulnMs - dtMs);
    }
    if (this.player.hitFlashMs > 0) {
      this.player.hitFlashMs = Math.max(0, this.player.hitFlashMs - dtMs);
    }

    // Weapon switching
    if (input.weaponSlotPressed !== null) {
      this.weaponSystem.switchToSlot(input.weaponSlotPressed);
    } else if (input.weaponWheelDelta !== 0) {
      this.weaponSystem.switchByDelta(input.weaponWheelDelta > 0 ? 1 : -1);
    }

    // Manual reload (not allowed while rolling)
    if (input.reloadPressed && !this.dodgeRoll.isRolling) {
      this.weaponSystem.tryStartReload();
    }

    // Blank trigger (allowed anytime, even mid-roll or mid-reload)
    if (input.blankPressed) {
      const res = this.blankSystem.trigger({
        originX: this.player.x,
        originY: this.player.y,
        projectilePool: this.projectilePool,
        enemies: this.enemySystem.allEnemies,
        secretWallHost: this.room,
        consumeBlank: true,
        canOpenSecret: true,
      });
      if (res.triggered) {
        this.gameFeel.spawnShockwave(this.player.x, this.player.y, 260, "#38BDF8", 280);
        this.gameFeel.triggerDirectionalShake(0, 1, 5, 140);
      }
    }

    // Stone table / talisman screen flip interaction (E)
    if (input.interactPressed && !this.dodgeRoll.isRolling) {
      const flip = this.tableSystem.tryFlipNearest(
        { x: this.player.x, y: this.player.y },
        this.projectilePool,
        this.player.lastMoveDir,
      );
      if (flip.flipped && flip.table) {
        this.gameFeel.spawnShockwave(
          flip.table.x,
          flip.table.y,
          flip.table.flipClearRadiusPx,
          PALETTE.ui.accent,
          160,
        );
        this.gameFeel.spawnDebris(
          flip.table.x,
          flip.table.y,
          0,
          -1,
          PALETTE.actor.table,
          5,
          this.rng,
        );
        this.gameFeel.triggerDirectionalShake(0, 1, 2.5, 80);
      }
    }

    // Normalize WASD movement
    let moveDirX = input.moveX;
    let moveDirY = input.moveY;
    const moveLen = Math.hypot(moveDirX, moveDirY);
    if (moveLen > 0) {
      moveDirX /= moveLen;
      moveDirY /= moveLen;
      this.player.lastMoveDir = { x: moveDirX, y: moveDirY };
    }

    const aimDx = this.aimWorldPos.x - this.player.x;
    const aimDy = this.aimWorldPos.y - this.player.y;
    const aimAngle =
      Math.hypot(aimDx, aimDy) > 1e-4
        ? Math.atan2(aimDy, aimDx)
        : this.player.facingAngleRad;
    this.player.facingAngleRad = aimAngle;

    // Dodge roll trigger (Space / Right Click)
    if (input.rollPressed) {
      const rollDirX = moveLen > 0 ? moveDirX : Math.cos(aimAngle);
      const rollDirY = moveLen > 0 ? moveDirY : Math.sin(aimAngle);
      if (this.dodgeRoll.tryStart(rollDirX, rollDirY)) {
        this.weaponSystem.cancelReload();
      }
    }

    // Step dodge roll, weapons, tables, and hazard zones
    this.dodgeRoll.step(dtMs);
    this.weaponSystem.step(dtMs);
    this.tableSystem.step(dtMs);
    this.stepHazardZones(dtMs);

    // Compute player displacement
    const baseSpeed = this.characterConfig.stats.moveSpeedPxPerSec;
    let vx = 0;
    let vy = 0;
    if (this.dodgeRoll.isRolling) {
      const mult = this.dodgeRoll.getSpeedMultiplier();
      vx = this.dodgeRoll.direction.x * baseSpeed * mult;
      vy = this.dodgeRoll.direction.y * baseSpeed * mult;
    } else {
      vx = moveDirX * baseSpeed;
      vy = moveDirY * baseSpeed;
    }

    vx += this.player.recoilVx;
    vy += this.player.recoilVy;
    const recoilDecay = Math.exp(-14 * dtSec);
    this.player.recoilVx *= recoilDecay;
    this.player.recoilVy *= recoilDecay;
    if (Math.hypot(this.player.recoilVx, this.player.recoilVy) < 3) {
      this.player.recoilVx = 0;
      this.player.recoilVy = 0;
    }

    const halfW = this.characterConfig.hitbox.widthPx / 2;
    const halfH = this.characterConfig.hitbox.heightPx / 2;
    const tableBlockers = this.tableSystem.getMovementBlockers(this.dodgeRoll.isAirborne);

    const moved = this.room.resolveActorMove(
      this.player.x,
      this.player.y,
      vx * dtSec,
      vy * dtSec,
      halfW,
      halfH,
      tableBlockers,
      false,
    );
    this.player.x = moved.x;
    this.player.y = moved.y;

    // Safe floor tracking & abyss pit fall handling
    if (!this.dodgeRoll.isAirborne) {
      if (this.room.isOverPit(this.player.x, this.player.y)) {
        this.handlePlayerPitFall();
      } else if (this.room.isCompletelySafeFloor(this.player.x, this.player.y, halfW, halfH)) {
        this.player.lastSafePos = { x: this.player.x, y: this.player.y };
      }
    }

    // Separated artifact transform & firing
    const activeSlot = this.weaponSystem.activeSlot;
    const wpnTransform = computeWeaponTransform(
      { x: this.player.x, y: this.player.y },
      this.characterConfig.weaponMountOffset,
      activeSlot.config,
      this.aimWorldPos,
      activeSlot.recoilKickPx,
    );

    const shot = this.weaponSystem.tryFire(wpnTransform.aimAngleRad, {
      fireHeld: input.fireHeld,
      firePressed: input.firePressed,
      allowedToShoot: this.dodgeRoll.canShoot,
    });

    if (shot.fired && shot.projectileConfig) {
      const muzzle = computeWeaponTransform(
        { x: this.player.x, y: this.player.y },
        this.characterConfig.weaponMountOffset,
        shot.weapon,
        this.aimWorldPos,
        0,
      );

      for (const angleRad of shot.anglesRad) {
        this.projectilePool.acquire({
          config: shot.projectileConfig,
          ownerId: "player",
          x: muzzle.muzzleWorldX,
          y: muzzle.muzzleWorldY,
          angleRad,
        });
      }

      const flashCfg = shot.weapon.muzzleFlash;
      const elemPal = WUXING_PALETTE[shot.weapon.element];
      this.gameFeel.spawnMuzzleFlash(
        muzzle.muzzleWorldX,
        muzzle.muzzleWorldY,
        flashCfg?.durationMs ?? 28,
        flashCfg?.color ?? elemPal.core,
        shot.weapon.archetype === "spread" ? 8 : 6,
        flashCfg?.spriteId,
        muzzle.aimAngleRad,
      );

      if (shot.weapon.shellCasing?.enabled) {
        this.gameFeel.spawnShellCasing(
          muzzle.mountX,
          muzzle.mountY,
          muzzle.aimAngleRad,
          shot.weapon.shellCasing.color ?? elemPal.outline,
          this.rng,
        );
      }

      const knockback = shot.weapon.recoil.knockbackPxPerSec ?? 0;
      if (knockback > 0) {
        this.player.recoilVx -= muzzle.dirX * knockback;
        this.player.recoilVy -= muzzle.dirY * knockback;
      }

      this.gameFeel.triggerDirectionalShake(
        -muzzle.dirX,
        -muzzle.dirY,
        shot.weapon.screenShake.intensityPx,
        shot.weapon.screenShake.durationMs,
      );
    }

    // Step enemies (including WuXing mark/DoT/slow ticking)
    const enemyTableBlockers = this.tableSystem.getMovementBlockers(false);
    this.enemySystem.step(
      dtSec,
      { x: this.player.x, y: this.player.y },
      this.projectilePool,
      {
        moveActor: (ex, ey, dx, dy, ehw, ehh, allowPits) =>
          this.room.resolveActorMove(
            ex,
            ey,
            dx,
            dy,
            ehw,
            ehh,
            enemyTableBlockers,
            !allowPits,
          ),
      },
      this.elementEngine,
    );

    // Step projectiles & resolve collisions + WuXing counter/reaction pipeline
    this.stepProjectiles(dtSec, dtMs);

    // Enemy contact damage check against player
    this.checkEnemyContactDamage();
  }

  public getCameraTransform(): CameraTransform {
    const shake = this.gameFeel.getCameraShakeOffset();
    return {
      x: 0,
      y: 0,
      shakeX: shake.x,
      shakeY: shake.y,
      zoom: 1,
    };
  }

  public getHudSnapshot(): ReadonlyHudSnapshot {
    return {
      tick: this.tickCounter,
      spiritRoot: this.characterConfig.spiritRoot,
      halfHearts: this.player.halfHearts,
      maxHalfHearts: this.player.maxHalfHearts,
      armor: this.player.armor,
      blanks: this.blankSystem.blanks,
      activeWeaponSlot: this.weaponSystem.activeSlotIndex,
      weapons: this.weaponSystem.allSlots.map((slot) => ({
        id: slot.config.id,
        name: slot.config.name,
        element: slot.config.element,
        infiniteAmmo: slot.config.infiniteAmmo,
        magazineAmmo: slot.magazineAmmo,
        magazineSize: slot.config.magazineSize,
        reserveAmmo: slot.reserveAmmo,
        maxReserveAmmo: slot.config.maxReserveAmmo,
      })),
      isReloading: this.weaponSystem.isReloading,
      reloadProgress: this.weaponSystem.reloadProgress,
      dodgeState: this.dodgeRoll.state,
      aliveEnemies: this.enemySystem.aliveCount,
      activeProjectiles: this.projectilePool.activeCount,
      nearFlippableTable:
        this.tableSystem.findNearestFlippable({ x: this.player.x, y: this.player.y }) !== null,
      playerDead: this.player.dead,
      lastReactionLabel: this.lastReactionLabel,
    };
  }

  public render(renderer: IRenderer): void {
    const camera = this.getCameraTransform();
    renderer.beginFrame(PALETTE.background.pit, camera);

    // 1. Background tiles
    this.room.render(renderer);

    // 2. Floor decals (settled casings + active elemental hazard zones like lava_zone)
    this.gameFeel.renderFloorLayer(renderer);
    this.renderHazardZones(renderer);

    // 3. Flippable stone tables / talisman screens
    this.renderTables(renderer);

    // 4. Enemies + sniper red laser telegraph + WuXing shield + element mark diamond
    this.renderEnemies(renderer);

    // 5. Player + separated 360-degree rotating artifact layer
    this.renderPlayer(renderer);

    // 6. High-contrast projectiles (WuXing player vs warm-bordered enemy)
    const projFrame = Math.floor(this.tickCounter / 5) % 2;
    this.projectilePool.forEachActive((proj) => {
      renderer.drawProjectile({
        x: proj.x,
        y: proj.y,
        radiusPx: proj.radiusPx,
        faction: proj.faction,
        element: proj.config.element,
        coreColor: proj.config.coreColor,
        outlineColor: proj.config.outlineColor,
        spriteId: proj.config.spriteId,
        rotationRad: Math.atan2(proj.vy, proj.vx),
        frameIndex: projFrame,
      });
    });

    // 7. Combat feel overlay (muzzle flash, sparks, shockwaves)
    this.gameFeel.renderOverlayLayer(renderer);

    // 8. Minimal Canvas debug HUD overlay (does not touch src/ui/)
    this.renderDebugHud(renderer);

    renderer.endFrame();
  }

  private populateRoomEntities(): void {
    this.tableSystem.loadFromProps(this.room.template.props, this.room.tileSize);
    this.enemySystem.clear();

    let spawnIdx = 0;
    for (const wave of this.room.template.waves) {
      if (wave.trigger !== "on_enter") continue;
      for (const spawn of wave.spawns) {
        const cfg = this.enemyConfigMap.get(spawn.enemyId);
        if (!cfg) continue;
        const wx = spawn.tileX * this.room.tileSize + this.room.tileSize / 2;
        const wy = spawn.tileY * this.room.tileSize + this.room.tileSize / 2;
        this.enemySystem.spawn(`${spawn.enemyId}_${spawnIdx++}`, cfg, wx, wy);
      }
    }
  }

  private stepHazardZones(dtMs: number): void {
    for (let i = this.activeHazardZones.length - 1; i >= 0; i--) {
      const zone = this.activeHazardZones[i]!;
      zone.remainingMs -= dtMs;
      zone.tickAccumulatorMs += dtMs;

      while (zone.tickAccumulatorMs >= zone.tickIntervalMs) {
        zone.tickAccumulatorMs -= zone.tickIntervalMs;
        for (const enemy of this.enemySystem.allEnemies) {
          if (!enemy.alive) continue;
          const dist = Math.hypot(enemy.x - zone.x, enemy.y - zone.y);
          if (dist <= zone.radiusPx + Math.max(enemy.halfW, enemy.halfH)) {
            enemy.takeDamage(zone.damagePerTick);
          }
        }
      }

      if (zone.remainingMs <= 0) {
        this.activeHazardZones.splice(i, 1);
      }
    }
  }

  private stepProjectiles(dtSec: number, dtMs: number): void {
    const active = this.projectilePool.getActiveList();
    const playerHalfW = this.characterConfig.hitbox.widthPx / 2;
    const playerHalfH = this.characterConfig.hitbox.heightPx / 2;
    const playerRect = {
      x: this.player.x - playerHalfW,
      y: this.player.y - playerHalfH,
      width: playerHalfW * 2,
      height: playerHalfH * 2,
    };

    for (const p of active) {
      if (!p.active) continue;

      p.remainingLifeMs -= dtMs;
      if (p.remainingLifeMs <= 0) {
        this.projectilePool.release(p);
        continue;
      }

      const prevX = p.x;
      const prevY = p.y;
      const nextX = prevX + p.vx * dtSec;
      const nextY = prevY + p.vy * dtSec;

      // Wall collision (with bounce support)
      if (this.room.circleHitsWall(nextX, nextY, p.radiusPx)) {
        if (p.remainingBounces > 0) {
          p.remainingBounces -= 1;
          const hitX = this.room.circleHitsWall(nextX, prevY, p.radiusPx);
          const hitY = this.room.circleHitsWall(prevX, nextY, p.radiusPx);
          if (hitX) p.vx = -p.vx;
          if (hitY) p.vy = -p.vy;
          if (!hitX && !hitY) {
            p.vx = -p.vx;
            p.vy = -p.vy;
          }
          this.gameFeel.spawnDebris(prevX, prevY, -p.vx, -p.vy, p.config.outlineColor, 3, this.rng);
        } else {
          this.gameFeel.spawnDebris(prevX, prevY, -p.vx, -p.vy, p.config.outlineColor, 4, this.rng);
          this.projectilePool.release(p);
        }
        continue;
      }

      p.x = nextX;
      p.y = nextY;

      // Flipped table cover collision
      const tableHit = this.tableSystem.resolveProjectileHit(p, this.projectilePool);
      if (tableHit.hitTable) {
        this.gameFeel.spawnDebris(
          p.x,
          p.y,
          -p.vx,
          -p.vy,
          PALETTE.actor.table,
          tableHit.destroyedTable ? 10 : 4,
          this.rng,
        );
        if (tableHit.destroyedTable) {
          this.gameFeel.triggerDirectionalShake(0, 1, 3, 90);
        }
        if (tableHit.blockedProjectile || !p.active) {
          continue;
        }
      }

      // Actor hit resolution
      if (p.faction === "player") {
        this.resolvePlayerProjectileVsEnemies(p);
      } else if (p.faction === "enemy") {
        if (
          !this.dodgeRoll.isInvulnerable &&
          this.player.hurtInvulnMs <= 0 &&
          circleIntersectsRect(p.x, p.y, p.radiusPx, playerRect)
        ) {
          const res = this.damagePipeline.resolve({
            sourceType: "projectile",
            sourceFaction: p.faction,
            targetId: "player",
            targetKind: "player",
            baseDamage: p.damage,
            projectile: p.config,
          });
          this.projectilePool.release(p);
          if (!res.cancelled && res.finalDamage > 0) {
            this.applyPlayerDamage(Math.max(1, Math.round(res.finalDamage)));
          }
        }
      }
    }
  }

  private resolvePlayerProjectileVsEnemies(
    p: ReturnType<ProjectilePool["getActiveList"]>[number],
  ): void {
    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive || !p.active) continue;
      if (p.hitEntityIds.has(enemy.id)) continue;

      const enemyRect = {
        x: enemy.x - enemy.halfW,
        y: enemy.y - enemy.halfH,
        width: enemy.halfW * 2,
        height: enemy.halfH * 2,
      };
      if (!circleIntersectsRect(p.x, p.y, p.radiusPx, enemyRect)) {
        continue;
      }

      p.hitEntityIds.add(enemy.id);

      const pipelineRes = this.damagePipeline.resolve({
        sourceType: "projectile",
        sourceFaction: p.faction,
        targetId: enemy.id,
        targetKind: "enemy",
        baseDamage: p.damage,
        projectile: p.config,
      });

      if (!pipelineRes.cancelled && pipelineRes.finalDamage > 0) {
        const shieldCfg = enemy.config.elementalShield;
        const elemDamage = this.elementEngine.computeElementalDamage({
          baseDamage: pipelineRes.finalDamage,
          attackElement: p.config.element,
          targetElement: enemy.element,
          attackerBonuses: this.characterConfig.elementalBonuses,
          shield:
            shieldCfg && enemy.shieldHp > 0
              ? {
                  element: shieldCfg.element,
                  currentHp: enemy.shieldHp,
                  counterBreakMultiplier: shieldCfg.counterBreakMultiplier,
                  staggerOnBreakMs: shieldCfg.staggerOnBreakMs,
                }
              : null,
        });

        // Apply shield absorption & break stagger
        if (elemDamage.shieldDamage > 0) {
          enemy.shieldHp = elemDamage.remainingShieldHp;
          enemy.hitFlashMs = 42;
          if (elemDamage.shieldBroken) {
            enemy.shieldRegenTimerMs = 0;
            enemy.interruptAttack(elemDamage.staggerOnBreakMs);
            this.gameFeel.triggerHitstop(30);
            this.gameFeel.spawnShockwave(
              enemy.x,
              enemy.y,
              44,
              WUXING_PALETTE[p.config.element].outline,
              180,
            );
            this.setReactionBanner(
              formatShieldBreakBanner(
                p.config.element,
                shieldCfg?.element ?? null,
                elemDamage.shieldRelation,
              ),
            );
          }
        }

        // Apply body damage + knockback
        const vLen = Math.hypot(p.vx, p.vy) || 1;
        const kb = p.config.knockbackPxPerSec ?? 0;
        let killed = false;
        if (elemDamage.bodyDamage > 0) {
          killed = enemy.takeDamage(
            elemDamage.bodyDamage,
            (p.vx / vLen) * kb,
            (p.vy / vLen) * kb,
          );
        }

        // Process WuXing element mark & dual-element reaction
        if (enemy.alive && p.config.applyElementStatus) {
          const triggerBase =
            elemDamage.bodyDamage > 0 ? elemDamage.bodyDamage : elemDamage.rawDamage;
          const statusRes = this.elementEngine.processElementStatus({
            targetState: enemy.elementState,
            incoming: p.config.applyElementStatus,
            triggerDamage: triggerBase,
            attackerBonuses: this.characterConfig.elementalBonuses,
            reactionModifiers: this.reactionModifiers,
          });

          if (statusRes.action === "reacted" && statusRes.reaction) {
            const reactKilled = this.executeReactionEffect(enemy, statusRes.reaction);
            if (reactKilled) {
              killed = true;
            }
          }
        }

        this.gameFeel.spawnDebris(
          p.x,
          p.y,
          p.vx,
          p.vy,
          killed ? "#F472B6" : p.config.outlineColor,
          killed ? 9 : 4,
          this.rng,
        );

        const activeWeaponHitstop = this.weaponSystem.activeSlot.config.hitstopMs ?? 0;
        if (killed) {
          this.gameFeel.triggerHitstop(Math.max(30, activeWeaponHitstop));
          this.gameFeel.triggerDirectionalShake(p.vx, p.vy, 3.5, 95);
        } else if (activeWeaponHitstop > 0) {
          this.gameFeel.triggerHitstop(activeWeaponHitstop);
        }
      }

      if (p.remainingPierce > 0) {
        p.remainingPierce -= 1;
      } else {
        this.projectilePool.release(p);
        break;
      }
    }
  }

  private executeReactionEffect(
    primaryTarget: EnemyEntity,
    reaction: TriggeredReactionOutput,
  ): boolean {
    let primaryKilled = false;

    this.reactionEvents.push({
      tick: this.tickCounter,
      targetId: primaryTarget.id,
      reactionId: reaction.reactionId,
      name: reaction.name,
      effectType: reaction.effectType,
      x: primaryTarget.x,
      y: primaryTarget.y,
      damage: reaction.reactionDamage,
    });

    this.setReactionBanner(
      `${reaction.name} (${WUXING_PALETTE[reaction.elements[0]].label}+${WUXING_PALETTE[reaction.elements[1]].label})`,
    );

    this.gameFeel.spawnShockwave(
      primaryTarget.x,
      primaryTarget.y,
      Math.max(32, reaction.areaRadiusPx),
      reaction.color,
      240,
    );
    this.gameFeel.spawnSpriteEffect({
      spriteId: reaction.vfxSpriteId,
      animation: "vfx_play",
      x: primaryTarget.x,
      y: primaryTarget.y,
      durationMs: 320,
      frameCount: 4,
      fallbackColor: reaction.color,
      fallbackRadiusPx: Math.max(20, Math.min(36, reaction.areaRadiusPx * 0.5)),
    });
    if (reaction.hitstopMs > 0) {
      this.gameFeel.triggerHitstop(reaction.hitstopMs);
    }

    const targetsInArea = this.enemySystem.allEnemies.filter(
      (e) =>
        e.alive &&
        (e.id === primaryTarget.id ||
          (reaction.areaRadiusPx > 0 &&
            Math.hypot(e.x - primaryTarget.x, e.y - primaryTarget.y) <=
              reaction.areaRadiusPx)),
    );

    if (reaction.effectType === "dot_burn") {
      for (const t of targetsInArea) {
        this.elementEngine.applyDotBurn(t.elementState, reaction);
      }
    } else if (
      reaction.effectType === "slow_pierce" ||
      reaction.effectType === "vapor_burst" ||
      reaction.effectType === "temper_shatter"
    ) {
      for (const t of targetsInArea) {
        this.elementEngine.applySlow(
          t.elementState,
          reaction.slowMultiplier,
          reaction.durationMs,
        );
        const died = t.takeDamage(reaction.reactionDamage);
        if (t.id === primaryTarget.id && died) {
          primaryKilled = true;
        }
      }
    } else if (reaction.effectType === "lava_zone") {
      const tickInterval = Math.max(50, reaction.tickIntervalMs);
      const totalTicks = Math.max(1, Math.floor(reaction.durationMs / tickInterval));
      this.activeHazardZones.push({
        id: `zone_${this.nextZoneId++}`,
        reactionId: reaction.reactionId,
        x: primaryTarget.x,
        y: primaryTarget.y,
        radiusPx: Math.max(24, reaction.areaRadiusPx),
        damagePerTick: reaction.reactionDamage / totalTicks,
        tickIntervalMs: tickInterval,
        tickAccumulatorMs: 0,
        remainingMs: Math.max(500, reaction.durationMs),
        color: reaction.color,
      });
    } else if (reaction.effectType === "root_regen") {
      for (const t of targetsInArea) {
        this.elementEngine.applySlow(t.elementState, reaction.slowMultiplier, reaction.durationMs);
        const died = t.takeDamage(reaction.reactionDamage);
        if (t.id === primaryTarget.id && died) {
          primaryKilled = true;
        }
      }
      if (reaction.healHalfHearts > 0) {
        this.player.halfHearts = Math.min(
          this.player.maxHalfHearts,
          this.player.halfHearts + reaction.healHalfHearts,
        );
      }
    } else if (reaction.effectType === "knockback_armor") {
      for (const t of targetsInArea) {
        const dx = t.x - primaryTarget.x;
        const dy = t.y - primaryTarget.y;
        const dist = Math.hypot(dx, dy);
        const nx = dist > 1e-4 ? dx / dist : Math.cos(this.player.facingAngleRad);
        const ny = dist > 1e-4 ? dy / dist : Math.sin(this.player.facingAngleRad);
        const died = t.takeDamage(
          reaction.reactionDamage,
          nx * reaction.knockbackPxPerSec,
          ny * reaction.knockbackPxPerSec,
        );
        if (t.id === primaryTarget.id && died) {
          primaryKilled = true;
        }
      }
      if (reaction.armorGrantAmount > 0) {
        this.player.armor += reaction.armorGrantAmount;
      }
    }

    return primaryKilled;
  }

  private setReactionBanner(label: string): void {
    this.lastReactionLabel = label;
    this.lastReactionBannerMs = 1800;
  }

  private checkEnemyContactDamage(): void {
    if (this.dodgeRoll.isInvulnerable || this.player.hurtInvulnMs > 0) {
      return;
    }
    const phw = this.characterConfig.hitbox.widthPx / 2;
    const phh = this.characterConfig.hitbox.heightPx / 2;

    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive || enemy.config.stats.contactDamage <= 0) continue;
      const overlapX = Math.abs(this.player.x - enemy.x) < phw + enemy.halfW;
      const overlapY = Math.abs(this.player.y - enemy.y) < phh + enemy.halfH;
      if (overlapX && overlapY) {
        this.applyPlayerDamage(enemy.config.stats.contactDamage);
        return;
      }
    }
  }

  private handlePlayerPitFall(): void {
    this.dodgeRoll.reset();
    this.player.x = this.player.lastSafePos.x;
    this.player.y = this.player.lastSafePos.y;
    this.player.recoilVx = 0;
    this.player.recoilVy = 0;

    if (this.player.hurtInvulnMs <= 0) {
      this.applyPlayerDamage(1);
    }
  }

  public applyPlayerDamage(halfHeartDamage: number): void {
    if (halfHeartDamage <= 0 || this.player.dead) {
      return;
    }

    this.player.hitFlashMs = 80;
    this.player.hurtInvulnMs = 900;
    this.gameFeel.triggerDirectionalShake(0, 1, 5, 130);

    // Armor absorbs hit and triggers passive armor-break Blank (without opening secret walls)
    if (this.player.armor > 0) {
      this.player.armor -= 1;
      this.blankSystem.trigger({
        originX: this.player.x,
        originY: this.player.y,
        projectilePool: this.projectilePool,
        enemies: this.enemySystem.allEnemies,
        consumeBlank: false,
        canOpenSecret: false,
      });
      this.gameFeel.spawnShockwave(this.player.x, this.player.y, 200, PALETTE.ui.armor, 220);
      if (this.characterConfig.stats.armorOnly && this.player.armor <= 0) {
        this.player.dead = true;
      }
      return;
    }

    if (this.characterConfig.stats.armorOnly) {
      this.player.dead = true;
      return;
    }

    this.player.halfHearts = Math.max(0, this.player.halfHearts - halfHeartDamage);
    if (this.player.halfHearts <= 0) {
      this.player.dead = true;
    }
  }

  private renderHazardZones(renderer: IRenderer): void {
    for (const zone of this.activeHazardZones) {
      renderer.drawCircle({
        x: zone.x,
        y: zone.y,
        radius: zone.radiusPx,
        fillColor: zone.color,
        strokeColor: "#FDE047",
        lineWidth: 1,
        alpha: 0.28,
      });
    }
  }

  private renderTables(renderer: IRenderer): void {
    const nearest = this.tableSystem.findNearestFlippable({
      x: this.player.x,
      y: this.player.y,
    });

    for (const table of this.tableSystem.allTables) {
      if (table.state === "DESTROYED") {
        renderer.drawRect({
          x: table.x - 6,
          y: table.y - 3,
          width: 12,
          height: 6,
          fillColor: PALETTE.actor.tableOutline,
          alpha: 0.35,
        });
        continue;
      }

      const rect = getTableRect(table);
      const flash = table.hitFlashMs > 0;

      if (table.state === "INTACT_FLAT") {
        renderer.drawRect({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          fillColor: flash ? "#FFFFFF" : PALETTE.actor.table,
          strokeColor: nearest?.id === table.id ? PALETTE.ui.accent : PALETTE.actor.tableOutline,
          lineWidth: nearest?.id === table.id ? 2 : 1,
        });
        renderer.drawRect({
          x: rect.x + 3,
          y: rect.y + 3,
          width: rect.width - 6,
          height: rect.height - 6,
          strokeColor: PALETTE.actor.tableOutline,
          alpha: 0.5,
        });
      } else {
        const ratio = table.durability / Math.max(1, table.maxDurability);
        const bodyColor = flash
          ? "#FFFFFF"
          : ratio > 0.45
            ? PALETTE.actor.tableFlipped
            : PALETTE.actor.tableDamaged;

        renderer.drawRect({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          fillColor: bodyColor,
          strokeColor: PALETTE.actor.tableOutline,
        });

        const dir = table.flipDirection;
        if (dir === "north") {
          renderer.drawRect({ x: rect.x, y: rect.y, width: rect.width, height: 5, fillColor: "#FDE68A" });
        } else if (dir === "south") {
          renderer.drawRect({ x: rect.x, y: rect.y + rect.height - 5, width: rect.width, height: 5, fillColor: "#FDE68A" });
        } else if (dir === "west") {
          renderer.drawRect({ x: rect.x, y: rect.y, width: 5, height: rect.height, fillColor: "#FDE68A" });
        } else {
          renderer.drawRect({ x: rect.x + rect.width - 5, y: rect.y, width: 5, height: rect.height, fillColor: "#FDE68A" });
        }

        const barW = Math.max(16, rect.width - 4);
        const barX = table.x - barW / 2;
        const barY = rect.y - 5;
        renderer.drawRect({ x: barX, y: barY, width: barW, height: 3, fillColor: "#0F172A" });
        renderer.drawRect({
          x: barX,
          y: barY,
          width: Math.max(1, Math.round(barW * ratio)),
          height: 3,
          fillColor: ratio > 0.4 ? PALETTE.ui.accent : "#EF4444",
        });
      }
    }
  }

  private renderEnemies(renderer: IRenderer): void {
    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive) continue;

      // Sniper red telegraph sight line
      const laser = enemy.getTelegraphLaserLine(480);
      if (laser) {
        const imminent = laser.progress > 0.78;
        renderer.drawLine({
          x1: laser.x1,
          y1: laser.y1,
          x2: laser.x2,
          y2: laser.y2,
          color: imminent ? "#FFF3D6" : PALETTE.enemyProjectile.telegraphLine,
          lineWidth: imminent ? 2 : 1,
          dashed: !imminent,
          alpha: 0.9,
        });
      }

      // Active WuXing elemental shield ring (§5.3)
      if (enemy.shieldHp > 0 && enemy.shieldElement) {
        const shieldColor = WUXING_PALETTE[enemy.shieldElement].mark;
        renderer.drawRing({
          x: enemy.x,
          y: enemy.y,
          radius: Math.max(enemy.halfW, enemy.halfH) + 5,
          strokeColor: shieldColor,
          lineWidth: 2,
          alpha: 0.85,
        });
      }

      const isTelegraphFlash =
        enemy.aiState === "TELEGRAPH" &&
        enemy.activePattern?.telegraphStyle === "flash" &&
        Math.floor(this.tickCounter / 4) % 2 === 0;

      renderer.drawSprite({
        spriteId: enemy.config.spriteId,
        x: enemy.x,
        y: enemy.y,
        flashWhite: enemy.hitFlashMs > 0,
        facingAngleRad: enemy.facingAngleRad,
        outlineOverride:
          enemy.aiState === "STUNNED"
            ? "#38BDF8"
            : isTelegraphFlash
              ? PALETTE.enemyProjectile.outline
              : undefined,
      });

      // Overhead attached WuXing element mark diamond (§5.3)
      const mark = enemy.elementState.activeMark;
      if (mark) {
        const markColor = WUXING_PALETTE[mark.element].mark;
        renderer.drawCircle({
          x: enemy.x,
          y: enemy.y - enemy.halfH - 12,
          radius: 3.5,
          fillColor: markColor,
          strokeColor: "#0F172A",
          lineWidth: 1,
        });
      }

      this.renderEnemyBars(renderer, enemy);
    }
  }

  private renderEnemyBars(renderer: IRenderer, enemy: EnemyEntity): void {
    const barW = 22;
    const x = enemy.x - barW / 2;
    const y = enemy.y - enemy.halfH - 7;

    if (enemy.hp < enemy.config.stats.maxHp || enemy.shieldHp > 0) {
      const hpRatio = enemy.hp / Math.max(1, enemy.config.stats.maxHp);
      renderer.drawRect({ x, y, width: barW, height: 3, fillColor: "#0F172A" });
      renderer.drawRect({
        x,
        y,
        width: Math.max(1, Math.round(barW * hpRatio)),
        height: 3,
        fillColor: "#EF4444",
      });
    }

    if (enemy.shieldHp > 0 && enemy.maxShieldHp > 0 && enemy.shieldElement) {
      const shRatio = enemy.shieldHp / enemy.maxShieldHp;
      renderer.drawRect({ x, y: y - 4, width: barW, height: 2, fillColor: "#0F172A" });
      renderer.drawRect({
        x,
        y: y - 4,
        width: Math.max(1, Math.round(barW * shRatio)),
        height: 2,
        fillColor: WUXING_PALETTE[enemy.shieldElement].mark,
      });
    }
  }

  private renderPlayer(renderer: IRenderer): void {
    const isInvulnRoll = this.dodgeRoll.state === "ROLL_INVULNERABLE";
    const isRecoveryRoll = this.dodgeRoll.state === "ROLL_RECOVERY";
    const hurtBlink =
      this.player.hurtInvulnMs > 0 && Math.floor(this.tickCounter / 4) % 2 === 0;

    renderer.drawCircle({
      x: this.player.x,
      y: this.player.y + 9,
      radius: isInvulnRoll ? 5 : 7,
      fillColor: "#000000",
      alpha: 0.35,
    });

    const alpha = isInvulnRoll ? 0.65 : hurtBlink ? 0.5 : 1;
    const outlineOverride = isInvulnRoll
      ? PALETTE.actor.playerRollOutline
      : isRecoveryRoll
        ? "#64748B"
        : undefined;

    renderer.drawSprite({
      spriteId: this.characterConfig.spriteId,
      x: this.player.x,
      y: isInvulnRoll ? this.player.y - 3 : this.player.y,
      alpha,
      flashWhite: this.player.hitFlashMs > 0,
      facingAngleRad: this.player.facingAngleRad,
      outlineOverride,
      fallbackOverride: isRecoveryRoll ? { fillColor: "#2C7A7B" } : undefined,
    });

    const activeSlot = this.weaponSystem.activeSlot;
    const wt = computeWeaponTransform(
      { x: this.player.x, y: this.player.y },
      this.characterConfig.weaponMountOffset,
      activeSlot.config,
      this.aimWorldPos,
      activeSlot.recoilKickPx,
    );

    renderer.drawWeapon({
      mountX: wt.mountX,
      mountY: isInvulnRoll ? wt.mountY - 3 : wt.mountY,
      rotationRad: wt.aimAngleRad,
      flipY: wt.flipY,
      recoilKickPx: activeSlot.recoilKickPx,
      weapon: activeSlot.config,
      alpha: this.dodgeRoll.isRolling ? 0.45 : 1,
      flashWhite: this.player.hitFlashMs > 0,
    });

    if (this.weaponSystem.isReloading) {
      const barW = TILE_SIZE;
      const bx = this.player.x - barW / 2;
      const by = this.player.y - 18;
      renderer.drawRect({ x: bx, y: by, width: barW, height: 3, fillColor: "#0F172A" });
      renderer.drawRect({
        x: bx,
        y: by,
        width: Math.round(barW * this.weaponSystem.reloadProgress),
        height: 3,
        fillColor: PALETTE.ui.accent,
      });
    }
  }

  private renderDebugHud(renderer: IRenderer): void {
    const snap = this.getHudSnapshot();
    const { width, height } = renderer.getViewportSize();
    const activeWpn = snap.weapons[snap.activeWeaponSlot]!;
    const rootLabel = WUXING_PALETTE[snap.spiritRoot].label;
    const wpnElemPal = WUXING_PALETTE[activeWpn.element];

    renderer.beginScreenSpace();

    // Top-left status panel
    renderer.drawScreenRect({
      x: 6,
      y: 6,
      width: 262,
      height: 34,
      fillColor: PALETTE.ui.panelBg,
      strokeColor: PALETTE.ui.panelBorder,
      alpha: 0.86,
    });

    renderer.drawScreenText({
      x: 12,
      y: 10,
      text: `[${rootLabel}] 气血 ${snap.halfHearts}/${snap.maxHalfHearts}  罡气 ${snap.armor}  破阵符 ${snap.blanks}`,
      color: PALETTE.ui.white,
    });

    const rollTag =
      snap.dodgeState === "ROLL_INVULNERABLE"
        ? "身法[无敌]"
        : snap.dodgeState === "ROLL_RECOVERY"
          ? "身法[硬直]"
          : "就绪";
    const secondLine = snap.lastReactionLabel
      ? `反应: ${snap.lastReactionLabel}`
      : `状态: ${rollTag}  妖傀: ${snap.aliveEnemies}`;
    renderer.drawScreenText({
      x: 12,
      y: 24,
      text: secondLine,
      color: snap.lastReactionLabel
        ? PALETTE.ui.accent
        : snap.dodgeState === "ROLL_INVULNERABLE"
          ? PALETTE.ui.blank
          : PALETTE.ui.muted,
    });

    // Top-right artifact & ammo panel
    renderer.drawScreenRect({
      x: width - 246,
      y: 6,
      width: 240,
      height: 34,
      fillColor: PALETTE.ui.panelBg,
      strokeColor: wpnElemPal.outline,
      alpha: 0.86,
    });

    const ammoText = activeWpn.infiniteAmmo
      ? `${activeWpn.magazineAmmo}/${activeWpn.magazineSize} [无限]`
      : `${activeWpn.magazineAmmo}/${activeWpn.magazineSize} | ${activeWpn.reserveAmmo}`;
    renderer.drawScreenText({
      x: width - 240,
      y: 10,
      text: `[${snap.activeWeaponSlot + 1}][${wpnElemPal.label}] ${activeWpn.name}  ${ammoText}`,
      color: PALETTE.ui.white,
    });

    const statusLine = snap.isReloading
      ? `调息换弹 ${Math.round(snap.reloadProgress * 100)}%`
      : snap.nearFlippableTable
        ? "按 [E] 掀翻石案/符屏"
        : "1:青锋剑(金)  2:离火扇(火)  3:玄霜杖(水)";
    renderer.drawScreenText({
      x: width - 240,
      y: 24,
      text: statusLine,
      color: snap.isReloading || snap.nearFlippableTable ? PALETTE.ui.accent : PALETTE.ui.muted,
      font: "10px ui-monospace, Menlo, Consolas, monospace",
    });

    // Bottom control legend
    renderer.drawScreenRect({
      x: 6,
      y: height - 22,
      width: width - 12,
      height: 16,
      fillColor: PALETTE.ui.panelBg,
      alpha: 0.8,
    });
    renderer.drawScreenText({
      x: 12,
      y: height - 19,
      text: "WASD:移动  左键:施法  1-3/滚轮:切宝  R:调息  Space/右键:身法翻滚  Q:破阵符  E:掀石案  F1:重置",
      color: PALETTE.ui.muted,
      font: "10px ui-monospace, Menlo, Consolas, monospace",
    });

    if (snap.playerDead || snap.aliveEnemies === 0) {
      renderer.drawScreenRect({
        x: width / 2 - 126,
        y: height / 2 - 22,
        width: 252,
        height: 44,
        fillColor: PALETTE.ui.panelBg,
        strokeColor: snap.playerDead ? PALETTE.ui.heart : PALETTE.actor.player,
        lineWidth: 2,
        alpha: 0.92,
      });
      renderer.drawScreenText({
        x: width / 2,
        y: height / 2 - 14,
        text: snap.playerDead ? "道消身陨 — 按 F1 重置沙盒" : "妖阵已清 — 按 F1 重置沙盒",
        color: snap.playerDead ? PALETTE.ui.heart : PALETTE.actor.player,
        align: "center",
      });
      renderer.drawScreenText({
        x: width / 2,
        y: height / 2 + 4,
        text: "v1.1 五行修仙战斗手感沙盒",
        color: PALETTE.ui.muted,
        align: "center",
        font: "10px ui-monospace, Menlo, Consolas, monospace",
      });
    }
  }
}

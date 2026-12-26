import type { SimulationAudioEvent } from "../engine/audio.js";
import { PALETTE, TILE_SIZE, WUXING_PALETTE } from "../engine/constants.js";
import type { GameDataBundle } from "../engine/dataLoader.js";
import type { InputSnapshot } from "../engine/input.js";
import type { CameraTransform, IRenderer } from "../engine/renderer/IRenderer.js";
import { createSeededRng, type SeededRng } from "../engine/rng.js";
import type {
  CharacterConfig,
  CharacterElementalBonuses,
  Direction4,
  ElementType,
  EnemyConfig,
  ItemConfig,
  ReactionModifierConfig,
  Rect,
  Vec2,
  WeaponConfig,
} from "../engine/types/schemas.js";
import { ActiveItemSystem } from "../systems/activeItemSystem.js";
import { BlankSystem } from "../systems/blankSystem.js";
import { DamagePipeline } from "../systems/damagePipeline.js";
import { DodgeRollMachine } from "../systems/dodgeRoll.js";
import {
  ElementReactionEngine,
  type ActiveHazardZone,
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
import { WeaponSystem, type WeaponStatModifiers } from "../systems/weaponSystem.js";
import type {
  BossHudSnapshot,
  GamePhase,
  HudStateSnapshot,
  InteractableHintSnapshot,
  MinimapRoomSnapshot,
  ReactionBadgeSnapshot,
  WeaponSlotSnapshot,
} from "../ui/contract.js";
import {
  generateFloorLayout,
  oppositeDirection,
  type GeneratedFloorLayout,
  type GeneratedRoomNode,
} from "./floorGenerator.js";
import { RoomWorld, type RoomDoorRuntime } from "./room.js";
import {
  formatShieldBreakBanner,
  type ElementReactionEventRecord,
  type PlayerRuntimeState,
} from "./sandboxSimulation.js";

export interface FloorSimulationOptions {
  seed?: number | string;
  characterId?: string;
  floorNumber?: number;
  viewportWidthPx?: number;
  viewportHeightPx?: number;
  startingWeaponIds?: readonly string[];
  projectilePoolCapacity?: number;
  debugOverlayEnabled?: boolean;
  isTouchLayout?: boolean;
  autoAimEnabled?: boolean;
  audioMuted?: boolean;
  onAudioEvent?: (event: SimulationAudioEvent) => void;
}

export interface AlchemyFurnaceRuntime {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radiusPx: number;
  durability: number;
  readonly maxDurability: number;
  destroyed: boolean;
  hitFlashMs: number;
}

export interface SpiritChestRuntime {
  readonly id: string;
  readonly propType: "chest_artifact" | "chest_treasure";
  readonly x: number;
  readonly y: number;
  locked: boolean;
  opened: boolean;
}

export interface ShopOfferRuntime {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly itemId: string | null;
  readonly weaponId: string | null;
  readonly name: string;
  readonly spriteId: string;
  readonly priceCoins: number;
  sold: boolean;
}

export interface DaoAltarRuntime {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  used: boolean;
}

export interface PillarRuntime {
  readonly x: number;
  readonly y: number;
  readonly widthPx: number;
  readonly heightPx: number;
}

export interface ExitFormationRuntime {
  readonly x: number;
  readonly y: number;
  active: boolean;
}

export interface DroppedPickupRuntime {
  readonly id: string;
  x: number;
  y: number;
  readonly itemId: string | null;
  readonly weaponId: string | null;
  readonly spriteId: string;
  readonly name: string;
  readonly amount: number;
  pickupDelayMs: number;
}

export interface PendingEnemySpawn {
  enemyId: string;
  x: number;
  y: number;
  delayMs: number;
}

export interface RoomRuntimeState {
  readonly node: GeneratedRoomNode;
  readonly world: RoomWorld;
  readonly tableSystem: TableSystem;
  readonly furnaces: AlchemyFurnaceRuntime[];
  readonly chests: SpiritChestRuntime[];
  readonly shopOffers: ShopOfferRuntime[];
  readonly altars: DaoAltarRuntime[];
  readonly pillars: PillarRuntime[];
  exitFormation: ExitFormationRuntime | null;
  readonly pickups: DroppedPickupRuntime[];
  visited: boolean;
  cleared: boolean;
  nextWaveCursor: number;
  readonly pendingSpawns: PendingEnemySpawn[];
  bossDamageTaken: number;
}

export interface AggregatedPlayerModifiers {
  damageMultiplier: number;
  fireRateMultiplier: number;
  reloadTimeMultiplier: number;
  spreadMultiplier: number;
  moveSpeedMultiplier: number;
  projectileSpeedMultiplier: number;
  shopDiscountRatio: number;
  counterMultiplierBonus: number;
  reactionDamageBonus: number;
  projectilePierceBonus: number;
  projectileBounceBonus: number;
}

interface ActiveReactionBadgeRuntime {
  id: string;
  name: string;
  remainingMs: number;
  durationMs: number;
}

const DEFAULT_VIEWPORT_W = 576;
const DEFAULT_VIEWPORT_H = 384;

/**
 * Full deterministic Floor 1 Roguelite Simulation (ENG-03 + ENG-04):
 * - Loaded from real `data/` via `GameDataBundle`
 * - Procedural connected 7-type floor with seed reproducibility
 * - Multi-wave combat lock/unlock, 3 regular WuXing enemies, Floor 1 Boss「赤煞妖尊」
 * - Flippable stone tables, explosive alchemy furnaces, secret cracked walls, chests, shop, dao altar
 * - Active Sword Ward (`item_sword_ward`), passive/relic modifiers (`item_dao_fruit_floor1`)
 * - Read-only `HudStateSnapshot` matching frozen `src/ui/contract.ts`
 */
export class FloorRunSimulation {
  public readonly bundle: GameDataBundle;
  public readonly characterConfig: CharacterConfig;

  public layout!: GeneratedFloorLayout;
  public rooms!: Map<string, RoomRuntimeState>;
  public currentRoomId!: string;
  public player!: PlayerRuntimeState;
  public dodgeRoll!: DodgeRollMachine;
  public weaponSystem!: WeaponSystem;
  public blankSystem!: BlankSystem;
  public activeItemSystem!: ActiveItemSystem;
  public enemySystem!: EnemySystem;
  public projectilePool!: ProjectilePool;
  public gameFeel!: GameFeelSystem;
  public damagePipeline!: DamagePipeline;
  public elementEngine!: ElementReactionEngine;

  public readonly activeHazardZones: ActiveHazardZone[] = [];
  public readonly reactionEvents: ElementReactionEventRecord[] = [];
  public readonly ownedPassiveItems: ItemConfig[] = [];
  public readonly reactionModifiers: ReactionModifierConfig[] = [];

  public keys = 0;
  public coins = 0;
  public gamePhase: GamePhase = "playing";
  public debugOverlayEnabled: boolean;
  public roomsCleared = 0;
  public enemiesDefeated = 0;
  public elapsedSec = 0;
  public flawlessBoss = false;
  public bossDefeated = false;
  public isTouchLayout = false;
  public autoAimEnabled = false;
  public audioMuted = false;

  private rng!: SeededRng;
  private runSeed: number | string;
  private readonly floorNumber: number;
  private readonly viewportW: number;
  private readonly viewportH: number;
  private readonly startingWeaponIds?: readonly string[];
  private readonly projectilePoolCapacity: number;
  private readonly onAudioEvent?: (event: SimulationAudioEvent) => void;
  private readonly pendingAudioEvents: SimulationAudioEvent[] = [];

  private tickCounter = 0;
  private nextEntityUid = 1;
  private nextZoneId = 1;
  private aimWorldPos: Vec2 = { x: 240, y: 180 };
  private playerAnimTimeMs = 0;
  private playerIsMoving = false;
  private doorTransitionCooldownMs = 0;
  private spikeCycleMs = 0;
  private bannerText: string | null = null;
  private bannerRemainingMs = 0;
  private readonly activeReactionBadges: ActiveReactionBadgeRuntime[] = [];
  private modifiers!: AggregatedPlayerModifiers;
  private weaponDropQueue: string[] = [];
  private treasureDropQueue: string[] = [];

  constructor(bundle: GameDataBundle, options?: FloorSimulationOptions) {
    this.bundle = bundle;
    this.runSeed = options?.seed ?? 1001;
    this.floorNumber = options?.floorNumber ?? 1;
    this.viewportW = options?.viewportWidthPx ?? DEFAULT_VIEWPORT_W;
    this.viewportH = options?.viewportHeightPx ?? DEFAULT_VIEWPORT_H;
    this.startingWeaponIds = options?.startingWeaponIds;
    this.projectilePoolCapacity = options?.projectilePoolCapacity ?? 512;
    this.debugOverlayEnabled = options?.debugOverlayEnabled ?? false;
    this.isTouchLayout = options?.isTouchLayout ?? false;
    this.autoAimEnabled = options?.autoAimEnabled ?? this.isTouchLayout;
    this.audioMuted = options?.audioMuted ?? false;
    this.onAudioEvent = options?.onAudioEvent;

    const preferredCharId = options?.characterId ?? "char_metal_sword";
    const resolvedChar =
      bundle.characters.get(preferredCharId) ?? [...bundle.characters.values()][0];
    if (!resolvedChar) {
      throw new Error("GameDataBundle contains no character configuration");
    }
    this.characterConfig = resolvedChar;

    this.initializeRun(this.runSeed);
  }

  public get seed(): number {
    return this.layout.seed;
  }

  public get tick(): number {
    return this.tickCounter;
  }

  public get currentRoom(): RoomRuntimeState {
    return this.rooms.get(this.currentRoomId)!;
  }

  public get room(): RoomWorld {
    return this.currentRoom.world;
  }

  public get tableSystem(): TableSystem {
    return this.currentRoom.tableSystem;
  }

  public get spikesExtended(): boolean {
    return this.spikeCycleMs % 2700 >= 1600;
  }

  public get currentBannerText(): string | null {
    return this.bannerText;
  }

  public registerSprites(renderer: IRenderer): void {
    for (const manifest of this.bundle.sprites.values()) {
      renderer.registerSpriteManifest(manifest);
    }
  }

  public setPaused(paused: boolean): void {
    if (this.gamePhase === "victory" || this.gamePhase === "gameover") {
      return;
    }
    this.gamePhase = paused ? "paused" : "playing";
  }

  public togglePause(): void {
    if (this.gamePhase === "playing") {
      this.gamePhase = "paused";
    } else if (this.gamePhase === "paused") {
      this.gamePhase = "playing";
    }
  }

  public toggleDebugOverlay(): void {
    this.debugOverlayEnabled = !this.debugOverlayEnabled;
  }

  public selectWeaponSlot(slotIndex: number): boolean {
    const changed = this.weaponSystem.switchToSlot(slotIndex);
    if (changed) {
      this.emitAudioEvent({ type: "ui_click" });
    }
    return changed;
  }

  public setTouchLayout(enabled: boolean): void {
    this.isTouchLayout = Boolean(enabled);
  }

  public setAutoAimEnabled(enabled: boolean): boolean {
    this.autoAimEnabled = Boolean(enabled);
    return this.autoAimEnabled;
  }

  public toggleAutoAim(): boolean {
    this.autoAimEnabled = !this.autoAimEnabled;
    this.emitAudioEvent({ type: "ui_click" });
    return this.autoAimEnabled;
  }

  public setAudioMuted(muted: boolean): boolean {
    this.audioMuted = Boolean(muted);
    return this.audioMuted;
  }

  public drainAudioEvents(): SimulationAudioEvent[] {
    if (this.pendingAudioEvents.length === 0) {
      return [];
    }
    return this.pendingAudioEvents.splice(0, this.pendingAudioEvents.length);
  }

  /**
   * Finds the nearest alive enemy (including Boss) in the current room for Auto-Aim Assist.
   */
  public findNearestAliveEnemy(fromPos?: Vec2): EnemyEntity | null {
    const ox = fromPos?.x ?? this.player.x;
    const oy = fromPos?.y ?? this.player.y;
    let best: EnemyEntity | null = null;
    let bestDistSq = Number.POSITIVE_INFINITY;

    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive) continue;
      const dx = enemy.x - ox;
      const dy = enemy.y - oy;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        best = enemy;
      }
    }

    return best;
  }

  /**
   * Detects the nearest interactable object within player interaction range
   * (table / chest / shop_item with costCoins / shrine / exit), or null when none is in range.
   */
  public detectNearbyInteractable(): InteractableHintSnapshot | null {
    const px = this.player.x;
    const py = this.player.y;

    let best: { dist: number; priority: number; hint: InteractableHintSnapshot } | null = null;
    const consider = (dist: number, priority: number, hint: InteractableHintSnapshot) => {
      if (
        !best ||
        dist < best.dist - 1e-4 ||
        (Math.abs(dist - best.dist) <= 1e-4 && priority < best.priority)
      ) {
        best = { dist, priority, hint };
      }
    };

    // 1. Flippable stone table / talisman screen (range 32px point-to-rect)
    const nearestTable = this.currentRoom.tableSystem.findNearestFlippable({ x: px, y: py });
    if (nearestTable) {
      const rect = getTableRect(nearestTable);
      const cx = Math.max(rect.x, Math.min(px, rect.x + rect.width));
      const cy = Math.max(rect.y, Math.min(py, rect.y + rect.height));
      const dist = Math.hypot(px - cx, py - cy);
      consider(dist, 0, {
        kind: "table",
        label: nearestTable.propType === "talisman_screen" ? "掀翻符屏" : "掀翻石案",
      });
    }

    // 2. Unopened spirit chest (range 34px)
    for (const chest of this.currentRoom.chests) {
      if (chest.opened) continue;
      const dist = Math.hypot(px - chest.x, py - chest.y);
      if (dist <= 34) {
        const baseLabel = chest.propType === "chest_artifact" ? "开启法器匣" : "开启法宝匣";
        consider(dist, 1, {
          kind: "chest",
          label: chest.locked ? `${baseLabel}(需玉钥)` : baseLabel,
        });
      }
    }

    // 3. Unsold shop item (range 34px, includes discounted costCoins)
    for (const offer of this.currentRoom.shopOffers) {
      if (offer.sold) continue;
      const dist = Math.hypot(px - offer.x, py - offer.y);
      if (dist <= 34) {
        const finalPrice = Math.max(
          1,
          Math.round(offer.priceCoins * (1 - Math.min(0.5, this.modifiers.shopDiscountRatio))),
        );
        consider(dist, 2, {
          kind: "shop_item",
          label: `购入「${offer.name}」`,
          costCoins: finalPrice,
        });
      }
    }

    // 4. Unused Dao Altar / Shrine (range 36px)
    for (const altar of this.currentRoom.altars) {
      if (altar.used) continue;
      const dist = Math.hypot(px - altar.x, py - altar.y);
      if (dist <= 36) {
        consider(dist, 3, {
          kind: "shrine",
          label: "参悟悟道古坛",
        });
      }
    }

    // 5. Active Boss Exit Formation (range 34px)
    const exit = this.currentRoom.exitFormation;
    if (exit && exit.active) {
      const dist = Math.hypot(px - exit.x, py - exit.y);
      if (dist <= 34) {
        consider(dist, 4, {
          kind: "exit",
          label: "踏入传送阵",
        });
      }
    }

    return best ? (best as { hint: InteractableHintSnapshot }).hint : null;
  }

  private emitAudioEvent(event: SimulationAudioEvent): void {
    this.pendingAudioEvents.push(event);
    this.onAudioEvent?.(event);
  }

  public restartRun(newSeed?: number | string): void {
    if (newSeed !== undefined) {
      this.runSeed = newSeed;
    }
    this.initializeRun(this.runSeed);
  }

  /**
   * Moves the player directly into any room by ID (useful for tests & debugging).
   */
  public enterRoom(roomId: string, enterFromDir?: Direction4): boolean {
    const target = this.rooms.get(roomId);
    if (!target) {
      return false;
    }

    this.currentRoomId = roomId;
    this.projectilePool.clearAll();
    this.activeHazardZones.length = 0;
    this.enemySystem.clear();
    this.doorTransitionCooldownMs = 350;

    const spawnPos = target.world.getEntrySpawnPos(enterFromDir);
    this.player.x = spawnPos.x;
    this.player.y = spawnPos.y;
    this.player.lastSafePos = { x: spawnPos.x, y: spawnPos.y };
    this.player.recoilVx = 0;
    this.player.recoilVy = 0;
    this.dodgeRoll.reset();

    target.visited = true;
    this.setBanner(`踏入 · ${target.node.template.name}`, 2000);

    // If entering an uncleared combat/boss room with waves, lock doors & start Wave 0
    if (!target.cleared && target.node.template.waves.length > 0) {
      target.world.setCombatLocked(true);
      if (target.node.roomType === "boss") {
        target.bossDamageTaken = 0;
        this.emitAudioEvent({ type: "boss_enter" });
      }
      target.nextWaveCursor = 0;
      target.pendingSpawns.length = 0;
      this.queueNextWave(target);
    } else {
      target.world.setCombatLocked(false);
    }

    return true;
  }

  public step(dtSec: number, input: InputSnapshot): void {
    const dtMs = dtSec * 1000;
    this.tickCounter += 1;
    this.aimWorldPos = { x: input.aimWorldX, y: input.aimWorldY };

    if (input.debugTogglePressed) {
      this.toggleDebugOverlay();
    }

    if (input.pausePressed) {
      this.togglePause();
      return;
    }

    if (input.resetPressed) {
      this.restartRun();
      return;
    }

    if (this.gamePhase !== "playing") {
      return;
    }

    this.elapsedSec += dtSec;
    this.spikeCycleMs += dtMs;
    this.playerAnimTimeMs += dtMs;

    if (this.doorTransitionCooldownMs > 0) {
      this.doorTransitionCooldownMs = Math.max(0, this.doorTransitionCooldownMs - dtMs);
    }

    this.gameFeel.step(dtSec);
    this.activeItemSystem.step(dtMs);
    this.stepBannersAndBadges(dtMs);

    if (this.gameFeel.consumeHitstop(dtMs)) {
      return;
    }

    if (this.player.dead) {
      this.gamePhase = "gameover";
      return;
    }

    if (this.player.hurtInvulnMs > 0) {
      this.player.hurtInvulnMs = Math.max(0, this.player.hurtInvulnMs - dtMs);
    }
    if (this.player.hitFlashMs > 0) {
      this.player.hitFlashMs = Math.max(0, this.player.hitFlashMs - dtMs);
    }

    // Step pending wave spawns
    this.stepPendingWaveSpawns(dtMs);

    // Weapon switching
    if (input.weaponSlotPressed !== null) {
      if (this.weaponSystem.switchToSlot(input.weaponSlotPressed)) {
        this.emitAudioEvent({ type: "ui_click" });
      }
    } else if (input.weaponWheelDelta !== 0) {
      if (this.weaponSystem.switchByDelta(input.weaponWheelDelta > 0 ? 1 : -1)) {
        this.emitAudioEvent({ type: "ui_click" });
      }
    }

    const weaponMods = this.getWeaponStatModifiers();

    // Manual reload (not allowed while rolling)
    if (input.reloadPressed && !this.dodgeRoll.isRolling) {
      if (this.weaponSystem.tryStartReload(weaponMods)) {
        this.emitAudioEvent({ type: "reload_start" });
      }
    }

    // Active item activation (F - 护身剑罡)
    if (input.activeItemPressed) {
      const act = this.activeItemSystem.tryActivate({
        playerX: this.player.x,
        playerY: this.player.y,
        projectilePool: this.projectilePool,
      });
      if (act.activated) {
        this.emitAudioEvent({ type: "blank" });
        this.gameFeel.spawnShockwave(
          this.player.x,
          this.player.y,
          Math.max(48, act.clearRadiusPx),
          WUXING_PALETTE.metal.outline,
          240,
        );
        this.gameFeel.triggerDirectionalShake(0, -1, 3, 100);
        if (act.bannerText) {
          this.setBanner(act.bannerText, 2200);
        }
      }
    }

    // Blank trigger (Q - 破阵符, allowed anytime including mid-roll)
    if (input.blankPressed) {
      const res = this.blankSystem.trigger({
        originX: this.player.x,
        originY: this.player.y,
        projectilePool: this.projectilePool,
        enemies: this.enemySystem.allEnemies,
        secretWallHost: this.currentRoom.world,
        consumeBlank: true,
        canOpenSecret: true,
      });
      if (res.triggered) {
        this.emitAudioEvent({ type: "blank" });
        this.gameFeel.spawnShockwave(this.player.x, this.player.y, 260, "#38BDF8", 280);
        this.gameFeel.triggerDirectionalShake(0, 1, 5, 140);
        if (res.openedSecretWalls > 0) {
          this.syncOpenedSecretNeighborDoors(this.currentRoom);
          this.setBanner("破阵符震开灵脉暗门！隐秘洞府已现", 2600);
        }
      }
    }

    // Context interact (E): table flip > chest > shop > dao altar > exit formation
    if (input.interactPressed && !this.dodgeRoll.isRolling) {
      this.handleInteractPress();
    }

    // Normalize WASD / analog touch stick movement
    let moveDirX = input.moveX;
    let moveDirY = input.moveY;
    const moveLen = Math.hypot(moveDirX, moveDirY);
    const moveMagnitude = Math.min(1, moveLen);
    if (moveLen > 0) {
      moveDirX /= moveLen;
      moveDirY /= moveLen;
      this.player.lastMoveDir = { x: moveDirX, y: moveDirY };
      this.playerIsMoving = true;
    } else {
      this.playerIsMoving = false;
    }

    const aimDx = this.aimWorldPos.x - this.player.x;
    const aimDy = this.aimWorldPos.y - this.player.y;
    const aimAngle =
      Math.hypot(aimDx, aimDy) > 1e-4
        ? Math.atan2(aimDy, aimDx)
        : this.player.facingAngleRad;
    this.player.facingAngleRad = aimAngle;

    // Dodge roll trigger (Space / Right Click / Touch Dodge)
    if (input.rollPressed) {
      const rollDirX = moveLen > 0 ? moveDirX : Math.cos(aimAngle);
      const rollDirY = moveLen > 0 ? moveDirY : Math.sin(aimAngle);
      if (this.dodgeRoll.tryStart(rollDirX, rollDirY)) {
        this.weaponSystem.cancelReload();
        this.emitAudioEvent({ type: "dodge" });
      }
    }

    // Step state machines & room props
    this.dodgeRoll.step(dtMs);
    const reloadStep = this.weaponSystem.step(dtMs);
    if (reloadStep.completed) {
      this.emitAudioEvent({ type: "reload_complete" });
    }
    this.currentRoom.tableSystem.step(dtMs);
    this.stepFurnaces(dtMs);
    this.stepHazardZones(dtMs);

    // Terrain speed modifier (spirit pool / poison mist)
    const underfoot = this.currentRoom.world.getTileAtWorld(this.player.x, this.player.y);
    const terrainSpeedMult = this.dodgeRoll.isAirborne
      ? 1
      : this.currentRoom.world.isSpiritPoolTile(underfoot)
        ? 0.88
        : this.currentRoom.world.isPoisonMistTile(underfoot)
          ? 0.9
          : 1;

    const baseSpeed =
      this.characterConfig.stats.moveSpeedPxPerSec *
      this.modifiers.moveSpeedMultiplier *
      terrainSpeedMult;

    let vx = 0;
    let vy = 0;
    if (this.dodgeRoll.isRolling) {
      const mult = this.dodgeRoll.getSpeedMultiplier();
      vx = this.dodgeRoll.direction.x * baseSpeed * mult;
      vy = this.dodgeRoll.direction.y * baseSpeed * mult;
    } else {
      vx = moveDirX * baseSpeed * moveMagnitude;
      vy = moveDirY * baseSpeed * moveMagnitude;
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
    const blockers = this.getSolidBlockers(this.dodgeRoll.isAirborne);

    const moved = this.currentRoom.world.resolveActorMove(
      this.player.x,
      this.player.y,
      vx * dtSec,
      vy * dtSec,
      halfW,
      halfH,
      blockers,
      false,
    );
    this.player.x = moved.x;
    this.player.y = moved.y;

    // Terrain hazard checks (pits, spikes)
    if (!this.dodgeRoll.isAirborne) {
      if (this.currentRoom.world.isOverPit(this.player.x, this.player.y)) {
        this.handlePlayerPitFall();
      } else {
        if (
          this.spikesExtended &&
          this.currentRoom.world.isOverSpikes(this.player.x, this.player.y) &&
          this.player.hurtInvulnMs <= 0
        ) {
          this.applyPlayerDamage(1);
        }
        if (
          this.currentRoom.world.isCompletelySafeFloor(this.player.x, this.player.y, halfW, halfH)
        ) {
          this.player.lastSafePos = { x: this.player.x, y: this.player.y };
        }
      }
    }

    // Check unlocked doorway transitions
    if (this.doorTransitionCooldownMs <= 0 && !this.player.dead) {
      const triggeredDoor = this.currentRoom.world.findTriggeredDoor(
        this.player.x,
        this.player.y,
        halfW,
        halfH,
      );
      if (triggeredDoor) {
        this.enterRoom(triggeredDoor.targetRoomId, oppositeDirection(triggeredDoor.direction));
        return;
      }
    }

    // Pickup collection & exit formation auto-entry
    this.stepPickupsAndExit(dtMs);
    if (this.gamePhase !== "playing") {
      return;
    }

    // Weapon firing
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
      allowAutoRepeatSemi: Boolean(input.touchFireHeld),
      modifiers: weaponMods,
    });

    if (shot.startedAutoReload) {
      this.emitAudioEvent({ type: "reload_start" });
    }

    if (shot.fired && shot.projectileConfig) {
      this.emitAudioEvent({
        type: "weapon_cast",
        element: shot.weapon.element,
        artifactForm: shot.weapon.artifactForm,
        weaponId: shot.weapon.id,
      });
      const muzzle = computeWeaponTransform(
        { x: this.player.x, y: this.player.y },
        this.characterConfig.weaponMountOffset,
        shot.weapon,
        this.aimWorldPos,
        0,
      );

      for (const angleRad of shot.anglesRad) {
        const spawned = this.projectilePool.acquire({
          config: shot.projectileConfig,
          ownerId: "player",
          x: muzzle.muzzleWorldX,
          y: muzzle.muzzleWorldY,
          angleRad,
          speedOverride:
            shot.projectileConfig.speedPxPerSec * this.modifiers.projectileSpeedMultiplier,
        });
        if (spawned) {
          spawned.remainingPierce += this.modifiers.projectilePierceBonus;
          spawned.remainingBounces += this.modifiers.projectileBounceBonus;
        }
      }

      const flashCfg = shot.weapon.muzzleFlash;
      const elemPal = WUXING_PALETTE[shot.weapon.element];
      this.gameFeel.spawnMuzzleFlash(
        muzzle.muzzleWorldX,
        muzzle.muzzleWorldY,
        flashCfg?.durationMs ?? 32,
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
          () => this.rng.next(),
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

    // Step enemies (3 regular + Boss 4-pattern AI)
    const enemyBlockers = this.getSolidBlockers(false);
    const enemyEvents = this.enemySystem.step(
      dtSec,
      { x: this.player.x, y: this.player.y },
      this.projectilePool,
      {
        moveActor: (ex, ey, dx, dy, ehw, ehh, allowPits) =>
          this.currentRoom.world.resolveActorMove(
            ex,
            ey,
            dx,
            dy,
            ehw,
            ehh,
            enemyBlockers,
            !allowPits,
          ),
      },
      this.elementEngine,
    );

    // Handle Boss summon events
    for (const summon of enemyEvents.summons) {
      this.handleEnemySummon(summon.summoner, summon.enemyId, summon.count);
    }
    // Handle Boss dash impact screen shake
    for (const impact of enemyEvents.dashImpacts) {
      this.gameFeel.spawnShockwave(impact.x, impact.y, 46, PALETTE.enemyProjectile.outline, 180);
      this.gameFeel.triggerDirectionalShake(0, 1, 4.5, 110);
    }
    // Handle enemies killed by burn DoTs
    for (const deadEnemy of enemyEvents.killedByDot) {
      this.onEnemyDefeated(deadEnemy);
    }

    // Step projectiles & collisions
    this.stepProjectiles(dtSec, dtMs);

    // Enemy contact damage
    this.checkEnemyContactDamage();

    // Check wave advancement & room clear
    this.checkWaveAndRoomClear();
  }

  public getCameraTransform(): CameraTransform {
    const shake = this.gameFeel.getCameraShakeOffset();
    const roomW = this.currentRoom.world.widthPx;
    const roomH = this.currentRoom.world.heightPx;

    let camX = (roomW - this.viewportW) / 2;
    let camY = (roomH - this.viewportH) / 2;

    if (roomW > this.viewportW) {
      camX = Math.max(0, Math.min(roomW - this.viewportW, this.player.x - this.viewportW / 2));
    }
    if (roomH > this.viewportH) {
      camY = Math.max(0, Math.min(roomH - this.viewportH, this.player.y - this.viewportH / 2));
    }

    return {
      x: camX,
      y: camY,
      shakeX: shake.x,
      shakeY: shake.y,
      zoom: 1,
    };
  }

  /**
   * Builds the frozen read-only `HudStateSnapshot` consumed by `src/ui/index.ts`.
   */
  public buildHudSnapshot(): HudStateSnapshot {
    const weapons: WeaponSlotSnapshot[] = this.weaponSystem.allSlots.map((slot, idx) => {
      const isActive = idx === this.weaponSystem.activeSlotIndex;
      const isReloading = isActive && this.weaponSystem.isReloading;
      return {
        id: slot.config.id,
        name: slot.config.name,
        element: slot.config.element,
        artifactForm: slot.config.artifactForm,
        spriteId: slot.config.spriteId,
        magAmmo: slot.magazineAmmo,
        magSize: slot.config.magazineSize,
        reserveAmmo: slot.reserveAmmo,
        infiniteAmmo: slot.config.infiniteAmmo,
        isReloading,
        reloadProgress01: isReloading
          ? Math.min(1, Math.max(0, this.weaponSystem.reloadProgress))
          : 0,
        isActive,
      };
    });

    const aliveBoss = this.enemySystem.getAliveBoss();
    const boss: BossHudSnapshot | null = aliveBoss
      ? {
          id: aliveBoss.config.id,
          name: aliveBoss.config.name,
          element: aliveBoss.config.element,
          hp: Math.ceil(aliveBoss.hp),
          maxHp: aliveBoss.config.stats.maxHp,
          shieldHp: Math.ceil(aliveBoss.shieldHp),
          shieldMaxHp: aliveBoss.maxShieldHp,
          shieldElement: aliveBoss.shieldHp > 0 ? aliveBoss.shieldElement : null,
          phaseIndex: aliveBoss.phaseIndex,
          totalPhases: aliveBoss.totalPhases,
        }
      : null;

    const minimapRooms: MinimapRoomSnapshot[] = [];
    for (const roomState of this.rooms.values()) {
      const visibleDoors = roomState.world.doors
        .filter((d) => !d.isSecret || d.secretOpened)
        .map((d) => d.direction);
      minimapRooms.push({
        id: roomState.node.id,
        gridX: roomState.node.gridX,
        gridY: roomState.node.gridY,
        roomType: roomState.node.roomType,
        visited: roomState.visited,
        cleared: roomState.cleared,
        isCurrent: roomState.node.id === this.currentRoomId,
        doors: visibleDoors,
      });
    }

    const activeReactions: ReactionBadgeSnapshot[] = this.activeReactionBadges.map((b) => ({
      id: b.id,
      name: b.name,
      remainingMs: Math.max(0, Math.round(b.remainingMs)),
      durationMs: Math.max(1, Math.round(b.durationMs)),
    }));

    return {
      hp: this.player.halfHearts,
      maxHp: this.player.maxHalfHearts,
      armor: this.player.armor,
      blanks: this.blankSystem.blanks,
      keys: this.keys,
      coins: this.coins,
      characterId: this.characterConfig.id,
      characterName: this.characterConfig.name,
      spiritRoot: this.characterConfig.spiritRoot,
      weapons,
      activeItem: this.activeItemSystem.toSnapshot(),
      activeReactions,
      bannerText: this.bannerText,
      boss,
      minimap: {
        rooms: minimapRooms,
        currentRoomId: this.currentRoomId,
      },
      gamePhase: this.gamePhase,
      runStats: {
        floor: this.floorNumber,
        roomsCleared: this.roomsCleared,
        totalRooms: this.rooms.size,
        enemiesDefeated: this.enemiesDefeated,
        elapsedSec: Math.round(this.elapsedSec * 10) / 10,
        flawlessBoss: this.flawlessBoss,
      },
      audioMuted: this.audioMuted,
      isTouchLayout: this.isTouchLayout,
      autoAimEnabled: this.autoAimEnabled,
      nearbyInteractable: this.detectNearbyInteractable(),
    };
  }

  public applyPlayerDamage(halfHeartDamage: number): void {
    if (halfHeartDamage <= 0 || this.player.dead || this.gamePhase !== "playing") {
      return;
    }

    this.player.hitFlashMs = 80;
    this.player.hurtInvulnMs = 900;
    this.gameFeel.triggerDirectionalShake(0, 1, 5, 130);

    // Track flawless Boss fight integrity (any armor or HP hit voids flawless)
    if (this.currentRoom.node.roomType === "boss" && !this.currentRoom.cleared) {
      this.currentRoom.bossDamageTaken += halfHeartDamage;
    }

    // Armor absorbs hit and triggers passive armor-break Blank (canOpenSecret: false)
    if (this.player.armor > 0) {
      this.player.armor -= 1;
      this.emitAudioEvent({ type: "player_hurt", armorBroken: true });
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
        this.gamePhase = "gameover";
        this.emitAudioEvent({ type: "gameover" });
      }
      return;
    }

    this.emitAudioEvent({ type: "player_hurt", armorBroken: false });

    if (this.characterConfig.stats.armorOnly) {
      this.player.dead = true;
      this.gamePhase = "gameover";
      this.emitAudioEvent({ type: "gameover" });
      return;
    }

    this.player.halfHearts = Math.max(0, this.player.halfHearts - halfHeartDamage);
    if (this.player.halfHearts <= 0) {
      this.player.dead = true;
      this.gamePhase = "gameover";
      this.emitAudioEvent({ type: "gameover" });
    }
  }

  public render(renderer: IRenderer): void {
    const camera = this.getCameraTransform();
    renderer.beginFrame(PALETTE.background.pit, camera);

    // 1. Room tiles (real PNG sprites)
    this.currentRoom.world.render(renderer, this.tickCounter, this.spikesExtended);

    // 2. Floor decals (casings, lava zones, exit formation)
    this.gameFeel.renderFloorLayer(renderer);
    this.renderHazardZones(renderer);
    this.renderExitFormation(renderer);

    // 3. Static & interactive props (pillars, tables, furnaces, chests, shop, dao altar)
    this.renderRoomProps(renderer);

    // 4. Dropped pickups
    this.renderPickups(renderer);

    // 5. Enemies & Boss (real PNG sprites + telegraph lasers + WuXing shield & marks)
    this.renderEnemies(renderer);

    // 6. Player + Sword Ward aura + 360° separated weapon sprite
    this.renderPlayer(renderer);

    // 7. Projectiles (real PNG sprites rotated along velocity, fallback to high-contrast rings)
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

    // 8. Combat VFX overlay (muzzle flash sprites, 5 WuXing reaction VFX sprites, sparks, shockwaves)
    this.gameFeel.renderOverlayLayer(renderer);

    // 9. Optional lightweight Canvas debug overlay (F2 toggle, OFF by default)
    if (this.debugOverlayEnabled) {
      this.renderDebugOverlay(renderer);
    }

    renderer.endFrame();
  }

  private initializeRun(seed: number | string): void {
    this.rng = createSeededRng(seed);
    this.tickCounter = 0;
    this.nextEntityUid = 1;
    this.nextZoneId = 1;
    this.elapsedSec = 0;
    this.spikeCycleMs = 0;
    this.playerAnimTimeMs = 0;
    this.doorTransitionCooldownMs = 0;
    this.roomsCleared = 0;
    this.enemiesDefeated = 0;
    this.flawlessBoss = false;
    this.bossDefeated = false;
    this.gamePhase = "playing";
    this.bannerText = null;
    this.bannerRemainingMs = 0;
    this.activeReactionBadges.length = 0;
    this.activeHazardZones.length = 0;
    this.reactionEvents.length = 0;
    this.ownedPassiveItems.length = 0;
    this.reactionModifiers.length = 0;

    this.modifiers = {
      damageMultiplier: 1,
      fireRateMultiplier: 1,
      reloadTimeMultiplier: 1,
      spreadMultiplier: 1,
      moveSpeedMultiplier: 1,
      projectileSpeedMultiplier: 1,
      shopDiscountRatio: 0,
      counterMultiplierBonus: 0,
      reactionDamageBonus: 0,
      projectilePierceBonus: 0,
      projectileBounceBonus: 0,
    };

    // Build starting weapons from character loadout (or explicit override)
    const startWeaponIds =
      this.startingWeaponIds && this.startingWeaponIds.length > 0
        ? [...this.startingWeaponIds]
        : [
            this.characterConfig.loadout.primaryWeaponId,
            ...(this.characterConfig.loadout.secondaryWeaponId
              ? [this.characterConfig.loadout.secondaryWeaponId]
              : []),
          ];
    const startWeapons: WeaponConfig[] = [];
    for (const wid of startWeaponIds) {
      const cfg = this.bundle.weapons.get(wid);
      if (cfg) startWeapons.push(cfg);
    }
    if (startWeapons.length === 0) {
      const firstWpn = [...this.bundle.weapons.values()][0];
      if (!firstWpn) {
        throw new Error("GameDataBundle contains no weapons");
      }
      startWeapons.push(firstWpn);
    }

    // Prepare deterministic drop queues for Floor 1 treasure chests
    const ownedSet = new Set(startWeapons.map((w) => w.id));
    this.weaponDropQueue = [...this.bundle.weapons.values()]
      .filter((w) => !ownedSet.has(w.id))
      .map((w) => w.id);
    this.treasureDropQueue = [...this.bundle.items.values()]
      .filter(
        (it) =>
          it.itemType === "passive" &&
          !this.characterConfig.loadout.passiveItemIds.includes(it.id),
      )
      .map((it) => it.id);

    this.dodgeRoll = new DodgeRollMachine(this.characterConfig.dodgeRoll);
    this.weaponSystem = new WeaponSystem(
      startWeapons,
      this.bundle.projectiles,
      () => this.rng.next(),
    );
    this.blankSystem = new BlankSystem(
      this.characterConfig.stats.startingBlanks,
      this.characterConfig.stats.minBlanksPerFloor,
    );
    this.blankSystem.refillForNewFloor();

    const activeId = this.characterConfig.loadout.activeItemIds[0];
    const initialActive = activeId ? (this.bundle.items.get(activeId) ?? null) : null;
    this.activeItemSystem = new ActiveItemSystem(initialActive);

    this.enemySystem = new EnemySystem(this.bundle.projectiles, () => this.rng.next());
    this.projectilePool = new ProjectilePool(this.projectilePoolCapacity);
    this.gameFeel = new GameFeelSystem();
    this.damagePipeline = new DamagePipeline();
    this.elementEngine = new ElementReactionEngine(this.bundle.elementReactions);

    this.keys = this.characterConfig.stats.startingKeys;
    this.coins = this.characterConfig.stats.startingCoins;

    this.player = {
      x: 0,
      y: 0,
      halfHearts: this.characterConfig.stats.armorOnly
        ? 0
        : this.characterConfig.stats.maxHalfHearts,
      maxHalfHearts: this.characterConfig.stats.armorOnly
        ? 0
        : this.characterConfig.stats.maxHalfHearts,
      armor: this.characterConfig.stats.startingArmor,
      hurtInvulnMs: 0,
      hitFlashMs: 0,
      facingAngleRad: 0,
      lastMoveDir: { x: 1, y: 0 },
      lastSafePos: { x: 0, y: 0 },
      recoilVx: 0,
      recoilVy: 0,
      dead: false,
    };

    // Apply character starting passive items (e.g. item_metal_sword_heart)
    for (const passiveId of this.characterConfig.loadout.passiveItemIds) {
      const passive = this.bundle.items.get(passiveId);
      if (passive) {
        this.applyPassiveOrRelicItem(passive, false);
      }
    }

    // Generate procedural Floor 1 layout & instantiate all rooms
    this.layout = generateFloorLayout(this.rng.seed, this.bundle.rooms, {
      floorNumber: this.floorNumber,
    });
    this.rooms = new Map<string, RoomRuntimeState>();
    for (const node of this.layout.rooms.values()) {
      this.rooms.set(node.id, this.buildRoomRuntimeState(node));
    }

    this.enterRoom(this.layout.startRoomId);
  }

  private buildRoomRuntimeState(node: GeneratedRoomNode): RoomRuntimeState {
    const activeDoors: RoomDoorRuntime[] = [];
    for (const edge of node.doors) {
      const tmplDoor = node.template.doors.find((d) => d.direction === edge.direction);
      if (!tmplDoor) continue;
      activeDoors.push({
        direction: edge.direction,
        tileX: tmplDoor.tileX,
        tileY: tmplDoor.tileY,
        widthTiles: tmplDoor.widthTiles ?? 2,
        targetRoomId: edge.targetRoomId,
        isSecret: edge.isSecret,
        secretRevealed: false,
        secretOpened: false,
        locked: false,
      });
    }

    const world = new RoomWorld(node.template, activeDoors);
    const s = world.tileSize;
    const tableSystem = new TableSystem(32);
    tableSystem.loadFromProps(node.template.props, s);

    const furnaces: AlchemyFurnaceRuntime[] = [];
    const chests: SpiritChestRuntime[] = [];
    const shopOffers: ShopOfferRuntime[] = [];
    const altars: DaoAltarRuntime[] = [];
    const pillars: PillarRuntime[] = [];
    let exitFormation: ExitFormationRuntime | null = null;

    const shopCatalog = this.buildShopCatalog();
    let shopOfferIdx = 0;

    for (const prop of node.template.props) {
      const wTiles = prop.widthTiles ?? 1;
      const hTiles = prop.heightTiles ?? 1;
      const wx = prop.tileX * s + (wTiles * s) / 2;
      const wy = prop.tileY * s + (hTiles * s) / 2;

      if (prop.propType === "alchemy_furnace") {
        const dur = prop.durability ?? 4;
        furnaces.push({
          id: `furnace_${this.nextEntityUid++}`,
          x: wx,
          y: wy,
          radiusPx: 10,
          durability: dur,
          maxDurability: dur,
          destroyed: false,
          hitFlashMs: 0,
        });
      } else if (prop.propType === "chest_artifact" || prop.propType === "chest_treasure") {
        chests.push({
          id: `chest_${this.nextEntityUid++}`,
          propType: prop.propType,
          x: wx,
          y: wy,
          locked: prop.locked ?? true,
          opened: false,
        });
      } else if (prop.propType === "shop_pedestal") {
        const entry = shopCatalog[shopOfferIdx % shopCatalog.length];
        shopOfferIdx += 1;
        if (entry) {
          shopOffers.push({
            id: `shop_${this.nextEntityUid++}`,
            x: wx,
            y: wy,
            itemId: entry.itemId,
            weaponId: entry.weaponId,
            name: entry.name,
            spriteId: entry.spriteId,
            priceCoins: entry.priceCoins,
            sold: false,
          });
        }
      } else if (prop.propType === "dao_altar") {
        altars.push({
          id: `altar_${this.nextEntityUid++}`,
          x: wx,
          y: wy,
          used: false,
        });
      } else if (prop.propType === "pillar") {
        pillars.push({
          x: prop.tileX * s,
          y: prop.tileY * s,
          widthPx: wTiles * s,
          heightPx: hTiles * s,
        });
      } else if (prop.propType === "exit_formation") {
        exitFormation = {
          x: wx,
          y: wy,
          active: false,
        };
      }
    }

    const isNonCombatCleared = node.template.waves.length === 0;

    return {
      node,
      world,
      tableSystem,
      furnaces,
      chests,
      shopOffers,
      altars,
      pillars,
      exitFormation,
      pickups: [],
      visited: false,
      cleared: isNonCombatCleared,
      nextWaveCursor: 0,
      pendingSpawns: [],
      bossDamageTaken: 0,
    };
  }

  private buildShopCatalog(): Array<{
    itemId: string | null;
    weaponId: string | null;
    name: string;
    spriteId: string;
    priceCoins: number;
  }> {
    const preferredIds = [
      "item_spirit_heart_full",
      "item_qi_armor",
      "item_jade_key",
      "item_blank_talisman",
      "item_ammo_pouch",
      "item_xuanbing_tassel",
    ];
    const catalog: Array<{
      itemId: string | null;
      weaponId: string | null;
      name: string;
      spriteId: string;
      priceCoins: number;
    }> = [];

    for (const id of preferredIds) {
      const it = this.bundle.items.get(id);
      if (it) {
        catalog.push({
          itemId: it.id,
          weaponId: null,
          name: it.name,
          spriteId: it.spriteId,
          priceCoins: Math.max(8, it.shopPriceCoins ?? 20),
        });
      }
    }
    return catalog;
  }

  private queueNextWave(roomState: RoomRuntimeState): boolean {
    const waves = roomState.node.template.waves;
    if (roomState.nextWaveCursor >= waves.length) {
      return false;
    }
    const wave = waves[roomState.nextWaveCursor]!;
    roomState.nextWaveCursor += 1;
    const s = roomState.world.tileSize;

    for (const spawn of wave.spawns) {
      const cfg = this.bundle.enemies.get(spawn.enemyId);
      if (!cfg) continue;
      roomState.pendingSpawns.push({
        enemyId: cfg.id,
        x: spawn.tileX * s + s / 2,
        y: spawn.tileY * s + s / 2,
        delayMs: spawn.delayMs ?? 0,
      });
    }

    // Flush immediate (delayMs === 0) spawns right away so tests inspecting wave 0 on enter see enemies immediately
    this.flushReadyPendingSpawns(roomState);
    return true;
  }

  private stepPendingWaveSpawns(dtMs: number): void {
    const pending = this.currentRoom.pendingSpawns;
    for (const item of pending) {
      if (item.delayMs > 0) {
        item.delayMs = Math.max(0, item.delayMs - dtMs);
      }
    }
    this.flushReadyPendingSpawns(this.currentRoom);
  }

  private flushReadyPendingSpawns(roomState: RoomRuntimeState): void {
    for (let i = roomState.pendingSpawns.length - 1; i >= 0; i--) {
      const item = roomState.pendingSpawns[i]!;
      if (item.delayMs > 0) continue;
      const cfg = this.bundle.enemies.get(item.enemyId);
      if (cfg) {
        this.enemySystem.spawn(`${cfg.id}_${this.nextEntityUid++}`, cfg, item.x, item.y);
      }
      roomState.pendingSpawns.splice(i, 1);
    }
  }

  private handleEnemySummon(summoner: EnemyEntity, enemyId: string, count: number): void {
    const cfg = this.bundle.enemies.get(enemyId);
    if (!cfg) return;

    const currentAdds = this.enemySystem.allEnemies.filter(
      (e) => e.alive && !e.config.isBoss,
    ).length;
    const allowed = Math.max(0, 4 - currentAdds);
    const toSpawn = Math.min(count, allowed);
    const s = this.currentRoom.world.tileSize;

    for (let i = 0; i < toSpawn; i++) {
      const angle = (i / Math.max(1, toSpawn)) * Math.PI * 2 + Math.PI / 4;
      const candX = Math.max(s * 2, Math.min(this.currentRoom.world.widthPx - s * 2, summoner.x + Math.cos(angle) * 44));
      const candY = Math.max(s * 2, Math.min(this.currentRoom.world.heightPx - s * 2, summoner.y + Math.sin(angle) * 44));
      this.enemySystem.spawn(`${cfg.id}_summon_${this.nextEntityUid++}`, cfg, candX, candY);
      this.gameFeel.spawnShockwave(candX, candY, 26, WUXING_PALETTE[cfg.element].outline, 200);
    }
  }

  private checkWaveAndRoomClear(): void {
    const room = this.currentRoom;
    if (room.cleared) {
      return;
    }
    if (room.pendingSpawns.length > 0 || this.enemySystem.aliveCount > 0) {
      return;
    }

    if (room.nextWaveCursor < room.node.template.waves.length) {
      this.queueNextWave(room);
      this.setBanner(`第 ${room.nextWaveCursor} 波妖傀现身！`, 1500);
      return;
    }

    // Room fully cleared!
    room.cleared = true;
    room.world.setCombatLocked(false);
    this.roomsCleared += 1;
    this.activeItemSystem.onRoomCleared();

    if (room.node.roomType === "boss") {
      this.bossDefeated = true;
      this.flawlessBoss = room.bossDamageTaken === 0;
      if (room.exitFormation) {
        room.exitFormation.active = true;
      }
      const bossCfg = this.bundle.enemies.get("boss_chisha_demon");
      const cx = room.world.widthPx / 2;
      const cy = room.world.heightPx / 2;
      if (bossCfg) {
        this.spawnBossClearRewards(room, bossCfg, cx, cy);
      }
      this.setBanner(
        this.flawlessBoss
          ? "无伤伏诛赤煞妖尊！赤霞本命道果已现，拾取后踏入传送阵通关"
          : "赤煞妖尊已伏诛！秘境传送阵已激活",
        4000,
      );
    } else {
      // Combat room clear drop reward
      const cx = room.world.widthPx / 2;
      const cy = room.world.heightPx / 2;
      this.spawnPickup(room, "item_spirit_stone", cx, cy, this.rng.int(4, 8));
      if (this.rng.next() < 0.35) {
        this.spawnPickup(room, "item_jade_key", cx + 18, cy, 1);
      } else if (this.rng.next() < 0.4) {
        this.spawnPickup(room, "item_spirit_heart_half", cx - 18, cy, 1);
      }
      this.setBanner("妖阵已清！石门解封", 1800);
    }
  }

  private spawnBossClearRewards(
    room: RoomRuntimeState,
    bossCfg: EnemyConfig,
    cx: number,
    cy: number,
  ): void {
    // Guaranteed flawless boss relic drop (`item_dao_fruit_floor1`)
    if (this.flawlessBoss && bossCfg.lootTable.flawlessBossDropItemId) {
      this.spawnPickup(room, bossCfg.lootTable.flawlessBossDropItemId, cx, cy - 12, 1);
    }

    // Normal boss drops
    let offset = 0;
    for (const drop of bossCfg.lootTable.drops) {
      if (this.rng.next() <= drop.chance) {
        const count = this.rng.int(drop.minCount ?? 1, drop.maxCount ?? 1);
        for (let i = 0; i < count; i++) {
          this.spawnPickup(room, drop.itemId, cx - 22 + offset * 22, cy + 16, 1);
          offset += 1;
        }
      }
    }

    const coinReward = this.rng.int(bossCfg.lootTable.coinMin, bossCfg.lootTable.coinMax);
    if (coinReward > 0) {
      this.spawnPickup(room, "item_spirit_stone", cx + 24, cy - 10, coinReward);
    }
  }

  private syncOpenedSecretNeighborDoors(room: RoomRuntimeState): void {
    for (const door of room.world.doors) {
      if (!door.isSecret || !door.secretOpened) continue;
      const neighbor = this.rooms.get(door.targetRoomId);
      if (!neighbor) continue;
      neighbor.world.openSecretWalls();
    }
  }

  private handleInteractPress(): void {
    const pPos = { x: this.player.x, y: this.player.y };

    // 1. Flip nearest stone table / talisman screen
    const flip = this.currentRoom.tableSystem.tryFlipNearest(
      pPos,
      this.projectilePool,
      this.player.lastMoveDir,
    );
    if (flip.flipped && flip.table) {
      this.emitAudioEvent({ type: "table_flip" });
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
        () => this.rng.next(),
      );
      this.gameFeel.triggerDirectionalShake(0, 1, 2.5, 80);
      return;
    }

    // 2. Open nearest spirit chest
    for (const chest of this.currentRoom.chests) {
      if (chest.opened) continue;
      if (Math.hypot(this.player.x - chest.x, this.player.y - chest.y) <= 34) {
        if (chest.locked) {
          if (this.keys < 1) {
            this.setBanner("秘境玉钥不足，无法开启灵宝匣", 2000);
            return;
          }
          this.keys -= 1;
          chest.locked = false;
        }
        chest.opened = true;
        this.emitAudioEvent({ type: "chest_open" });
        this.spawnChestReward(this.currentRoom, chest);
        this.gameFeel.spawnShockwave(chest.x, chest.y, 44, PALETTE.ui.accent, 220);
        return;
      }
    }

    // 3. Purchase from nearest shop pedestal
    for (const offer of this.currentRoom.shopOffers) {
      if (offer.sold) continue;
      if (Math.hypot(this.player.x - offer.x, this.player.y - offer.y) <= 34) {
        const finalPrice = Math.max(
          1,
          Math.round(offer.priceCoins * (1 - Math.min(0.5, this.modifiers.shopDiscountRatio))),
        );
        if (this.coins < finalPrice) {
          this.setBanner(`灵石不足（需 ${finalPrice} 灵石，当前 ${this.coins}）`, 2000);
          return;
        }
        this.coins -= finalPrice;
        offer.sold = true;
        this.emitAudioEvent({ type: "pickup" });
        if (offer.weaponId) {
          this.grantWeaponById(offer.weaponId);
        } else if (offer.itemId) {
          this.grantItemById(offer.itemId, 1, true);
        }
        this.setBanner(`购得「${offer.name}」(-${finalPrice} 灵石)`, 2200);
        this.gameFeel.spawnShockwave(offer.x, offer.y, 32, WUXING_PALETTE.water.outline, 180);
        return;
      }
    }

    // 4. Interact with Dao Altar
    for (const altar of this.currentRoom.altars) {
      if (altar.used) continue;
      if (Math.hypot(this.player.x - altar.x, this.player.y - altar.y) <= 36) {
        altar.used = true;
        this.emitAudioEvent({ type: "pickup" });
        if (!this.characterConfig.stats.armorOnly && this.player.halfHearts < this.player.maxHalfHearts) {
          this.player.halfHearts = Math.min(this.player.maxHalfHearts, this.player.halfHearts + 2);
        } else {
          this.player.armor += 1;
        }
        this.blankSystem.addBlanks(1);
        this.setBanner("参悟悟道古坛！气血/罡气回复并获破阵符 +1", 2600);
        this.gameFeel.spawnShockwave(altar.x, altar.y, 56, WUXING_PALETTE.wood.outline, 260);
        return;
      }
    }

    // 5. Enter active Boss Exit Formation
    const exit = this.currentRoom.exitFormation;
    if (exit && exit.active && Math.hypot(this.player.x - exit.x, this.player.y - exit.y) <= 34) {
      this.gamePhase = "victory";
      this.emitAudioEvent({ type: "victory" });
      this.setBanner("破界通关第一重秘境！", 4000);
    }
  }

  private spawnChestReward(room: RoomRuntimeState, chest: SpiritChestRuntime): void {
    const dropY = chest.y + 18;
    if (chest.propType === "chest_artifact") {
      const nextWeaponId = this.weaponDropQueue.shift();
      if (nextWeaponId) {
        const wpn = this.bundle.weapons.get(nextWeaponId);
        if (wpn) {
          room.pickups.push({
            id: `pickup_${this.nextEntityUid++}`,
            x: chest.x,
            y: dropY,
            itemId: null,
            weaponId: wpn.id,
            spriteId: wpn.spriteId,
            name: wpn.name,
            amount: 1,
            pickupDelayMs: 250,
          });
          this.setBanner(`开启法器匣！现出法器「${wpn.name}」`, 2400);
          return;
        }
      }
      this.spawnPickup(room, "item_ammo_pouch", chest.x, dropY, 1);
      this.setBanner("开启法器匣！获得聚灵囊", 2000);
      return;
    }

    const nextPassiveId = this.treasureDropQueue.shift();
    if (nextPassiveId && this.bundle.items.has(nextPassiveId)) {
      this.spawnPickup(room, nextPassiveId, chest.x, dropY, 1);
      const item = this.bundle.items.get(nextPassiveId)!;
      this.setBanner(`开启法宝匣！现出法宝「${item.name}」`, 2400);
      return;
    }
    this.spawnPickup(room, "item_qi_armor", chest.x - 10, dropY, 1);
    this.spawnPickup(room, "item_blank_talisman", chest.x + 10, dropY, 1);
    this.setBanner("开启法宝匣！获得护体罡气与破阵符", 2200);
  }

  public spawnPickup(
    room: RoomRuntimeState,
    itemId: string,
    x: number,
    y: number,
    amount = 1,
    pickupDelayMs = 0,
  ): DroppedPickupRuntime | null {
    const item = this.bundle.items.get(itemId);
    if (!item) return null;
    const pickup: DroppedPickupRuntime = {
      id: `pickup_${this.nextEntityUid++}`,
      x,
      y,
      itemId: item.id,
      weaponId: null,
      spriteId: item.spriteId,
      name: item.name,
      amount,
      pickupDelayMs,
    };
    room.pickups.push(pickup);
    return pickup;
  }

  private stepPickupsAndExit(dtMs: number): void {
    const room = this.currentRoom;

    for (let i = room.pickups.length - 1; i >= 0; i--) {
      const p = room.pickups[i]!;
      if (p.pickupDelayMs > 0) {
        p.pickupDelayMs = Math.max(0, p.pickupDelayMs - dtMs);
        continue;
      }
      if (Math.hypot(this.player.x - p.x, this.player.y - p.y) > 16) {
        continue;
      }

      let collected = false;
      if (p.weaponId) {
        collected = this.grantWeaponById(p.weaponId);
      } else if (p.itemId) {
        collected = this.grantItemById(p.itemId, p.amount, false);
      }

      if (collected) {
        this.emitAudioEvent({ type: "pickup" });
        room.pickups.splice(i, 1);
      }
    }

    const exit = room.exitFormation;
    if (exit && exit.active && Math.hypot(this.player.x - exit.x, this.player.y - exit.y) <= 14) {
      // Do not prematurely end run if Dao Fruit is still lying on the floor uncollected
      const hasDaoFruitOnFloor = room.pickups.some((p) => p.itemId === "item_dao_fruit_floor1");
      if (!hasDaoFruitOnFloor) {
        this.gamePhase = "victory";
        this.emitAudioEvent({ type: "victory" });
        this.setBanner("破界通关第一重秘境！", 4000);
      }
    }
  }

  public grantWeaponById(weaponId: string): boolean {
    const wpn = this.bundle.weapons.get(weaponId);
    if (!wpn) return false;
    const added = this.weaponSystem.addWeapon(wpn, true);
    this.setBanner(
      added ? `获得法器「${wpn.name}」！` : `「${wpn.name}」灵力已补满`,
      2200,
    );
    return true;
  }

  public grantItemById(itemId: string, amount = 1, forceConsume = false): boolean {
    const item = this.bundle.items.get(itemId);
    if (!item) return false;

    if (item.itemType === "pickup" && item.pickupConfig) {
      const total = item.pickupConfig.amount * Math.max(1, amount);
      switch (item.pickupConfig.resource) {
        case "half_heart": {
          if (this.characterConfig.stats.armorOnly) {
            if (!forceConsume) return false;
            return true;
          }
          if (!forceConsume && this.player.halfHearts >= this.player.maxHalfHearts) {
            return false;
          }
          this.player.halfHearts = Math.min(
            this.player.maxHalfHearts,
            this.player.halfHearts + total,
          );
          this.setBanner(`拾取「${item.name}」气血 +${total / 2}`, 1600);
          return true;
        }
        case "armor":
          this.player.armor += total;
          this.setBanner(`拾取「${item.name}」护体罡气 +${total}`, 1600);
          return true;
        case "blank":
          this.blankSystem.addBlanks(total);
          this.setBanner(`拾取「${item.name}」破阵符 +${total}`, 1600);
          return true;
        case "key":
          this.keys += total;
          this.setBanner(`拾取「${item.name}」玉钥 +${total}`, 1600);
          return true;
        case "coin":
          this.coins += total;
          return true;
        case "ammo_current": {
          const restored = this.weaponSystem.refillAmmoPercent(total, false);
          if (restored <= 0 && !forceConsume) {
            return false;
          }
          this.setBanner(`拾取「${item.name}」法器灵力已补充`, 1600);
          return true;
        }
        case "ammo_all": {
          const restored = this.weaponSystem.refillAmmoPercent(total, true);
          if (restored <= 0 && !forceConsume) {
            return false;
          }
          this.setBanner(`拾取「${item.name}」全法器灵力已补充`, 1600);
          return true;
        }
      }
    }

    if (item.itemType === "active" && item.activeConfig) {
      this.activeItemSystem.equip(item, true);
      this.setBanner(`装备主动法宝「${item.name}」`, 2200);
      return true;
    }

    // Passive or Relic (including `item_dao_fruit_floor1`)
    this.applyPassiveOrRelicItem(item, true);
    return true;
  }

  private applyPassiveOrRelicItem(item: ItemConfig, showBanner: boolean): void {
    this.ownedPassiveItems.push(item);

    let gainedMaxHearts = 0;
    for (const mod of item.statModifiers) {
      switch (mod.stat) {
        case "maxHalfHearts": {
          const delta = mod.op === "add" ? Math.round(mod.value) : 0;
          if (this.characterConfig.stats.armorOnly) {
            this.player.armor += Math.max(1, Math.round(delta / 2));
          } else {
            this.player.maxHalfHearts = Math.max(2, this.player.maxHalfHearts + delta);
            this.player.halfHearts = Math.min(
              this.player.maxHalfHearts,
              this.player.halfHearts + Math.max(0, delta),
            );
          }
          gainedMaxHearts += delta / 2;
          break;
        }
        case "armor":
          this.player.armor += Math.round(mod.value);
          break;
        case "damageMultiplier":
          this.modifiers.damageMultiplier = this.applyNumericOp(
            this.modifiers.damageMultiplier,
            mod.op,
            mod.value,
          );
          break;
        case "fireRateMultiplier":
          this.modifiers.fireRateMultiplier = this.applyNumericOp(
            this.modifiers.fireRateMultiplier,
            mod.op,
            mod.value,
          );
          break;
        case "reloadTimeMultiplier":
          this.modifiers.reloadTimeMultiplier = this.applyNumericOp(
            this.modifiers.reloadTimeMultiplier,
            mod.op,
            mod.value,
          );
          break;
        case "spreadMultiplier":
          this.modifiers.spreadMultiplier = this.applyNumericOp(
            this.modifiers.spreadMultiplier,
            mod.op,
            mod.value,
          );
          break;
        case "moveSpeed":
          this.modifiers.moveSpeedMultiplier = this.applyNumericOp(
            this.modifiers.moveSpeedMultiplier,
            mod.op,
            mod.value,
          );
          break;
        case "projectileSpeedMultiplier":
          this.modifiers.projectileSpeedMultiplier = this.applyNumericOp(
            this.modifiers.projectileSpeedMultiplier,
            mod.op,
            mod.value,
          );
          break;
        case "shopDiscountRatio":
          this.modifiers.shopDiscountRatio = this.applyNumericOp(
            this.modifiers.shopDiscountRatio,
            mod.op,
            mod.value,
          );
          break;
        case "counterMultiplierBonus":
          this.modifiers.counterMultiplierBonus = this.applyNumericOp(
            this.modifiers.counterMultiplierBonus,
            mod.op,
            mod.value,
          );
          break;
        case "reactionDamageBonus":
          this.modifiers.reactionDamageBonus = this.applyNumericOp(
            this.modifiers.reactionDamageBonus,
            mod.op,
            mod.value,
          );
          break;
        case "projectilePierce":
          this.modifiers.projectilePierceBonus += Math.round(mod.value);
          break;
        case "projectileBounce":
          this.modifiers.projectileBounceBonus += Math.round(mod.value);
          break;
      }
    }

    if (item.reactionModifiers && item.reactionModifiers.length > 0) {
      this.reactionModifiers.push(...item.reactionModifiers);
    }

    if (showBanner) {
      if (item.cultivationCategory === "dao_fruit" || item.id === "item_dao_fruit_floor1") {
        this.setBanner(
          `获得本命道果「${item.name}」！最大气血 +${Math.max(1, Math.round(gainedMaxHearts))}`,
          3200,
        );
      } else {
        this.setBanner(`获得法宝「${item.name}」！`, 2200);
      }
    }
  }

  private applyNumericOp(current: number, op: "add" | "multiply" | "set", value: number): number {
    if (op === "add") return current + value;
    if (op === "multiply") return current * value;
    return value;
  }

  private getWeaponStatModifiers(): WeaponStatModifiers {
    return {
      reloadTimeMultiplier: this.modifiers.reloadTimeMultiplier,
      spreadMultiplier: this.modifiers.spreadMultiplier,
      fireRateMultiplier: this.modifiers.fireRateMultiplier,
    };
  }

  private getEffectiveElementalBonuses(): CharacterElementalBonuses {
    const base = this.characterConfig.elementalBonuses;
    return {
      damageBonusByElement: base.damageBonusByElement,
      counterMultiplierBonus:
        (base.counterMultiplierBonus ?? 0) + this.modifiers.counterMultiplierBonus,
      reactionDamageBonus:
        (base.reactionDamageBonus ?? 0) + this.modifiers.reactionDamageBonus,
      shieldBreakBonus: base.shieldBreakBonus ?? 0,
    };
  }

  private getSolidBlockers(isAirborne: boolean): Rect[] {
    const rects = this.currentRoom.tableSystem.getMovementBlockers(isAirborne);
    for (const pillar of this.currentRoom.pillars) {
      rects.push({
        x: pillar.x,
        y: pillar.y,
        width: pillar.widthPx,
        height: pillar.heightPx,
      });
    }
    for (const f of this.currentRoom.furnaces) {
      if (f.destroyed) continue;
      rects.push({
        x: f.x - 10,
        y: f.y - 10,
        width: 20,
        height: 20,
      });
    }
    return rects;
  }

  private stepFurnaces(dtMs: number): void {
    for (const f of this.currentRoom.furnaces) {
      if (f.hitFlashMs > 0) {
        f.hitFlashMs = Math.max(0, f.hitFlashMs - dtMs);
      }
    }
  }

  private explodeFurnace(furnace: AlchemyFurnaceRuntime): void {
    if (furnace.destroyed) return;
    furnace.destroyed = true;
    furnace.durability = 0;

    const blastRadius = 72;
    this.emitAudioEvent({ type: "element_reaction", reactionId: "furnace_blast" });
    this.gameFeel.spawnShockwave(furnace.x, furnace.y, blastRadius, WUXING_PALETTE.fire.outline, 260);
    this.gameFeel.spawnSpriteEffect({
      spriteId: "spr_vfx_react_fenlin",
      animation: "vfx_play",
      x: furnace.x,
      y: furnace.y,
      durationMs: 320,
      frameCount: 4,
      fallbackColor: WUXING_PALETTE.fire.outline,
      fallbackRadiusPx: 32,
    });
    this.gameFeel.spawnDebris(
      furnace.x,
      furnace.y,
      0,
      -1,
      WUXING_PALETTE.fire.outline,
      12,
      () => this.rng.next(),
    );
    this.gameFeel.triggerDirectionalShake(0, 1, 5.5, 160);
    this.gameFeel.triggerHitstop(24);
    this.setBanner("丹炉爆裂！赤焰席卷四方", 1800);

    // Damage enemies in blast radius & attach fire mark
    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive) continue;
      const dist = Math.hypot(enemy.x - furnace.x, enemy.y - furnace.y);
      if (dist > blastRadius + Math.max(enemy.halfW, enemy.halfH)) continue;

      const elemDmg = this.elementEngine.computeElementalDamage({
        baseDamage: 45,
        attackElement: "fire",
        targetElement: enemy.element,
        attackerBonuses: this.getEffectiveElementalBonuses(),
        shield:
          enemy.config.elementalShield && enemy.shieldHp > 0
            ? {
                element: enemy.config.elementalShield.element,
                currentHp: enemy.shieldHp,
                counterBreakMultiplier: enemy.config.elementalShield.counterBreakMultiplier,
                staggerOnBreakMs: enemy.config.elementalShield.staggerOnBreakMs,
              }
            : null,
      });

      if (elemDmg.shieldDamage > 0) {
        enemy.shieldHp = elemDmg.remainingShieldHp;
        if (elemDmg.shieldBroken) {
          enemy.interruptAttack(elemDmg.staggerOnBreakMs);
        }
      }

      const nx = dist > 1e-4 ? (enemy.x - furnace.x) / dist : 1;
      const ny = dist > 1e-4 ? (enemy.y - furnace.y) / dist : 0;
      const killed = enemy.takeDamage(elemDmg.bodyDamage, nx * 160, ny * 160);
      this.activeItemSystem.addDamageCharge(elemDmg.bodyDamage + elemDmg.shieldDamage);

      if (enemy.alive) {
        const st = this.elementEngine.processElementStatus({
          targetState: enemy.elementState,
          incoming: { element: "fire", durationMs: 4000, stacks: 1 },
          triggerDamage: Math.max(10, elemDmg.bodyDamage),
          attackerBonuses: this.getEffectiveElementalBonuses(),
          reactionModifiers: this.reactionModifiers,
        });
        if (st.action === "reacted" && st.reaction) {
          const rk = this.executeReactionEffect(enemy, st.reaction);
          if (rk) this.onEnemyDefeated(enemy);
        }
      } else if (killed) {
        this.onEnemyDefeated(enemy);
      }
    }

    // Hurt player if standing right next to blast and not invulnerable
    if (
      !this.dodgeRoll.isInvulnerable &&
      this.player.hurtInvulnMs <= 0 &&
      Math.hypot(this.player.x - furnace.x, this.player.y - furnace.y) <= 48
    ) {
      this.applyPlayerDamage(1);
    }

    // Spawn lingering fire zone if furnace was near spirit oil
    this.igniteOilAt(furnace.x, furnace.y);
  }

  private igniteOilAt(x: number, y: number): void {
    const ch = this.currentRoom.world.getTileAtWorld(x, y);
    if (!this.currentRoom.world.isSpiritOilTile(ch)) {
      return;
    }
    const alreadyBurning = this.activeHazardZones.some(
      (z) => z.reactionId === "oil_fire" && Math.hypot(z.x - x, z.y - y) < 32,
    );
    if (alreadyBurning) return;

    this.activeHazardZones.push({
      id: `zone_${this.nextZoneId++}`,
      reactionId: "oil_fire",
      x,
      y,
      radiusPx: 40,
      damagePerTick: 6,
      tickIntervalMs: 450,
      tickAccumulatorMs: 0,
      remainingMs: 3600,
      color: PALETTE.elementVfx.rongyan,
    });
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
            const died = enemy.takeDamage(zone.damagePerTick);
            this.activeItemSystem.addDamageCharge(zone.damagePerTick);
            if (died) {
              this.onEnemyDefeated(enemy);
            }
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

      // Wall & Pillar collision (with bounce + secret wall crack detection)
      const hitPillar = this.currentRoom.pillars.some((pillar) =>
        circleIntersectsRect(nextX, nextY, p.radiusPx, {
          x: pillar.x,
          y: pillar.y,
          width: pillar.widthPx,
          height: pillar.heightPx,
        }),
      );
      const hitWall = this.currentRoom.world.circleHitsWall(nextX, nextY, p.radiusPx);

      if (hitWall || hitPillar) {
        if (hitWall && p.faction === "player" && p.config.canDetectSecretWall) {
          if (this.currentRoom.world.revealSecretWallNear(nextX, nextY)) {
            this.setBanner("发现灵脉裂纹！施放破阵符 [Q] 震开暗门", 2500);
          }
        }

        if (p.remainingBounces > 0) {
          p.remainingBounces -= 1;
          const hitX = this.currentRoom.world.circleHitsWall(nextX, prevY, p.radiusPx);
          const hitY = this.currentRoom.world.circleHitsWall(prevX, nextY, p.radiusPx);
          if (hitX) p.vx = -p.vx;
          if (hitY) p.vy = -p.vy;
          if (!hitX && !hitY) {
            p.vx = -p.vx;
            p.vy = -p.vy;
          }
          this.gameFeel.spawnDebris(
            prevX,
            prevY,
            -p.vx,
            -p.vy,
            p.config.outlineColor,
            3,
            () => this.rng.next(),
          );
        } else {
          this.gameFeel.spawnDebris(
            prevX,
            prevY,
            -p.vx,
            -p.vy,
            p.config.outlineColor,
            4,
            () => this.rng.next(),
          );
          this.projectilePool.release(p);
        }
        continue;
      }

      p.x = nextX;
      p.y = nextY;

      // Fire projectile flying over spirit oil ignites it
      if (p.config.element === "fire") {
        this.igniteOilAt(p.x, p.y);
      }

      // Alchemy furnace hit detection
      let hitFurnace = false;
      for (const f of this.currentRoom.furnaces) {
        if (f.destroyed || p.hitEntityIds.has(f.id)) continue;
        if (Math.hypot(p.x - f.x, p.y - f.y) <= f.radiusPx + p.radiusPx) {
          p.hitEntityIds.add(f.id);
          f.durability -= 1;
          f.hitFlashMs = 45;
          if (f.durability <= 0) {
            this.explodeFurnace(f);
          }
          if (p.remainingPierce > 0) {
            p.remainingPierce -= 1;
          } else {
            this.projectilePool.release(p);
            hitFurnace = true;
          }
          break;
        }
      }
      if (hitFurnace || !p.active) continue;

      // Flipped stone table cover collision (passes player bullets freely!)
      const tableHit = this.currentRoom.tableSystem.resolveProjectileHit(p, this.projectilePool);
      if (tableHit.hitTable) {
        this.gameFeel.spawnDebris(
          p.x,
          p.y,
          -p.vx,
          -p.vy,
          PALETTE.actor.table,
          tableHit.destroyedTable ? 10 : 4,
          () => this.rng.next(),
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
    const activeBuffBonus = this.activeItemSystem.getDamageMultiplierBonus(p.config.element);
    const totalStatDmgMult = this.modifiers.damageMultiplier * (1 + activeBuffBonus);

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
          attackerBonuses: this.getEffectiveElementalBonuses(),
          statDamageMultiplier: totalStatDmgMult,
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
          this.activeItemSystem.addDamageCharge(elemDamage.shieldDamage);

          if (elemDamage.shieldBroken) {
            this.emitAudioEvent({
              type: "shield_break",
              countered: elemDamage.shieldRelation === "counter",
            });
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
            this.setBanner(
              formatShieldBreakBanner(
                p.config.element,
                shieldCfg?.element ?? null,
                elemDamage.shieldRelation,
              ),
              1800,
            );
          }
        }

        if (!elemDamage.shieldBroken) {
          this.emitAudioEvent({
            type: "enemy_hit",
            countered:
              elemDamage.bodyRelation === "counter" || elemDamage.shieldRelation === "counter",
          });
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
          this.activeItemSystem.addDamageCharge(elemDamage.bodyDamage);
        }

        // Process WuXing element mark & dual-element reaction
        if (enemy.alive && p.config.applyElementStatus) {
          const triggerBase =
            elemDamage.bodyDamage > 0 ? elemDamage.bodyDamage : elemDamage.rawDamage;
          const statusRes = this.elementEngine.processElementStatus({
            targetState: enemy.elementState,
            incoming: p.config.applyElementStatus,
            triggerDamage: triggerBase,
            attackerBonuses: this.getEffectiveElementalBonuses(),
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
          () => this.rng.next(),
        );

        const activeWeaponHitstop = this.weaponSystem.activeSlot.config.hitstopMs ?? 0;
        if (killed) {
          this.onEnemyDefeated(enemy);
          this.gameFeel.triggerHitstop(
            enemy.config.isBoss ? 100 : Math.max(30, activeWeaponHitstop),
          );
          this.gameFeel.triggerDirectionalShake(
            p.vx,
            p.vy,
            enemy.config.isBoss ? 7 : 3.5,
            enemy.config.isBoss ? 220 : 95,
          );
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

  private onEnemyDefeated(enemy: EnemyEntity): void {
    this.enemiesDefeated += 1;
    if (enemy.config.isBoss) {
      this.emitAudioEvent({ type: "boss_kill" });
    }

    // Optional death projectile ring
    if (enemy.config.deathProjectile) {
      const projCfg = this.bundle.projectiles.get(enemy.config.deathProjectile.projectileId);
      if (projCfg) {
        const n = enemy.config.deathProjectile.bulletCount;
        for (let i = 0; i < n; i++) {
          const angle = (i / n) * Math.PI * 2;
          this.projectilePool.acquire({
            config: projCfg,
            ownerId: enemy.id,
            x: enemy.x,
            y: enemy.y,
            angleRad: angle,
          });
        }
      }
    }

    // Regular enemy loot drops (Boss drops are handled on boss room clear)
    if (!enemy.config.isBoss) {
      const loot = enemy.config.lootTable;
      const coinAmt = this.rng.int(loot.coinMin, loot.coinMax);
      if (coinAmt > 0) {
        this.spawnPickup(this.currentRoom, "item_spirit_stone", enemy.x, enemy.y, coinAmt);
      }
      for (const drop of loot.drops) {
        if (this.rng.next() <= drop.chance) {
          const cnt = this.rng.int(drop.minCount ?? 1, drop.maxCount ?? 1);
          this.spawnPickup(this.currentRoom, drop.itemId, enemy.x + 8, enemy.y, cnt);
        }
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
    this.emitAudioEvent({ type: "element_reaction", reactionId: reaction.reactionId });

    this.setBanner(
      `${reaction.name} (${WUXING_PALETTE[reaction.elements[0]].label}+${WUXING_PALETTE[reaction.elements[1]].label})`,
      1800,
    );
    this.pushReactionBadge(
      reaction.reactionId,
      reaction.name,
      Math.max(1500, reaction.durationMs),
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
        this.activeItemSystem.addDamageCharge(reaction.reactionDamage);
        if (t.id === primaryTarget.id && died) {
          primaryKilled = true;
        } else if (died) {
          this.onEnemyDefeated(t);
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
        this.activeItemSystem.addDamageCharge(reaction.reactionDamage);
        if (t.id === primaryTarget.id && died) {
          primaryKilled = true;
        } else if (died) {
          this.onEnemyDefeated(t);
        }
      }
      if (reaction.healHalfHearts > 0 && !this.characterConfig.stats.armorOnly) {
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
        this.activeItemSystem.addDamageCharge(reaction.reactionDamage);
        if (t.id === primaryTarget.id && died) {
          primaryKilled = true;
        } else if (died) {
          this.onEnemyDefeated(t);
        }
      }
      if (reaction.armorGrantAmount > 0) {
        this.player.armor += reaction.armorGrantAmount;
      }
    }

    return primaryKilled;
  }

  private pushReactionBadge(id: string, name: string, durationMs: number): void {
    const existing = this.activeReactionBadges.find((b) => b.id === id);
    if (existing) {
      existing.remainingMs = durationMs;
      existing.durationMs = durationMs;
      return;
    }
    this.activeReactionBadges.push({
      id,
      name,
      remainingMs: durationMs,
      durationMs,
    });
  }

  private setBanner(text: string, durationMs = 2000): void {
    this.bannerText = text;
    this.bannerRemainingMs = durationMs;
  }

  private stepBannersAndBadges(dtMs: number): void {
    if (this.bannerRemainingMs > 0) {
      this.bannerRemainingMs = Math.max(0, this.bannerRemainingMs - dtMs);
      if (this.bannerRemainingMs <= 0) {
        this.bannerText = null;
      }
    }

    for (let i = this.activeReactionBadges.length - 1; i >= 0; i--) {
      const b = this.activeReactionBadges[i]!;
      b.remainingMs -= dtMs;
      if (b.remainingMs <= 0) {
        this.activeReactionBadges.splice(i, 1);
      }
    }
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

  private renderExitFormation(renderer: IRenderer): void {
    const exit = this.currentRoom.exitFormation;
    if (!exit) return;

    renderer.drawSprite({
      spriteId: "spr_prop_realm_fixtures",
      animation: "exit_formation",
      frameIndex: 0,
      x: exit.x,
      y: exit.y,
      alpha: exit.active ? 1 : 0.35,
      fallbackOverride: {
        shape: "circle",
        fillColor: exit.active ? "#38BDF8" : "#334155",
        outlineColor: exit.active ? "#F5D042" : "#64748B",
        widthPx: 24,
        heightPx: 24,
      },
    });
    if (exit.active) {
      const pulse = 13 + Math.sin(this.tickCounter * 0.14) * 3;
      renderer.drawRing({
        x: exit.x,
        y: exit.y,
        radius: pulse,
        strokeColor: "#F5D042",
        lineWidth: 2,
        alpha: 0.85,
      });
    }
  }

  private renderRoomProps(renderer: IRenderer): void {
    const room = this.currentRoom;

    // Pillars
    for (const pillar of room.pillars) {
      renderer.drawSprite({
        spriteId: "spr_prop_realm_fixtures",
        animation: "pillar",
        frameIndex: 0,
        x: pillar.x + pillar.widthPx / 2,
        y: pillar.y + pillar.heightPx / 2,
        fallbackOverride: {
          shape: "rect",
          fillColor: PALETTE.background.wallTop,
          outlineColor: PALETTE.background.wallBorder,
          widthPx: pillar.widthPx,
          heightPx: pillar.heightPx,
        },
      });
    }

    // Flippable stone tables & talisman screens (real PNG sprites!)
    const nearestTable = room.tableSystem.findNearestFlippable({
      x: this.player.x,
      y: this.player.y,
    });
    for (const table of room.tableSystem.allTables) {
      const isScreen = table.propType === "talisman_screen";
      const spriteId = isScreen ? "spr_prop_talisman_screen" : "spr_prop_stone_table";
      const ratio = table.durability / Math.max(1, table.maxDurability);

      let animation = "intact";
      let flipX = false;
      if (table.state === "DESTROYED") {
        animation = "destroyed";
      } else if (table.state === "FLIPPED_COVER") {
        if (isScreen) {
          animation = "flipped";
        } else if (ratio <= 0.45) {
          animation = "damaged";
        } else if (table.flipDirection === "north") {
          animation = "flipped_north";
        } else if (table.flipDirection === "south") {
          animation = "flipped_south";
        } else {
          animation = "flipped_side";
          flipX = table.flipDirection === "west";
        }
      }

      renderer.drawSprite({
        spriteId,
        animation,
        frameIndex: 0,
        x: table.x,
        y: table.y,
        flipX,
        alpha: table.state === "DESTROYED" ? 0.65 : 1,
        flashWhite: table.hitFlashMs > 0,
        outlineOverride: nearestTable?.id === table.id ? PALETTE.ui.accent : undefined,
        fallbackOverride: {
          shape: "rect",
          fillColor:
            table.state === "DESTROYED"
              ? PALETTE.actor.tableOutline
              : table.state === "FLIPPED_COVER"
                ? PALETTE.actor.tableFlipped
                : PALETTE.actor.table,
          outlineColor:
            nearestTable?.id === table.id ? PALETTE.ui.accent : PALETTE.actor.tableOutline,
          widthPx: table.widthPx,
          heightPx: table.heightPx,
        },
      });

      if (table.state === "FLIPPED_COVER") {
        const rect = getTableRect(table);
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

    // Alchemy furnaces
    const furnaceFrame = Math.floor(this.tickCounter / 10) % 2;
    for (const f of room.furnaces) {
      renderer.drawSprite({
        spriteId: "spr_prop_alchemy_furnace",
        animation: f.destroyed ? "destroyed" : "idle",
        frameIndex: f.destroyed ? 0 : furnaceFrame,
        x: f.x,
        y: f.y,
        flashWhite: f.hitFlashMs > 0,
        alpha: f.destroyed ? 0.65 : 1,
        fallbackOverride: {
          shape: "circle",
          fillColor: f.destroyed ? "#334155" : "#B45309",
          outlineColor: WUXING_PALETTE.fire.outline,
          widthPx: 22,
          heightPx: 22,
        },
      });
    }

    // Spirit chests
    for (const chest of room.chests) {
      const anim =
        chest.propType === "chest_artifact"
          ? chest.opened
            ? "artifact_open"
            : "artifact_closed"
          : chest.opened
            ? "treasure_open"
            : "treasure_closed";
      const near =
        !chest.opened && Math.hypot(this.player.x - chest.x, this.player.y - chest.y) <= 34;

      renderer.drawSprite({
        spriteId: "spr_prop_spirit_chest",
        animation: anim,
        frameIndex: 0,
        x: chest.x,
        y: chest.y,
        outlineOverride: near ? PALETTE.ui.accent : undefined,
        fallbackOverride: {
          shape: "rect",
          fillColor: chest.propType === "chest_artifact" ? "#D97706" : "#059669",
          outlineColor: near ? PALETTE.ui.accent : "#0F172A",
          widthPx: 22,
          heightPx: 20,
        },
      });
    }

    // Shop pedestals & items
    for (const offer of room.shopOffers) {
      renderer.drawSprite({
        spriteId: "spr_prop_realm_fixtures",
        animation: "shop_pedestal",
        frameIndex: 0,
        x: offer.x,
        y: offer.y,
        fallbackOverride: {
          shape: "rect",
          fillColor: "#475569",
          outlineColor: "#0F172A",
          widthPx: 24,
          heightPx: 24,
        },
      });
      if (!offer.sold) {
        const bob = Math.sin(this.tickCounter * 0.1 + offer.x) * 1.5;
        renderer.drawSprite({
          spriteId: offer.spriteId,
          animation: "idle",
          frameIndex: Math.floor(this.tickCounter / 10) % 2,
          x: offer.x,
          y: offer.y - 8 + bob,
          fallbackOverride: {
            shape: "diamond",
            fillColor: PALETTE.ui.accent,
            outlineColor: "#0F172A",
            widthPx: 14,
            heightPx: 14,
          },
        });
      }
    }

    // Dao Altars
    for (const altar of room.altars) {
      renderer.drawSprite({
        spriteId: "spr_prop_realm_fixtures",
        animation: "dao_altar",
        frameIndex: 0,
        x: altar.x,
        y: altar.y,
        alpha: altar.used ? 0.55 : 1,
        fallbackOverride: {
          shape: "diamond",
          fillColor: altar.used ? "#475569" : "#34D399",
          outlineColor: "#F5D042",
          widthPx: 24,
          heightPx: 24,
        },
      });
    }
  }

  private renderPickups(renderer: IRenderer): void {
    const frame = Math.floor(this.tickCounter / 10) % 2;
    for (const p of this.currentRoom.pickups) {
      const bob = Math.sin(this.tickCounter * 0.12 + p.x * 0.1) * 2;
      renderer.drawCircle({
        x: p.x,
        y: p.y + 6,
        radius: 5,
        fillColor: "#000000",
        alpha: 0.3,
      });
      renderer.drawSprite({
        spriteId: p.spriteId,
        animation: "idle",
        frameIndex: frame,
        x: p.x,
        y: p.y + bob,
        fallbackOverride: {
          shape: "diamond",
          fillColor: p.itemId === "item_dao_fruit_floor1" ? "#F5D042" : "#38BDF8",
          outlineColor: "#0F172A",
          widthPx: 14,
          heightPx: 14,
        },
      });
    }
  }

  private renderEnemies(renderer: IRenderer): void {
    for (const enemy of this.enemySystem.allEnemies) {
      if (!enemy.alive && enemy.deathAnimRemainingMs <= 0) continue;

      // Ground marker telegraph (Boss summon_wood_guards)
      if (
        enemy.alive &&
        enemy.aiState === "TELEGRAPH" &&
        enemy.activePattern?.telegraphStyle === "ground_marker"
      ) {
        renderer.drawRing({
          x: enemy.x,
          y: enemy.y,
          radius: 36 + Math.sin(this.tickCounter * 0.3) * 4,
          strokeColor: WUXING_PALETTE.wood.outline,
          lineWidth: 2,
          alpha: 0.85,
        });
      }

      // Sniper / Boss Dash red telegraph laser sight line
      const laser = enemy.getTelegraphLaserLine(480);
      if (laser) {
        const imminent = laser.progress > 0.75;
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

      // Active WuXing elemental shield ring
      if (enemy.alive && enemy.shieldHp > 0 && enemy.shieldElement) {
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

      const animState = enemy.getAnimationState();
      const flipX = Math.cos(enemy.facingAngleRad) < 0;

      renderer.drawSprite({
        spriteId: enemy.config.spriteId,
        animation: animState.animation,
        frameIndex: animState.frameIndex,
        x: enemy.x,
        y: enemy.y,
        flipX,
        alpha: enemy.alive ? 1 : Math.max(0.2, enemy.deathAnimRemainingMs / 240),
        flashWhite: enemy.hitFlashMs > 0,
        facingAngleRad: enemy.facingAngleRad,
      });

      if (!enemy.alive) continue;

      // Overhead WuXing mark diamond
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

      // Regular enemy overhead HP/shield bar (Boss uses HUD Boss bar)
      if (!enemy.config.isBoss) {
        this.renderEnemyBars(renderer, enemy);
      }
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

  private resolvePlayerAnimation(): {
    animation: string;
    frameIndex: number;
    flipX: boolean;
  } {
    const facingLeft = Math.cos(this.player.facingAngleRad) < 0;
    const facingUp = Math.sin(this.player.facingAngleRad) < -0.5;

    if (this.dodgeRoll.isRolling) {
      const rollFrame = this.dodgeRoll.state === "ROLL_INVULNERABLE"
        ? Math.floor(this.playerAnimTimeMs / 75) % 2
        : 2 + (Math.floor(this.playerAnimTimeMs / 90) % 2);
      return {
        animation: "roll_down",
        frameIndex: rollFrame,
        flipX: this.dodgeRoll.direction.x < 0,
      };
    }

    if (this.player.hitFlashMs > 0) {
      return {
        animation: "hurt",
        frameIndex: Math.floor(this.playerAnimTimeMs / 80) % 2,
        flipX: facingLeft,
      };
    }

    if (this.playerIsMoving) {
      const horiz = Math.abs(this.player.lastMoveDir.x) >= Math.abs(this.player.lastMoveDir.y);
      return {
        animation: horiz ? "run_side" : "run_down",
        frameIndex: Math.floor(this.playerAnimTimeMs / 100) % 4,
        flipX: horiz ? this.player.lastMoveDir.x < 0 : facingLeft,
      };
    }

    if (facingUp) {
      return {
        animation: "idle_up",
        frameIndex: Math.floor(this.playerAnimTimeMs / 170) % 2,
        flipX: false,
      };
    }

    return {
      animation: "idle_down",
      frameIndex: Math.floor(this.playerAnimTimeMs / 170) % 4,
      flipX: facingLeft,
    };
  }

  private renderPlayer(renderer: IRenderer): void {
    const isInvulnRoll = this.dodgeRoll.state === "ROLL_INVULNERABLE";
    const isRecoveryRoll = this.dodgeRoll.state === "ROLL_RECOVERY";
    const hurtBlink =
      this.player.hurtInvulnMs > 0 && Math.floor(this.tickCounter / 4) % 2 === 0;

    // Ground shadow
    renderer.drawCircle({
      x: this.player.x,
      y: this.player.y + 9,
      radius: isInvulnRoll ? 5 : 7,
      fillColor: "#000000",
      alpha: 0.35,
    });

    // Sword Ward active aura ring
    if (this.activeItemSystem.isBuffActive) {
      renderer.drawRing({
        x: this.player.x,
        y: this.player.y,
        radius: 15 + Math.sin(this.tickCounter * 0.25) * 2,
        strokeColor: WUXING_PALETTE.metal.outline,
        lineWidth: 2,
        alpha: 0.75,
      });
    }

    const alpha = isInvulnRoll ? 0.65 : hurtBlink ? 0.5 : 1;
    const anim = this.resolvePlayerAnimation();

    renderer.drawSprite({
      spriteId: this.characterConfig.spriteId,
      animation: anim.animation,
      frameIndex: anim.frameIndex,
      x: this.player.x,
      y: isInvulnRoll ? this.player.y - 3 : this.player.y,
      flipX: anim.flipX,
      alpha,
      flashWhite: this.player.hitFlashMs > 0,
      facingAngleRad: this.player.facingAngleRad,
      outlineOverride: isInvulnRoll
        ? PALETTE.actor.playerRollOutline
        : isRecoveryRoll
          ? "#64748B"
          : undefined,
    });

    const activeSlot = this.weaponSystem.activeSlot;
    const wt = computeWeaponTransform(
      { x: this.player.x, y: this.player.y },
      this.characterConfig.weaponMountOffset,
      activeSlot.config,
      this.aimWorldPos,
      activeSlot.recoilKickPx,
    );

    const wpnAnim = this.weaponSystem.isReloading
      ? "reload"
      : activeSlot.castAnimRemainingMs > 0
        ? "cast"
        : "idle";
    const wpnFrame =
      wpnAnim === "reload"
        ? Math.floor(this.weaponSystem.reloadProgress * 4) % 4
        : wpnAnim === "cast"
          ? Math.floor((140 - activeSlot.castAnimRemainingMs) / 70) % 2
          : Math.floor(this.tickCounter / 10) % 2;

    renderer.drawWeapon({
      mountX: wt.mountX,
      mountY: isInvulnRoll ? wt.mountY - 3 : wt.mountY,
      rotationRad: wt.aimAngleRad,
      flipY: wt.flipY,
      recoilKickPx: activeSlot.recoilKickPx,
      weapon: activeSlot.config,
      animation: wpnAnim,
      frameIndex: wpnFrame,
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

  private renderDebugOverlay(renderer: IRenderer): void {
    const snap = this.buildHudSnapshot();
    const { width, height } = renderer.getViewportSize();
    const activeWpn = snap.weapons.find((w) => w.isActive) ?? snap.weapons[0]!;

    renderer.beginScreenSpace();

    renderer.drawScreenRect({
      x: 6,
      y: 6,
      width: 280,
      height: 52,
      fillColor: PALETTE.ui.panelBg,
      strokeColor: PALETTE.ui.panelBorder,
      alpha: 0.84,
    });
    renderer.drawScreenText({
      x: 12,
      y: 10,
      text: `[F2 DEBUG] Seed:${this.seed} Room:${this.currentRoom.node.roomType}(${this.currentRoom.node.gridX},${this.currentRoom.node.gridY})`,
      color: PALETTE.ui.accent,
      font: "10px ui-monospace, Menlo, Consolas, monospace",
    });
    renderer.drawScreenText({
      x: 12,
      y: 24,
      text: `HP:${snap.hp}/${snap.maxHp} Arm:${snap.armor} Blk:${snap.blanks} Key:${snap.keys} Coin:${snap.coins} Wpn:${activeWpn.name}`,
      color: PALETTE.ui.white,
      font: "10px ui-monospace, Menlo, Consolas, monospace",
    });
    renderer.drawScreenText({
      x: 12,
      y: 38,
      text: `Enemies:${this.enemySystem.aliveCount} Bullets:${this.projectilePool.activeCount} Cleared:${snap.runStats.roomsCleared}/${snap.runStats.totalRooms} Phase:${snap.gamePhase}`,
      color: PALETTE.ui.muted,
      font: "10px ui-monospace, Menlo, Consolas, monospace",
    });

    renderer.drawScreenRect({
      x: 6,
      y: height - 20,
      width: width - 12,
      height: 15,
      fillColor: PALETTE.ui.panelBg,
      alpha: 0.8,
    });
    renderer.drawScreenText({
      x: 10,
      y: height - 17,
      text: "WASD:移动 左键:施法 1-3/滚轮:切宝 R:调息 Space/右键:翻滚 Q:破阵符 E:交互 F:护身剑罡 Esc:暂停 F2:调试",
      color: PALETTE.ui.muted,
      font: "9px ui-monospace, Menlo, Consolas, monospace",
    });
  }
}

export function isElementCounter(
  engine: ElementReactionEngine,
  atk: ElementType,
  def: ElementType,
): boolean {
  return engine.resolveCounterRelation(atk, def) === "counter";
}

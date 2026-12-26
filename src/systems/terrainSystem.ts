import { WUXING_PALETTE } from "../engine/constants.js";
import type { IRenderer } from "../engine/renderer/IRenderer.js";
import type { Vec2 } from "../engine/types/schemas.js";
import type { RoomWorld } from "../world/room.js";
import type { EnemyEntity } from "./enemySystem.js";

export interface TerrainTileCoord {
  readonly tx: number;
  readonly ty: number;
}

export interface TerrainCluster {
  readonly clusterId: number;
  readonly tileType: "O" | "W" | "T";
  readonly tiles: readonly TerrainTileCoord[];
  readonly center: Vec2;
}

export interface PoolConductionResult {
  readonly triggered: boolean;
  readonly clusterId: number | null;
  readonly tileCount: number;
  readonly tiles: readonly TerrainTileCoord[];
  readonly damage: number;
  readonly slowMultiplier: number;
  readonly slowDurationMs: number;
  readonly triggerElement: "water" | "metal";
}

export interface PoisonDetonationResult {
  readonly triggered: boolean;
  readonly clearedTileCount: number;
  readonly center: Vec2 | null;
  readonly radiusPx: number;
  readonly damage: number;
}

export interface TerrainStepEvents {
  readonly oilBurnHits: Array<{ enemy: EnemyEntity; damage: number }>;
  readonly poolWetEnemies: EnemyEntity[];
  readonly poisonPlayerDamage: number;
  readonly poisonEnemyHits: Array<{ enemy: EnemyEntity; damage: number }>;
  readonly spikeEnemyHits: Array<{ enemy: EnemyEntity; damage: number }>;
}

function tileKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

/**
 * Deterministic 60Hz terrain elemental interaction system (docs/p3-contract.md §3):
 * - Spirit Oil ('O'): chain-ignites entire connected cluster on fire hit/furnace blast/reaction;
 *   water projectiles extinguish burning clusters; ticks fire burn DoT + fire mark on enemies inside.
 * - Spirit Pool ('W'): wets standing targets (extinguishes burn, attaches water mark);
 *   water/metal projectiles conduct frost-blade shock across the entire connected pool cluster
 *   dealing chain damage + slow to all enemies wading in that pool.
 * - Poison Mist ('T'): builds player poison gauge when grounded (paused/immune while dodge-rolling
 *   invulnerable); fire/furnace detonates cluster for AoE burst & clears for 6s; Blank disperses for 6s.
 * - Spike Array ('^'): damages grounded non-boss enemies periodically when extended (player check handled in sim).
 */
export class TerrainSystem {
  private readonly world: RoomWorld;
  private readonly clustersByTileKey = new Map<string, TerrainCluster>();
  private readonly clusters: TerrainCluster[] = [];

  private readonly oilBurnRemainingMs = new Map<string, number>();
  private readonly poolConductRemainingMs = new Map<string, number>();
  private readonly poolClusterCooldownMs = new Map<number, number>();
  private readonly poisonClearedRemainingMs = new Map<string, number>();

  private readonly enemySpikeCooldownMs = new Map<string, number>();
  private readonly enemyPoisonCooldownMs = new Map<string, number>();
  private oilTickAccumulatorMs = 0;
  private playerPoisonGauge = 0;

  constructor(world: RoomWorld) {
    this.world = world;
    this.buildClusters();
  }

  public get poisonGauge(): number {
    return this.playerPoisonGauge;
  }

  public resetPlayerPoisonGauge(): void {
    this.playerPoisonGauge = 0;
  }

  public getBurningOilTileCount(): number {
    return this.oilBurnRemainingMs.size;
  }

  public getConductedPoolTileCount(): number {
    return this.poolConductRemainingMs.size;
  }

  public isTileBurningOil(tx: number, ty: number): boolean {
    return (this.oilBurnRemainingMs.get(tileKey(tx, ty)) ?? 0) > 0;
  }

  public isWorldOnBurningOil(wx: number, wy: number): boolean {
    const tx = Math.floor(wx / this.world.tileSize);
    const ty = Math.floor(wy / this.world.tileSize);
    return this.isTileBurningOil(tx, ty);
  }

  public isTileConductedPool(tx: number, ty: number): boolean {
    return (this.poolConductRemainingMs.get(tileKey(tx, ty)) ?? 0) > 0;
  }

  public isWorldOnConductedPool(wx: number, wy: number): boolean {
    const tx = Math.floor(wx / this.world.tileSize);
    const ty = Math.floor(wy / this.world.tileSize);
    return this.isTileConductedPool(tx, ty);
  }

  public isTileActivePoisonMist(tx: number, ty: number): boolean {
    if (!this.world.isPoisonMistTile(this.world.getTile(tx, ty))) {
      return false;
    }
    return (this.poisonClearedRemainingMs.get(tileKey(tx, ty)) ?? 0) <= 0;
  }

  public isWorldOnActivePoisonMist(wx: number, wy: number): boolean {
    const tx = Math.floor(wx / this.world.tileSize);
    const ty = Math.floor(wy / this.world.tileSize);
    return this.isTileActivePoisonMist(tx, ty);
  }

  public getClusterAtWorld(wx: number, wy: number): TerrainCluster | null {
    const tx = Math.floor(wx / this.world.tileSize);
    const ty = Math.floor(wy / this.world.tileSize);
    return this.clustersByTileKey.get(tileKey(tx, ty)) ?? null;
  }

  /**
   * Ignites the entire connected Spirit Oil ('O') cluster touching `(wx, wy)`.
   */
  public igniteSpiritOilAtWorld(
    wx: number,
    wy: number,
    durationMs = 4500,
  ): { ignitedCount: number; center: Vec2 | null } {
    const cluster = this.getClusterAtWorld(wx, wy);
    if (!cluster || cluster.tileType !== "O") {
      return { ignitedCount: 0, center: null };
    }
    let newlyIgnited = 0;
    for (const tile of cluster.tiles) {
      const k = tileKey(tile.tx, tile.ty);
      if ((this.oilBurnRemainingMs.get(k) ?? 0) <= 0) {
        newlyIgnited += 1;
      }
      this.oilBurnRemainingMs.set(k, Math.max(this.oilBurnRemainingMs.get(k) ?? 0, durationMs));
    }
    return { ignitedCount: newlyIgnited, center: cluster.center };
  }

  /**
   * Ignites all connected Spirit Oil ('O') clusters intersecting a circle (e.g. furnace explosion).
   */
  public igniteSpiritOilInRadius(
    wx: number,
    wy: number,
    radiusPx: number,
    durationMs = 4500,
  ): { ignitedCount: number; centers: Vec2[] } {
    const s = this.world.tileSize;
    const hitClusters = new Set<TerrainCluster>();
    for (const cluster of this.clusters) {
      if (cluster.tileType !== "O") continue;
      for (const tile of cluster.tiles) {
        const cx = tile.tx * s + s / 2;
        const cy = tile.ty * s + s / 2;
        if (Math.hypot(cx - wx, cy - wy) <= radiusPx + s * 0.5) {
          hitClusters.add(cluster);
          break;
        }
      }
    }

    let ignitedCount = 0;
    const centers: Vec2[] = [];
    for (const cluster of hitClusters) {
      let anyNew = false;
      for (const tile of cluster.tiles) {
        const k = tileKey(tile.tx, tile.ty);
        if ((this.oilBurnRemainingMs.get(k) ?? 0) <= 0) {
          ignitedCount += 1;
          anyNew = true;
        }
        this.oilBurnRemainingMs.set(k, Math.max(this.oilBurnRemainingMs.get(k) ?? 0, durationMs));
      }
      if (anyNew) {
        centers.push(cluster.center);
      }
    }
    return { ignitedCount, centers };
  }

  /**
   * Water attacks extinguish an entire connected burning Spirit Oil cluster.
   */
  public extinguishSpiritOilAtWorld(wx: number, wy: number): number {
    const cluster = this.getClusterAtWorld(wx, wy);
    if (!cluster || cluster.tileType !== "O") {
      return 0;
    }
    let extinguished = 0;
    for (const tile of cluster.tiles) {
      const k = tileKey(tile.tx, tile.ty);
      if (this.oilBurnRemainingMs.delete(k)) {
        extinguished += 1;
      }
    }
    return extinguished;
  }

  /**
   * Metal or Water projectiles hitting a Spirit Pool ('W') conduct frost-blade energy across
   * the entire connected pool cluster, damaging and slowing all enemies wading in that pool.
   */
  public conductSpiritPoolAtWorld(
    wx: number,
    wy: number,
    triggerElement: "water" | "metal",
    baseDamage = 14,
  ): PoolConductionResult {
    const empty: PoolConductionResult = {
      triggered: false,
      clusterId: null,
      tileCount: 0,
      tiles: [],
      damage: 0,
      slowMultiplier: 1,
      slowDurationMs: 0,
      triggerElement,
    };

    const cluster = this.getClusterAtWorld(wx, wy);
    if (!cluster || cluster.tileType !== "W") {
      return empty;
    }

    if ((this.poolClusterCooldownMs.get(cluster.clusterId) ?? 0) > 0) {
      return empty;
    }

    this.poolClusterCooldownMs.set(cluster.clusterId, 420);
    for (const tile of cluster.tiles) {
      this.poolConductRemainingMs.set(tileKey(tile.tx, tile.ty), 1600);
    }

    return {
      triggered: true,
      clusterId: cluster.clusterId,
      tileCount: cluster.tiles.length,
      tiles: cluster.tiles,
      damage: Math.max(4, baseDamage),
      slowMultiplier: 0.55,
      slowDurationMs: 1800,
      triggerElement,
    };
  }

  public isEnemyInCluster(enemy: EnemyEntity, clusterId: number): boolean {
    const cluster = this.getClusterAtWorld(enemy.x, enemy.y);
    return cluster !== null && cluster.clusterId === clusterId;
  }

  /**
   * Fire projectile / explosion hitting active Poison Mist ('T') detonates the entire cluster
   * for a one-time fire burst and disperses the poison for `clearDurationMs` (6000ms).
   */
  public detonatePoisonMistAtWorld(
    wx: number,
    wy: number,
    clearDurationMs = 6000,
  ): PoisonDetonationResult {
    const tx = Math.floor(wx / this.world.tileSize);
    const ty = Math.floor(wy / this.world.tileSize);
    if (!this.isTileActivePoisonMist(tx, ty)) {
      return { triggered: false, clearedTileCount: 0, center: null, radiusPx: 0, damage: 0 };
    }
    const cluster = this.clustersByTileKey.get(tileKey(tx, ty));
    if (!cluster || cluster.tileType !== "T") {
      return { triggered: false, clearedTileCount: 0, center: null, radiusPx: 0, damage: 0 };
    }

    let cleared = 0;
    for (const tile of cluster.tiles) {
      const k = tileKey(tile.tx, tile.ty);
      if ((this.poisonClearedRemainingMs.get(k) ?? 0) <= 0) {
        cleared += 1;
      }
      this.poisonClearedRemainingMs.set(k, clearDurationMs);
    }

    const radiusPx = Math.max(48, Math.min(96, Math.sqrt(cluster.tiles.length) * this.world.tileSize * 0.9));
    return {
      triggered: cleared > 0,
      clearedTileCount: cleared,
      center: cluster.center,
      radiusPx,
      damage: 24,
    };
  }

  public detonatePoisonMistInRadius(
    wx: number,
    wy: number,
    radiusPx: number,
    clearDurationMs = 6000,
  ): PoisonDetonationResult[] {
    const s = this.world.tileSize;
    const seenClusterIds = new Set<number>();
    const results: PoisonDetonationResult[] = [];
    for (const cluster of this.clusters) {
      if (cluster.tileType !== "T" || seenClusterIds.has(cluster.clusterId)) continue;
      for (const tile of cluster.tiles) {
        const cx = tile.tx * s + s / 2;
        const cy = tile.ty * s + s / 2;
        if (Math.hypot(cx - wx, cy - wy) <= radiusPx + s * 0.5) {
          seenClusterIds.add(cluster.clusterId);
          const res = this.detonatePoisonMistAtWorld(cx, cy, clearDurationMs);
          if (res.triggered) {
            results.push(res);
          }
          break;
        }
      }
    }
    return results;
  }

  /**
   * Blank pulse disperses nearby Poison Mist tiles for `clearDurationMs` (6000ms).
   */
  public dispersePoisonMistInRadius(
    wx: number,
    wy: number,
    radiusPx = 140,
    clearDurationMs = 6000,
  ): number {
    const s = this.world.tileSize;
    let cleared = 0;
    for (const cluster of this.clusters) {
      if (cluster.tileType !== "T") continue;
      for (const tile of cluster.tiles) {
        const cx = tile.tx * s + s / 2;
        const cy = tile.ty * s + s / 2;
        if (Math.hypot(cx - wx, cy - wy) <= radiusPx) {
          const k = tileKey(tile.tx, tile.ty);
          if ((this.poisonClearedRemainingMs.get(k) ?? 0) <= 0) {
            cleared += 1;
          }
          this.poisonClearedRemainingMs.set(k, Math.max(this.poisonClearedRemainingMs.get(k) ?? 0, clearDurationMs));
        }
      }
    }
    return cleared;
  }

  /**
   * Advances all terrain timers and computes per-tick terrain interactions for player & enemies.
   */
  public step(
    dtMs: number,
    params: {
      playerX: number;
      playerY: number;
      playerInvulnerable: boolean;
      playerAirborne: boolean;
      spikesExtended: boolean;
      enemies: readonly EnemyEntity[];
    },
  ): TerrainStepEvents {
    const events: TerrainStepEvents = {
      oilBurnHits: [],
      poolWetEnemies: [],
      poisonPlayerDamage: 0,
      poisonEnemyHits: [],
      spikeEnemyHits: [],
    };

    // Decay tile timers
    for (const [k, rem] of this.oilBurnRemainingMs.entries()) {
      const next = rem - dtMs;
      if (next <= 0) this.oilBurnRemainingMs.delete(k);
      else this.oilBurnRemainingMs.set(k, next);
    }

    for (const [k, rem] of this.poolConductRemainingMs.entries()) {
      const next = rem - dtMs;
      if (next <= 0) this.poolConductRemainingMs.delete(k);
      else this.poolConductRemainingMs.set(k, next);
    }

    for (const [cid, rem] of this.poolClusterCooldownMs.entries()) {
      const next = rem - dtMs;
      if (next <= 0) this.poolClusterCooldownMs.delete(cid);
      else this.poolClusterCooldownMs.set(cid, next);
    }

    for (const [k, rem] of this.poisonClearedRemainingMs.entries()) {
      const next = rem - dtMs;
      if (next <= 0) this.poisonClearedRemainingMs.delete(k);
      else this.poisonClearedRemainingMs.set(k, next);
    }

    for (const [eid, rem] of this.enemySpikeCooldownMs.entries()) {
      const next = rem - dtMs;
      if (next <= 0) this.enemySpikeCooldownMs.delete(eid);
      else this.enemySpikeCooldownMs.set(eid, next);
    }

    for (const [eid, rem] of this.enemyPoisonCooldownMs.entries()) {
      const next = rem - dtMs;
      if (next <= 0) this.enemyPoisonCooldownMs.delete(eid);
      else this.enemyPoisonCooldownMs.set(eid, next);
    }

    // 1. Spirit Oil burning tick (every 500ms)
    if (this.oilBurnRemainingMs.size > 0) {
      this.oilTickAccumulatorMs += dtMs;
      while (this.oilTickAccumulatorMs >= 500) {
        this.oilTickAccumulatorMs -= 500;
        for (const enemy of params.enemies) {
          if (!enemy.alive) continue;
          if (this.isWorldOnBurningOil(enemy.x, enemy.y)) {
            events.oilBurnHits.push({ enemy, damage: 7 });
          }
        }
      }
    } else {
      this.oilTickAccumulatorMs = 0;
    }

    // 2. Player Poison Mist buildup (dodge roll invulnerable frames pause & grant immunity!)
    const playerInPoison =
      !params.playerAirborne &&
      !params.playerInvulnerable &&
      this.isWorldOnActivePoisonMist(params.playerX, params.playerY);

    if (playerInPoison) {
      this.playerPoisonGauge = Math.min(100, this.playerPoisonGauge + (dtMs / 1000) * 90);
      if (this.playerPoisonGauge >= 100) {
        this.playerPoisonGauge = 0;
        (events as { poisonPlayerDamage: number }).poisonPlayerDamage = 1;
      }
    } else if (!params.playerInvulnerable && this.playerPoisonGauge > 0) {
      this.playerPoisonGauge = Math.max(0, this.playerPoisonGauge - (dtMs / 1000) * 40);
    }

    // 3. Per-enemy terrain effects (Spirit Pool wetting, Poison Mist, Spikes)
    for (const enemy of params.enemies) {
      if (!enemy.alive || enemy.isMimicDisguised) continue;
      const tile = this.world.getTileAtWorld(enemy.x, enemy.y);

      if (this.world.isSpiritPoolTile(tile)) {
        events.poolWetEnemies.push(enemy);
      }

      if (this.isWorldOnActivePoisonMist(enemy.x, enemy.y)) {
        if ((this.enemyPoisonCooldownMs.get(enemy.id) ?? 0) <= 0) {
          this.enemyPoisonCooldownMs.set(enemy.id, 650);
          events.poisonEnemyHits.push({ enemy, damage: 4 });
        }
      }

      if (params.spikesExtended && !enemy.config.isBoss && this.world.isSpikeTile(tile)) {
        if ((this.enemySpikeCooldownMs.get(enemy.id) ?? 0) <= 0) {
          this.enemySpikeCooldownMs.set(enemy.id, 700);
          events.spikeEnemyHits.push({ enemy, damage: 6 });
        }
      }
    }

    return events;
  }

  /**
   * Renders clear, lightweight pixel overlays for active elemental terrain states:
   * - Burning Spirit Oil flames
   * - Conducted frost/blade Spirit Pool arcs
   * - Active vs dispersed Poison Mist fog
   */
  public renderOverlays(renderer: IRenderer, tick: number): void {
    const s = this.world.tileSize;
    const pulse = 0.5 + 0.5 * Math.sin(tick * 0.22);

    // Burning Spirit Oil tiles
    for (const [k, rem] of this.oilBurnRemainingMs.entries()) {
      const [txStr, tyStr] = k.split(",");
      const tx = Number(txStr);
      const ty = Number(tyStr);
      const x = tx * s;
      const y = ty * s;
      const fade = Math.min(1, rem / 800);

      renderer.drawRect({
        x: x + 1,
        y: y + 1,
        width: s - 2,
        height: s - 2,
        fillColor: WUXING_PALETTE.fire.outline,
        strokeColor: "#FDE047",
        lineWidth: 1,
        alpha: (0.42 + pulse * 0.2) * fade,
      });

      // Pixel flame tongues
      const flameH = 5 + ((tick + tx * 3 + ty * 5) % 4);
      renderer.drawRect({
        x: x + 6,
        y: y + s - flameH - 4,
        width: 4,
        height: flameH,
        fillColor: "#FEF08A",
        alpha: 0.85 * fade,
      });
      renderer.drawRect({
        x: x + 14,
        y: y + s - flameH - 2,
        width: 4,
        height: Math.max(3, flameH - 2),
        fillColor: "#FB923C",
        alpha: 0.85 * fade,
      });
    }

    // Conducted Spirit Pool tiles
    for (const [k, rem] of this.poolConductRemainingMs.entries()) {
      const [txStr, tyStr] = k.split(",");
      const tx = Number(txStr);
      const ty = Number(tyStr);
      const x = tx * s;
      const y = ty * s;
      const fade = Math.min(1, rem / 500);

      renderer.drawRect({
        x: x + 1,
        y: y + 1,
        width: s - 2,
        height: s - 2,
        fillColor: "#38BDF8",
        strokeColor: "#E0F2FE",
        lineWidth: 1,
        alpha: (0.35 + pulse * 0.22) * fade,
      });
      renderer.drawLine({
        x1: x + 4,
        y1: y + 6 + ((tick + tx) % 6),
        x2: x + s - 4,
        y2: y + s - 6 - ((tick + ty) % 6),
        color: "#E0F2FE",
        lineWidth: 1,
        alpha: 0.85 * fade,
      });
    }

    // Active Poison Mist cloud wisps (hidden when dispersed)
    for (const cluster of this.clusters) {
      if (cluster.tileType !== "T") continue;
      for (const tile of cluster.tiles) {
        const k = tileKey(tile.tx, tile.ty);
        if ((this.poisonClearedRemainingMs.get(k) ?? 0) > 0) {
          // Dispersed ground hint
          renderer.drawRect({
            x: tile.tx * s + 2,
            y: tile.ty * s + 2,
            width: s - 4,
            height: s - 4,
            fillColor: "#0F172A",
            alpha: 0.35,
          });
          continue;
        }
        const cx = tile.tx * s + s / 2 + Math.sin(tick * 0.08 + tile.tx) * 2;
        const cy = tile.ty * s + s / 2 + Math.cos(tick * 0.07 + tile.ty) * 2;
        renderer.drawCircle({
          x: cx,
          y: cy,
          radius: 7 + pulse * 2,
          fillColor: "#22C55E",
          alpha: 0.24,
        });
      }
    }
  }

  private buildClusters(): void {
    const visited = new Set<string>();
    const w = this.world.template.widthTiles;
    const h = this.world.template.heightTiles;
    const s = this.world.tileSize;
    let nextClusterId = 1;

    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const;

    for (let ty = 0; ty < h; ty++) {
      for (let tx = 0; tx < w; tx++) {
        const ch = this.world.getTile(tx, ty);
        if (ch !== "O" && ch !== "W" && ch !== "T") {
          continue;
        }
        const startKey = tileKey(tx, ty);
        if (visited.has(startKey)) continue;

        const queue: TerrainTileCoord[] = [{ tx, ty }];
        visited.add(startKey);
        const tiles: TerrainTileCoord[] = [];

        while (queue.length > 0) {
          const cur = queue.shift()!;
          tiles.push(cur);
          for (const [dx, dy] of dirs) {
            const nx = cur.tx + dx;
            const ny = cur.ty + dy;
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
            const nk = tileKey(nx, ny);
            if (visited.has(nk)) continue;
            if (this.world.getTile(nx, ny) === ch) {
              visited.add(nk);
              queue.push({ tx: nx, ty: ny });
            }
          }
        }

        let sumX = 0;
        let sumY = 0;
        for (const t of tiles) {
          sumX += t.tx * s + s / 2;
          sumY += t.ty * s + s / 2;
        }
        const cluster: TerrainCluster = {
          clusterId: nextClusterId++,
          tileType: ch,
          tiles,
          center: {
            x: sumX / Math.max(1, tiles.length),
            y: sumY / Math.max(1, tiles.length),
          },
        };
        this.clusters.push(cluster);
        for (const t of tiles) {
          this.clustersByTileKey.set(tileKey(t.tx, t.ty), cluster);
        }
      }
    }
  }
}

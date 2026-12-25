import { TILE_SIZE } from "../engine/constants.js";
import type { Direction4, Rect, RoomPropPlacement, Vec2 } from "../engine/types/schemas.js";
import type { ProjectileEntity, ProjectilePool } from "./projectilePool.js";

export type TableState = "INTACT_FLAT" | "FLIPPED_COVER" | "DESTROYED";

export interface FlippableTable {
  readonly id: string;
  readonly propType?: "stone_table" | "talisman_screen";
  x: number;
  y: number;
  widthPx: number;
  heightPx: number;
  state: TableState;
  flipDirection: Direction4 | null;
  durability: number;
  readonly maxDurability: number;
  readonly flipClearRadiusPx: number;
  hitFlashMs: number;
}

export interface TableFlipResult {
  flipped: boolean;
  table: FlippableTable | null;
  direction: Direction4 | null;
  clearedEnemyProjectiles: number;
}

export interface TableBulletHitResult {
  hitTable: FlippableTable | null;
  blockedProjectile: boolean;
  destroyedTable: boolean;
}

/**
 * Resolves the 4-way cardinal flip direction away from the player toward the table.
 */
export function resolveFlipDirection(
  playerCenter: Vec2,
  tableCenter: Vec2,
  fallbackMoveDir?: Vec2,
): Direction4 {
  let dx = tableCenter.x - playerCenter.x;
  let dy = tableCenter.y - playerCenter.y;

  if (Math.hypot(dx, dy) < 1e-4 && fallbackMoveDir) {
    dx = fallbackMoveDir.x;
    dy = fallbackMoveDir.y;
  }

  if (Math.abs(dx) > Math.abs(dy)) {
    return dx >= 0 ? "east" : "west";
  }
  return dy >= 0 ? "south" : "north";
}

export function getTableRect(table: FlippableTable): Rect {
  return {
    x: table.x - table.widthPx / 2,
    y: table.y - table.heightPx / 2,
    width: table.widthPx,
    height: table.heightPx,
  };
}

function pointToRectDistance(px: number, py: number, rect: Rect): number {
  const cx = Math.max(rect.x, Math.min(px, rect.x + rect.width));
  const cy = Math.max(rect.y, Math.min(py, rect.y + rect.height));
  return Math.hypot(px - cx, py - cy);
}

export function circleIntersectsRect(
  cx: number,
  cy: number,
  radius: number,
  rect: Rect,
): boolean {
  const nearestX = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
  const nearestY = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return dx * dx + dy * dy <= radius * radius;
}

/**
 * Manages flippable wooden tables (docs/architecture.md §3.4):
 * INTACT_FLAT --(E within range)--> FLIPPED_COVER (with micro bullet-clear) --(durability <= 0)--> DESTROYED
 */
export class TableSystem {
  private readonly tables: FlippableTable[] = [];
  private readonly interactRangePx: number;

  constructor(interactRangePx = 30) {
    this.interactRangePx = interactRangePx;
  }

  public get allTables(): readonly FlippableTable[] {
    return this.tables;
  }

  public clear(): void {
    this.tables.length = 0;
  }

  public addTable(table: FlippableTable): void {
    this.tables.push(table);
  }

  public loadFromProps(props: readonly RoomPropPlacement[], tileSize = TILE_SIZE): void {
    this.clear();
    let idx = 0;
    for (const prop of props) {
      if (prop.propType !== "stone_table" && prop.propType !== "talisman_screen") {
        continue;
      }
      const wTiles = prop.widthTiles ?? (prop.orientation === "vertical" ? 1 : 2);
      const hTiles = prop.heightTiles ?? (prop.orientation === "vertical" ? 2 : 1);
      const widthPx = wTiles * tileSize;
      const heightPx = hTiles * tileSize;
      const x = prop.tileX * tileSize + widthPx / 2;
      const y = prop.tileY * tileSize + heightPx / 2;
      const durability = prop.durability ?? 8;

      this.tables.push({
        id: `table_${idx++}`,
        propType: prop.propType,
        x,
        y,
        widthPx,
        heightPx,
        state: "INTACT_FLAT",
        flipDirection: null,
        durability,
        maxDurability: durability,
        flipClearRadiusPx: prop.flipClearRadiusPx ?? 48,
        hitFlashMs: 0,
      });
    }
  }

  public findNearestFlippable(playerCenter: Vec2): FlippableTable | null {
    let best: FlippableTable | null = null;
    let bestDist = this.interactRangePx;

    for (const table of this.tables) {
      if (table.state !== "INTACT_FLAT") {
        continue;
      }
      const dist = pointToRectDistance(playerCenter.x, playerCenter.y, getTableRect(table));
      if (dist <= bestDist) {
        bestDist = dist;
        best = table;
      }
    }

    return best;
  }

  public tryFlipNearest(
    playerCenter: Vec2,
    projectilePool: ProjectilePool,
    fallbackMoveDir?: Vec2,
  ): TableFlipResult {
    const table = this.findNearestFlippable(playerCenter);
    if (!table) {
      return {
        flipped: false,
        table: null,
        direction: null,
        clearedEnemyProjectiles: 0,
      };
    }

    const direction = resolveFlipDirection(
      playerCenter,
      { x: table.x, y: table.y },
      fallbackMoveDir,
    );

    table.state = "FLIPPED_COVER";
    table.flipDirection = direction;

    // Slight visual/tactile nudge in the flip direction
    const nudge = 3;
    if (direction === "north") table.y -= nudge;
    else if (direction === "south") table.y += nudge;
    else if (direction === "west") table.x -= nudge;
    else table.x += nudge;

    // Micro bullet clear around table center for enemy normal projectiles
    const radius = table.flipClearRadiusPx;
    const clearedEnemyProjectiles = projectilePool.clearByFaction("enemy", (proj) => {
      if (proj.config.ignoresCover) {
        return false;
      }
      return Math.hypot(proj.x - table.x, proj.y - table.y) <= radius;
    });

    return {
      flipped: true,
      table,
      direction,
      clearedEnemyProjectiles,
    };
  }

  /**
   * Resolves projectile collision against all FLIPPED_COVER tables.
   * - Player projectiles ALWAYS pass through flipped cover (Gungeon shoot-over-cover feel).
   * - Enemy normal projectiles are blocked and reduce table durability until DESTROYED.
   * - Enemy `ignoresCover` piercing projectiles pass through while still reducing durability (docs/architecture.md §3.4).
   * - INTACT_FLAT tables allow all bullets to fly over; DESTROYED tables have no collision.
   */
  public resolveProjectileHit(
    projectile: ProjectileEntity,
    projectilePool: ProjectilePool,
  ): TableBulletHitResult {
    if (projectile.faction === "player") {
      return {
        hitTable: null,
        blockedProjectile: false,
        destroyedTable: false,
      };
    }

    for (const table of this.tables) {
      if (table.state !== "FLIPPED_COVER") {
        continue;
      }
      if (projectile.hitEntityIds.has(table.id)) {
        continue;
      }
      if (!circleIntersectsRect(projectile.x, projectile.y, projectile.radiusPx, getTableRect(table))) {
        continue;
      }

      projectile.hitEntityIds.add(table.id);
      const dmg = projectile.config.tableDurabilityDamage ?? 1;
      table.durability = Math.max(0, table.durability - dmg);
      table.hitFlashMs = 40;

      let destroyedTable = false;
      if (table.durability <= 0) {
        table.state = "DESTROYED";
        destroyedTable = true;
      }

      const ignoresCover = Boolean(projectile.config.ignoresCover);
      let blockedProjectile = false;
      if (!ignoresCover) {
        projectilePool.release(projectile);
        blockedProjectile = true;
      }

      return {
        hitTable: table,
        blockedProjectile,
        destroyedTable,
      };
    }

    return {
      hitTable: null,
      blockedProjectile: false,
      destroyedTable: false,
    };
  }

  /**
   * Returns solid collider rects that block movement for a given actor.
   * Airborne (rolling) actors pass over INTACT_FLAT tables.
   */
  public getMovementBlockers(isAirborne: boolean): Rect[] {
    const rects: Rect[] = [];
    for (const table of this.tables) {
      if (table.state === "DESTROYED") {
        continue;
      }
      if (table.state === "INTACT_FLAT" && isAirborne) {
        continue;
      }
      rects.push(getTableRect(table));
    }
    return rects;
  }

  public step(dtMs: number): void {
    for (const table of this.tables) {
      if (table.hitFlashMs > 0) {
        table.hitFlashMs = Math.max(0, table.hitFlashMs - dtMs);
      }
    }
  }
}

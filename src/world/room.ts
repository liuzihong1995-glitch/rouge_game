import { PALETTE, TILE_SIZE } from "../engine/constants.js";
import type { IRenderer } from "../engine/renderer/IRenderer.js";
import type { Rect, RoomTemplateConfig, Vec2 } from "../engine/types/schemas.js";
import type { SecretWallHost } from "../systems/blankSystem.js";

function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/**
 * Tile-based room instance backed by RoomTemplateConfig (24px grid).
 * Provides axis-separated wall sliding collision, pit detection, and secret wall opening.
 */
export class RoomWorld implements SecretWallHost {
  public readonly template: RoomTemplateConfig;
  public readonly tileSize: number;
  public readonly widthPx: number;
  public readonly heightPx: number;
  private readonly tiles: string[][];

  constructor(template: RoomTemplateConfig) {
    this.template = template;
    this.tileSize = template.tileSizePx || TILE_SIZE;
    this.widthPx = template.widthTiles * this.tileSize;
    this.heightPx = template.heightTiles * this.tileSize;
    this.tiles = template.grid.map((row) => row.split(""));
  }

  public getTile(tx: number, ty: number): string {
    if (ty < 0 || ty >= this.template.heightTiles || tx < 0 || tx >= this.template.widthTiles) {
      return "#";
    }
    return this.tiles[ty]?.[tx] ?? "#";
  }

  public getTileAtWorld(x: number, y: number): string {
    const tx = Math.floor(x / this.tileSize);
    const ty = Math.floor(y / this.tileSize);
    return this.getTile(tx, ty);
  }

  public isSolidTile(ch: string): boolean {
    return ch === "#" || ch === " " || ch === "C";
  }

  public isPitTile(ch: string): boolean {
    return ch === "P";
  }

  public isSolidAtWorld(x: number, y: number): boolean {
    return this.isSolidTile(this.getTileAtWorld(x, y));
  }

  public openSecretWalls(): number {
    let opened = 0;
    for (let ty = 0; ty < this.template.heightTiles; ty++) {
      const row = this.tiles[ty]!;
      for (let tx = 0; tx < this.template.widthTiles; tx++) {
        if (row[tx] === "C") {
          row[tx] = ".";
          opened += 1;
        }
      }
    }
    return opened;
  }

  /**
   * Returns true if the actor's foot center is over a pit ('P') tile.
   */
  public isOverPit(x: number, y: number): boolean {
    return this.isPitTile(this.getTileAtWorld(x, y));
  }

  /**
   * Returns true if the entire actor hitbox rests on solid safe floor (no pits or walls).
   */
  public isCompletelySafeFloor(
    x: number,
    y: number,
    halfW: number,
    halfH: number,
  ): boolean {
    const corners: Vec2[] = [
      { x: x - halfW, y: y - halfH },
      { x: x + halfW, y: y - halfH },
      { x: x - halfW, y: y + halfH },
      { x: x + halfW, y: y + halfH },
    ];
    for (const c of corners) {
      const ch = this.getTileAtWorld(c.x, c.y);
      if (this.isSolidTile(ch) || this.isPitTile(ch)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Axis-separated AABB collision resolution with smooth wall sliding.
   */
  public resolveActorMove(
    x: number,
    y: number,
    dx: number,
    dy: number,
    halfW: number,
    halfH: number,
    extraBlockers: readonly Rect[],
    blockPits: boolean,
  ): Vec2 {
    let nextX = x + dx;
    if (this.collidesBox(nextX, y, halfW, halfH, extraBlockers, blockPits)) {
      nextX = x;
    }

    let nextY = y + dy;
    if (this.collidesBox(nextX, nextY, halfW, halfH, extraBlockers, blockPits)) {
      nextY = y;
    }

    return { x: nextX, y: nextY };
  }

  /**
   * Checks whether a circular projectile overlaps a solid wall tile.
   */
  public circleHitsWall(cx: number, cy: number, radius: number): boolean {
    const minTx = Math.floor((cx - radius) / this.tileSize);
    const maxTx = Math.floor((cx + radius) / this.tileSize);
    const minTy = Math.floor((cy - radius) / this.tileSize);
    const maxTy = Math.floor((cy + radius) / this.tileSize);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!this.isSolidTile(this.getTile(tx, ty))) {
          continue;
        }
        const rx = tx * this.tileSize;
        const ry = ty * this.tileSize;
        const nearestX = Math.max(rx, Math.min(cx, rx + this.tileSize));
        const nearestY = Math.max(ry, Math.min(cy, ry + this.tileSize));
        const dx = cx - nearestX;
        const dy = cy - nearestY;
        if (dx * dx + dy * dy <= radius * radius) {
          return true;
        }
      }
    }
    return false;
  }

  public render(renderer: IRenderer): void {
    const s = this.tileSize;

    for (let ty = 0; ty < this.template.heightTiles; ty++) {
      for (let tx = 0; tx < this.template.widthTiles; tx++) {
        const ch = this.getTile(tx, ty);
        const wx = tx * s;
        const wy = ty * s;

        if (ch === "#" || ch === "C") {
          renderer.drawRect({
            x: wx,
            y: wy,
            width: s,
            height: s,
            fillColor: PALETTE.background.wall,
            strokeColor: PALETTE.background.wallBorder,
          });
          // Subtle top bevel for pixel depth
          renderer.drawRect({
            x: wx + 1,
            y: wy + 1,
            width: s - 2,
            height: 5,
            fillColor: PALETTE.background.wallTop,
          });
          if (ch === "C") {
            renderer.drawLine({
              x1: wx + 5,
              y1: wy + 6,
              x2: wx + s - 6,
              y2: wy + s - 5,
              color: PALETTE.background.secretCrack,
              lineWidth: 1,
            });
          }
        } else if (ch === "P") {
          // Deep abyss pit with rim lip on top edge
          renderer.drawRect({
            x: wx,
            y: wy,
            width: s,
            height: s,
            fillColor: PALETTE.background.pit,
          });
          if (!this.isPitTile(this.getTile(tx, ty - 1))) {
            renderer.drawRect({
              x: wx,
              y: wy,
              width: s,
              height: 4,
              fillColor: PALETTE.background.pitRim,
            });
          }
          renderer.drawRect({
            x: wx,
            y: wy,
            width: s,
            height: s,
            strokeColor: "#171B26",
          });
        } else if (ch !== " ") {
          // Low-saturation dark floor with subtle checkerboard rhythm
          const checker = (tx + ty) % 2 === 0;
          renderer.drawRect({
            x: wx,
            y: wy,
            width: s,
            height: s,
            fillColor: checker ? PALETTE.background.floor : PALETTE.background.floorAlt,
          });
          if (ch === "^") {
            renderer.drawRect({
              x: wx + 5,
              y: wy + 5,
              width: s - 10,
              height: s - 10,
              fillColor: PALETTE.background.spikes,
            });
          }
        }
      }
    }
  }

  private collidesBox(
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    extraBlockers: readonly Rect[],
    blockPits: boolean,
  ): boolean {
    const box: Rect = {
      x: cx - halfW,
      y: cy - halfH,
      width: halfW * 2,
      height: halfH * 2,
    };

    const minTx = Math.floor(box.x / this.tileSize);
    const maxTx = Math.floor((box.x + box.width - 0.001) / this.tileSize);
    const minTy = Math.floor(box.y / this.tileSize);
    const maxTy = Math.floor((box.y + box.height - 0.001) / this.tileSize);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const ch = this.getTile(tx, ty);
        if (this.isSolidTile(ch) || (blockPits && this.isPitTile(ch))) {
          return true;
        }
      }
    }

    for (const blocker of extraBlockers) {
      if (rectsOverlap(box, blocker)) {
        return true;
      }
    }

    return false;
  }
}

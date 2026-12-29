import { PALETTE, TILE_SIZE } from "../engine/constants.js";
import type { IRenderer } from "../engine/renderer/IRenderer.js";
import type {
  Direction4,
  FloorThemeEntryConfig,
  Rect,
  RoomTemplateConfig,
  Vec2,
} from "../engine/types/schemas.js";
import type { SecretWallHost } from "../systems/blankSystem.js";

function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export interface RoomDoorRuntime {
  readonly direction: Direction4;
  readonly tileX: number;
  readonly tileY: number;
  readonly widthTiles: number;
  readonly targetRoomId: string;
  readonly isSecret: boolean;
  secretRevealed: boolean;
  secretOpened: boolean;
  locked: boolean;
}

/**
 * Tile-based room instance backed by RoomTemplateConfig (24px grid).
 * - Axis-separated wall sliding collision
 * - Connected door sealing, combat lock/unlock, and doorway transitions
 * - Secret wall crack detection (`canDetectSecretWall`) & Blank opening
 * - Real PNG sprite tile rendering (`spr_tile_dungeon_floor`, `spr_tile_dungeon_wall`, `spr_tile_hazards`)
 */
export class RoomWorld implements SecretWallHost {
  public readonly template: RoomTemplateConfig;
  public readonly floorTheme?: FloorThemeEntryConfig;
  public readonly tileSize: number;
  public readonly widthPx: number;
  public readonly heightPx: number;
  public readonly doors: RoomDoorRuntime[];
  private readonly tiles: string[][];
  private readonly doorTileLookup = new Map<string, RoomDoorRuntime>();

  constructor(
    template: RoomTemplateConfig,
    activeDoors?: readonly RoomDoorRuntime[],
    floorTheme?: FloorThemeEntryConfig,
  ) {
    this.template = template;
    this.floorTheme = floorTheme;
    this.tileSize = template.tileSizePx || TILE_SIZE;
    this.widthPx = template.widthTiles * this.tileSize;
    this.heightPx = template.heightTiles * this.tileSize;
    this.tiles = template.grid.map((row) => row.split(""));
    this.doors = activeDoors ? activeDoors.map((d) => ({ ...d })) : [];

    if (activeDoors !== undefined) {
      this.applyDoorConfiguration();
    }
  }

  private getDoorTileCoords(door: {
    direction: Direction4;
    tileX: number;
    tileY: number;
    widthTiles?: number;
  }): Array<{ tx: number; ty: number }> {
    const span = Math.max(1, door.widthTiles ?? 2);
    const coords: Array<{ tx: number; ty: number }> = [];
    for (let i = 0; i < span; i++) {
      if (door.direction === "north" || door.direction === "south") {
        coords.push({ tx: door.tileX + i, ty: door.tileY });
      } else {
        coords.push({ tx: door.tileX, ty: door.tileY + i });
      }
    }
    return coords;
  }

  private applyDoorConfiguration(): void {
    const activeByDir = new Map<Direction4, RoomDoorRuntime>();
    for (const door of this.doors) {
      activeByDir.set(door.direction, door);
    }

    // Seal unused template doors to solid '#' wall
    for (const tmplDoor of this.template.doors) {
      const active = activeByDir.get(tmplDoor.direction);
      const coords = this.getDoorTileCoords(tmplDoor);
      for (const { tx, ty } of coords) {
        if (ty < 0 || ty >= this.template.heightTiles || tx < 0 || tx >= this.template.widthTiles) {
          continue;
        }
        if (!active) {
          this.tiles[ty]![tx] = "#";
        } else {
          this.doorTileLookup.set(`${tx},${ty}`, active);
          if (active.isSecret && !active.secretOpened) {
            this.tiles[ty]![tx] = "C";
          } else {
            this.tiles[ty]![tx] = ".";
          }
        }
      }
    }
  }

  public getDoorByDirection(direction: Direction4): RoomDoorRuntime | undefined {
    return this.doors.find((d) => d.direction === direction);
  }

  public setCombatLocked(locked: boolean): void {
    for (const door of this.doors) {
      door.locked = locked;
    }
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

  public isTileSolidAt(tx: number, ty: number): boolean {
    const ch = this.getTile(tx, ty);
    if (this.isSolidTile(ch)) {
      return true;
    }
    const door = this.doorTileLookup.get(`${tx},${ty}`);
    if (door) {
      if (door.locked) return true;
      if (door.isSecret && !door.secretOpened) return true;
    }
    return false;
  }

  public isPitTile(ch: string): boolean {
    return ch === "P";
  }

  public isSpikeTile(ch: string): boolean {
    return ch === "^";
  }

  public isSpiritPoolTile(ch: string): boolean {
    return ch === "W";
  }

  public isSpiritOilTile(ch: string): boolean {
    return ch === "O";
  }

  public isPoisonMistTile(ch: string): boolean {
    return ch === "T";
  }

  public isSolidAtWorld(x: number, y: number): boolean {
    const tx = Math.floor(x / this.tileSize);
    const ty = Math.floor(y / this.tileSize);
    return this.isTileSolidAt(tx, ty);
  }

  /**
   * Called when a `canDetectSecretWall` projectile strikes a wall.
   * Reveals any adjacent cracked secret door (`C`) so players can spot hidden rooms.
   */
  public revealSecretWallNear(wx: number, wy: number): boolean {
    const cx = Math.floor(wx / this.tileSize);
    const cy = Math.floor(wy / this.tileSize);
    let revealedAny = false;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const door = this.doorTileLookup.get(`${cx + dx},${cy + dy}`);
        if (door && door.isSecret && !door.secretOpened && !door.secretRevealed) {
          door.secretRevealed = true;
          revealedAny = true;
        }
      }
    }
    return revealedAny;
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
    for (const door of this.doors) {
      if (door.isSecret && !door.secretOpened) {
        door.secretOpened = true;
        door.secretRevealed = true;
        for (const { tx, ty } of this.getDoorTileCoords(door)) {
          if (this.tiles[ty]?.[tx] === "C") {
            this.tiles[ty]![tx] = ".";
            opened += 1;
          }
        }
      }
    }
    return opened;
  }

  /**
   * Returns the unlocked connected door the player is stepping into, or null.
   */
  public findTriggeredDoor(
    playerX: number,
    playerY: number,
    halfW: number,
    halfH: number,
  ): RoomDoorRuntime | null {
    const playerRect: Rect = {
      x: playerX - halfW,
      y: playerY - halfH,
      width: halfW * 2,
      height: halfH * 2,
    };

    for (const door of this.doors) {
      if (door.locked || (door.isSecret && !door.secretOpened)) {
        continue;
      }
      const isHoriz = door.direction === "north" || door.direction === "south";
      const rx = door.tileX * this.tileSize;
      const ry = door.tileY * this.tileSize;
      const rw = (isHoriz ? door.widthTiles : 1) * this.tileSize;
      const rh = (isHoriz ? 1 : door.widthTiles) * this.tileSize;

      // Shrink trigger strip slightly toward outer edge so player actually walks into the doorway
      const triggerRect: Rect =
        door.direction === "north"
          ? { x: rx + 2, y: ry, width: rw - 4, height: Math.round(this.tileSize * 0.6) }
          : door.direction === "south"
            ? {
                x: rx + 2,
                y: ry + Math.round(this.tileSize * 0.4),
                width: rw - 4,
                height: Math.round(this.tileSize * 0.6),
              }
            : door.direction === "west"
              ? { x: rx, y: ry + 2, width: Math.round(this.tileSize * 0.6), height: rh - 4 }
              : {
                  x: rx + Math.round(this.tileSize * 0.4),
                  y: ry + 2,
                  width: Math.round(this.tileSize * 0.6),
                  height: rh - 4,
                };

      if (rectsOverlap(playerRect, triggerRect)) {
        return door;
      }
    }

    return null;
  }

  /**
   * Computes a safe spawn position inside the room when entering from `enterDoorDir`.
   */
  public getEntrySpawnPos(enterDoorDir?: Direction4): Vec2 {
    if (!enterDoorDir) {
      return {
        x: Math.floor(this.template.widthTiles / 2) * this.tileSize + this.tileSize / 2,
        y: Math.floor(this.template.heightTiles / 2) * this.tileSize + this.tileSize / 2,
      };
    }

    const door =
      this.getDoorByDirection(enterDoorDir) ??
      this.template.doors.find((d) => d.direction === enterDoorDir);

    if (!door) {
      return this.getEntrySpawnPos();
    }

    const span = door.widthTiles ?? 2;
    const s = this.tileSize;
    if (enterDoorDir === "north") {
      return { x: (door.tileX + span / 2) * s, y: (door.tileY + 1.65) * s };
    }
    if (enterDoorDir === "south") {
      return { x: (door.tileX + span / 2) * s, y: (door.tileY - 0.65) * s };
    }
    if (enterDoorDir === "west") {
      return { x: (door.tileX + 1.65) * s, y: (door.tileY + span / 2) * s };
    }
    return { x: (door.tileX - 0.65) * s, y: (door.tileY + span / 2) * s };
  }

  public isOverPit(x: number, y: number): boolean {
    return this.isPitTile(this.getTileAtWorld(x, y));
  }

  public isOverSpikes(x: number, y: number): boolean {
    return this.isSpikeTile(this.getTileAtWorld(x, y));
  }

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
      const tx = Math.floor(c.x / this.tileSize);
      const ty = Math.floor(c.y / this.tileSize);
      const ch = this.getTile(tx, ty);
      if (this.isTileSolidAt(tx, ty) || this.isPitTile(ch) || this.isSpikeTile(ch)) {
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
   * Checks whether a circular projectile overlaps a solid wall or locked/closed door tile.
   */
  public circleHitsWall(cx: number, cy: number, radius: number): boolean {
    const minTx = Math.floor((cx - radius) / this.tileSize);
    const maxTx = Math.floor((cx + radius) / this.tileSize);
    const minTy = Math.floor((cy - radius) / this.tileSize);
    const maxTy = Math.floor((cy + radius) / this.tileSize);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!this.isTileSolidAt(tx, ty)) {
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

  public render(renderer: IRenderer, tick = 0, spikesExtended = false): void {
    const s = this.tileSize;
    const half = s / 2;
    const hazardFrame = Math.floor(tick / 15) % 2;
    const palette = this.floorTheme?.tilePalette;
    const floorColor = palette?.floor ?? PALETTE.background.floor;
    const floorAltColor = palette?.floorAlt ?? PALETTE.background.floorAlt;
    const wallColor = palette?.wall ?? PALETTE.background.wall;
    const wallTopColor = palette?.wallTop ?? PALETTE.background.wallTop;
    const wallBorderColor = palette?.wallBorder ?? PALETTE.background.wallBorder;
    const pitColor = palette?.pit ?? PALETTE.background.pit;
    const accentColor = palette?.accent ?? "#5EEAD4";

    const floorSpriteId = this.floorTheme?.tileSpriteIds.floor ?? "spr_tile_dungeon_floor";
    const wallSpriteId = this.floorTheme?.tileSpriteIds.wall ?? "spr_tile_dungeon_wall";
    const hazardsSpriteId = this.floorTheme?.tileSpriteIds.hazards ?? "spr_tile_hazards";

    for (let ty = 0; ty < this.template.heightTiles; ty++) {
      for (let tx = 0; tx < this.template.widthTiles; tx++) {
        const ch = this.getTile(tx, ty);
        const cx = tx * s + half;
        const cy = ty * s + half;

        if (ch === " ") {
          continue;
        }

        if (ch === "#" || ch === "C") {
          const door = this.doorTileLookup.get(`${tx},${ty}`);
          const showCrack =
            ch === "C" && (!door || door.secretRevealed || this.template.roomType === "secret");
          const belowWalkable =
            ty + 1 < this.template.heightTiles && !this.isSolidTile(this.getTile(tx, ty + 1));
          const wallAnim = showCrack
            ? "secret_crack"
            : belowWalkable
              ? "wall_front"
              : ty === 0 || ty === this.template.heightTiles - 1
                ? "wall_top"
                : "wall_trim";

          renderer.drawSprite({
            spriteId: wallSpriteId,
            animation: wallAnim,
            frameIndex: 0,
            x: cx,
            y: cy,
            fallbackOverride: {
              shape: "rect",
              fillColor: wallAnim === "wall_top" ? wallTopColor : wallColor,
              outlineColor: showCrack ? "#7DD3FC" : wallBorderColor,
              widthPx: s,
              heightPx: s,
            },
          });
          if (showCrack) {
            renderer.drawLine({
              x1: tx * s + 5,
              y1: ty * s + 6,
              x2: tx * s + s - 6,
              y2: ty * s + s - 5,
              color: "#7DD3FC",
              lineWidth: 1,
              alpha: 0.85,
            });
          }
          continue;
        }

        if (ch === "P") {
          renderer.drawSprite({
            spriteId: hazardsSpriteId,
            animation: "abyss",
            frameIndex: hazardFrame,
            x: cx,
            y: cy,
            fallbackOverride: {
              shape: "rect",
              fillColor: pitColor,
              outlineColor: PALETTE.background.pitRim,
              widthPx: s,
              heightPx: s,
            },
          });
          continue;
        }

        // Base stone floor tile for walkable / overlay hazard tiles
        const tileHash = (tx * 31 + ty * 17) & 15;
        const floorAnim =
          tileHash === 0
            ? "rune"
            : tileHash === 3 || tileHash === 11
              ? "cracked"
              : tileHash === 7
                ? "moss"
                : "plain";
        const checker = (tx + ty) % 2 === 0;
        renderer.drawSprite({
          spriteId: floorSpriteId,
          animation: floorAnim,
          frameIndex: 0,
          x: cx,
          y: cy,
          fallbackOverride: {
            shape: "rect",
            fillColor: checker ? floorColor : floorAltColor,
            outlineColor: wallBorderColor,
            widthPx: s,
            heightPx: s,
          },
        });

        // Hazard overlays
        if (ch === "W") {
          renderer.drawSprite({
            spriteId: hazardsSpriteId,
            animation: "spirit_pool",
            frameIndex: hazardFrame,
            x: cx,
            y: cy,
            fallbackOverride: {
              shape: "rect",
              fillColor: "#122B3B",
              outlineColor: "#2E6A85",
              widthPx: s,
              heightPx: s,
            },
          });
        } else if (ch === "O") {
          renderer.drawSprite({
            spriteId: hazardsSpriteId,
            animation: "spirit_oil",
            frameIndex: 0,
            x: cx,
            y: cy,
            fallbackOverride: {
              shape: "rect",
              fillColor: "#1F1A17",
              outlineColor: "#524435",
              widthPx: s,
              heightPx: s,
            },
          });
        } else if (ch === "T") {
          renderer.drawSprite({
            spriteId: hazardsSpriteId,
            animation: "poison_mist",
            frameIndex: 0,
            x: cx,
            y: cy,
            fallbackOverride: {
              shape: "rect",
              fillColor: "#1A2B20",
              outlineColor: "#386948",
              widthPx: s,
              heightPx: s,
            },
          });
        } else if (ch === "^") {
          renderer.drawSprite({
            spriteId: hazardsSpriteId,
            animation: spikesExtended ? "spike_extended" : "spike_retracted",
            frameIndex: 0,
            x: cx,
            y: cy,
            fallbackOverride: {
              shape: "rect",
              fillColor: spikesExtended ? "#94A3B8" : PALETTE.background.spikes,
              outlineColor: "#131720",
              widthPx: s - 6,
              heightPx: s - 6,
            },
          });
        }
      }
    }

    // Door overlays (seal barriers when locked, subtle spiritual threshold when open)
    for (const door of this.doors) {
      if (door.isSecret && !door.secretOpened) {
        continue;
      }
      const isHoriz = door.direction === "north" || door.direction === "south";
      const rx = door.tileX * s;
      const ry = door.tileY * s;
      const rw = (isHoriz ? door.widthTiles : 1) * s;
      const rh = (isHoriz ? 1 : door.widthTiles) * s;

      if (door.locked) {
        renderer.drawRect({
          x: rx + 1,
          y: ry + 1,
          width: rw - 2,
          height: rh - 2,
          fillColor: "#7F1D1D",
          strokeColor: "#F5D042",
          lineWidth: 2,
          alpha: 0.78,
        });
      } else {
        renderer.drawRect({
          x: rx + 2,
          y: ry + 2,
          width: rw - 4,
          height: rh - 4,
          strokeColor: door.isSecret ? "#7DD3FC" : accentColor,
          lineWidth: 1,
          alpha: 0.55,
        });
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
        if (this.isTileSolidAt(tx, ty) || (blockPits && this.isPitTile(ch))) {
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

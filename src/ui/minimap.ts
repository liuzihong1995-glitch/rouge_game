import type { DoorDirection, MinimapRoomSnapshot } from "./contract.js";
import { ROOM_TYPE_META } from "./constants.js";
import {
  applySpriteSlice,
  UI_SPRITE_SHEETS,
  type HudSpritePreloader,
} from "./sprites.js";

const CELL_STEP_X = 32;
const CELL_STEP_Y = 26;
const DOOR_THICKNESS = 4;
const DOOR_HALF_SPAN_X = 8;
const DOOR_HALF_SPAN_Y = 6;

export class MinimapController {
  private readonly doc: Document;
  private readonly stageEl: HTMLDivElement;
  private readonly roomLabelEl: HTMLSpanElement;
  private readonly unwatchIcons: () => void;
  private iconsLoaded = false;
  private lastSignature = "";
  private lastCurrentLabel = "";

  public constructor(
    doc: Document,
    stageEl: HTMLDivElement,
    roomLabelEl: HTMLSpanElement,
    preloader: HudSpritePreloader,
  ) {
    this.doc = doc;
    this.stageEl = stageEl;
    this.roomLabelEl = roomLabelEl;
    this.unwatchIcons = preloader.watch(UI_SPRITE_SHEETS.minimap.relativePath, (ok) => {
      this.iconsLoaded = ok;
      if (ok) {
        const iconNodes = this.stageEl.querySelectorAll<HTMLElement>(".rg-mm-icon");
        for (const node of iconNodes) {
          node.classList.add("rg-spr-loaded");
        }
      }
    });
  }

  public update(
    rooms: ReadonlyArray<MinimapRoomSnapshot>,
    currentRoomId: string,
  ): void {
    // Filter out undiscovered secret rooms per ui-contract.md
    const visibleRooms: MinimapRoomSnapshot[] = [];
    const hiddenSecretCoords = new Set<string>();
    let currentRoom: MinimapRoomSnapshot | null = null;

    for (let i = 0; i < rooms.length; i++) {
      const room = rooms[i]!;
      if (room.roomType === "secret" && !room.visited) {
        hiddenSecretCoords.add(`${room.gridX},${room.gridY}`);
        continue;
      }
      visibleRooms.push(room);
      if (room.id === currentRoomId) {
        currentRoom = room;
      } else if (!currentRoom && room.isCurrent) {
        currentRoom = room;
      }
    }

    const currentLabel = currentRoom
      ? ROOM_TYPE_META[currentRoom.roomType].label
      : "未知灵域";
    if (currentLabel !== this.lastCurrentLabel) {
      this.lastCurrentLabel = currentLabel;
      this.roomLabelEl.textContent = currentLabel;
    }

    // Build compact deterministic signature for 60Hz zero-write fast path
    let sig = `${currentRoomId}|`;
    for (let i = 0; i < visibleRooms.length; i++) {
      const r = visibleRooms[i]!;
      sig += `${r.id}:${r.gridX},${r.gridY},${r.roomType},${r.visited ? 1 : 0},${r.cleared ? 1 : 0},${r.isCurrent ? 1 : 0},${r.doors.join("")};`;
    }

    if (sig === this.lastSignature) {
      return;
    }
    this.lastSignature = sig;
    this.renderRooms(visibleRooms, currentRoom, hiddenSecretCoords);
  }

  private renderRooms(
    rooms: ReadonlyArray<MinimapRoomSnapshot>,
    currentRoom: MinimapRoomSnapshot | null,
    hiddenSecretCoords: ReadonlySet<string>,
  ): void {
    this.stageEl.replaceChildren();
    if (rooms.length === 0) {
      return;
    }

    // Center viewport on the current room (or bounding box center if none)
    let centerX = 0;
    let centerY = 0;
    if (currentRoom) {
      centerX = currentRoom.gridX;
      centerY = currentRoom.gridY;
    } else {
      let minX = rooms[0]!.gridX;
      let maxX = minX;
      let minY = rooms[0]!.gridY;
      let maxY = minY;
      for (let i = 1; i < rooms.length; i++) {
        const r = rooms[i]!;
        if (r.gridX < minX) minX = r.gridX;
        if (r.gridX > maxX) maxX = r.gridX;
        if (r.gridY < minY) minY = r.gridY;
        if (r.gridY > maxY) maxY = r.gridY;
      }
      centerX = (minX + maxX) / 2;
      centerY = (minY + maxY) / 2;
    }

    const coordIndex = new Map<string, MinimapRoomSnapshot>();
    for (const r of rooms) {
      coordIndex.set(`${r.gridX},${r.gridY}`, r);
    }

    const frag = this.doc.createDocumentFragment();
    const drawnCorridors = new Set<string>();

    // 1. Draw corridor door connectors first (under room tiles)
    for (const room of rooms) {
      const rx = Math.round((room.gridX - centerX) * CELL_STEP_X);
      const ry = Math.round((room.gridY - centerY) * CELL_STEP_Y);

      for (const dir of room.doors) {
        const { dx, dy } = doorOffset(dir);
        const nx = room.gridX + dx;
        const ny = room.gridY + dy;
        if (hiddenSecretCoords.has(`${nx},${ny}`)) {
          continue;
        }
        const neighbor = coordIndex.get(`${nx},${ny}`);

        // Avoid revealing an undiscovered secret room's corridor stub unless the current room explicitly lists it and neighbor isn't hidden
        const edgeKey =
          room.gridX < nx || (room.gridX === nx && room.gridY < ny)
            ? `${room.gridX},${room.gridY}-${nx},${ny}`
            : `${nx},${ny}-${room.gridX},${room.gridY}`;

        if (drawnCorridors.has(edgeKey)) {
          continue;
        }
        drawnCorridors.add(edgeKey);

        const connector = this.doc.createElement("div");
        connector.className = "rg-mm-door";
        const isVisitedLink = room.visited || Boolean(neighbor?.visited);
        connector.dataset.visited = isVisitedLink ? "true" : "false";

        if (dir === "east" || dir === "west") {
          const width = neighbor ? CELL_STEP_X : DOOR_HALF_SPAN_X + 8;
          const left =
            dir === "east"
              ? rx
              : neighbor
                ? rx - CELL_STEP_X
                : rx - width;
          connector.style.left = `${left}px`;
          connector.style.top = `${ry - DOOR_THICKNESS / 2}px`;
          connector.style.width = `${width}px`;
          connector.style.height = `${DOOR_THICKNESS}px`;
        } else {
          const height = neighbor ? CELL_STEP_Y : DOOR_HALF_SPAN_Y + 7;
          const top =
            dir === "south"
              ? ry
              : neighbor
                ? ry - CELL_STEP_Y
                : ry - height;
          connector.style.left = `${rx - DOOR_THICKNESS / 2}px`;
          connector.style.top = `${top}px`;
          connector.style.width = `${DOOR_THICKNESS}px`;
          connector.style.height = `${height}px`;
        }

        frag.appendChild(connector);
      }
    }

    // 2. Draw room tiles
    for (const room of rooms) {
      const meta = ROOM_TYPE_META[room.roomType];
      const rx = Math.round((room.gridX - centerX) * CELL_STEP_X);
      const ry = Math.round((room.gridY - centerY) * CELL_STEP_Y);

      const tile = this.doc.createElement("div");
      tile.className = "rg-mm-room";
      tile.style.left = `${rx}px`;
      tile.style.top = `${ry}px`;
      tile.style.setProperty("--rg-rm-border", meta.borderColor);
      tile.style.setProperty("--rg-rm-fill", meta.fillColor);
      const isCurrentRoom = currentRoom ? room === currentRoom : room.isCurrent;
      tile.dataset.roomType = room.roomType;
      tile.dataset.visited = room.visited ? "true" : "false";
      tile.dataset.cleared = room.cleared ? "true" : "false";
      tile.dataset.current = isCurrentRoom ? "true" : "false";
      tile.title = `${meta.label}${isCurrentRoom ? "（当前）" : room.cleared ? "（已清）" : ""}`;

      const icon = this.doc.createElement("span");
      icon.className = this.iconsLoaded
        ? "rg-spr rg-mm-icon rg-spr-loaded"
        : "rg-spr rg-mm-icon";
      applySpriteSlice(icon, UI_SPRITE_SHEETS.minimap, meta.spriteCol, 0);

      const fallback = this.doc.createElement("span");
      fallback.className = "rg-spr-fallback";
      fallback.textContent = meta.shortGlyph;
      icon.appendChild(fallback);

      const clearedDot = this.doc.createElement("span");
      clearedDot.className = "rg-mm-cleared-dot";

      tile.appendChild(icon);
      tile.appendChild(clearedDot);
      frag.appendChild(tile);
    }

    this.stageEl.appendChild(frag);
  }

  public dispose(): void {
    this.unwatchIcons();
    this.stageEl.replaceChildren();
    this.lastSignature = "";
    this.lastCurrentLabel = "";
  }
}

function doorOffset(dir: DoorDirection): { dx: number; dy: number } {
  switch (dir) {
    case "north":
      return { dx: 0, dy: -1 };
    case "south":
      return { dx: 0, dy: 1 };
    case "east":
      return { dx: 1, dy: 0 };
    case "west":
      return { dx: -1, dy: 0 };
  }
}

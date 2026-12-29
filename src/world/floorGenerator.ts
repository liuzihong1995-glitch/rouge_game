import { createSeededRng } from "../engine/rng.js";
import type {
  Direction4,
  RoomTemplateConfig,
  RoomType,
} from "../engine/types/schemas.js";

export interface GeneratedDoorEdge {
  readonly direction: Direction4;
  readonly targetRoomId: string;
  readonly isSecret: boolean;
}

export interface GeneratedRoomNode {
  readonly id: string;
  readonly gridX: number;
  readonly gridY: number;
  readonly roomType: RoomType;
  readonly template: RoomTemplateConfig;
  readonly doors: GeneratedDoorEdge[];
  readonly distanceFromStart: number;
}

export interface GeneratedFloorLayout {
  readonly seed: number;
  readonly floorNumber: number;
  readonly startRoomId: string;
  readonly bossRoomId: string;
  readonly secretRoomId: string;
  readonly rooms: ReadonlyMap<string, GeneratedRoomNode>;
}

const DIRECTIONS: readonly { dir: Direction4; dx: number; dy: number }[] = [
  { dir: "north", dx: 0, dy: -1 },
  { dir: "south", dx: 0, dy: 1 },
  { dir: "east", dx: 1, dy: 0 },
  { dir: "west", dx: -1, dy: 0 },
];

export function oppositeDirection(dir: Direction4): Direction4 {
  switch (dir) {
    case "north":
      return "south";
    case "south":
      return "north";
    case "east":
      return "west";
    case "west":
      return "east";
  }
}

function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

function getTemplatesByType(
  templates: ReadonlyMap<string, RoomTemplateConfig>,
  type: RoomType,
  preferredTags?: readonly string[],
): RoomTemplateConfig[] {
  const list: RoomTemplateConfig[] = [];
  for (const t of templates.values()) {
    if (t.roomType === type && t.id !== "room_combat_sandbox_01") {
      list.push(t);
    }
  }
  if (list.length === 0) {
    for (const t of templates.values()) {
      if (t.roomType === type) {
        list.push(t);
      }
    }
  }
  list.sort((a, b) => a.id.localeCompare(b.id));

  if (preferredTags && preferredTags.length > 0 && list.length > 1) {
    const tagSet = new Set(preferredTags);
    const tagged = list.filter((t) => (t.tags ?? []).some((tag) => tagSet.has(tag)));
    if (tagged.length > 0) {
      return tagged;
    }
  }
  return list;
}

/**
 * Deterministic procedural Floor 1 generator (docs/milestones.md §2.5):
 * Guarantees for ANY seed:
 * - Zero spatial overlaps on integer (gridX, gridY) grid
 * - 100% connected graph reachable from `start`
 * - Contains all 7 required room types:
 *     1 × start, 6~8 × combat, 2 × treasure, 1 × shop, 1 × special, 1 × secret, 1 × boss
 * - `boss` is placed as a degree-1 sanctuary at maximal topological distance from `start`
 * - `secret` is attached via a cracked secret door (`isSecret: true`) to a non-boss room
 */
export function generateFloorLayout(
  seed: number | string,
  roomTemplates: ReadonlyMap<string, RoomTemplateConfig>,
  options?: {
    floorNumber?: number;
    combatRoomCount?: number;
    roomTemplateTags?: readonly string[];
  },
): GeneratedFloorLayout {
  const rng = createSeededRng(seed);
  const floorNumber = options?.floorNumber ?? 1;
  const targetCombatCount = options?.combatRoomCount ?? rng.int(6, 8);
  const tags = options?.roomTemplateTags;

  const startTemplates = getTemplatesByType(roomTemplates, "start", tags);
  const combatTemplates = getTemplatesByType(roomTemplates, "combat", tags);
  const treasureTemplates = getTemplatesByType(roomTemplates, "treasure", tags);
  const shopTemplates = getTemplatesByType(roomTemplates, "shop", tags);
  const specialTemplates = getTemplatesByType(roomTemplates, "special", tags);
  const secretTemplates = getTemplatesByType(roomTemplates, "secret", tags);
  const bossTemplates = getTemplatesByType(roomTemplates, "boss", tags);

  if (
    startTemplates.length === 0 ||
    combatTemplates.length === 0 ||
    treasureTemplates.length === 0 ||
    shopTemplates.length === 0 ||
    specialTemplates.length === 0 ||
    secretTemplates.length === 0 ||
    bossTemplates.length === 0
  ) {
    throw new Error("Missing required room template category for procedural floor generation");
  }

  const rooms = new Map<string, GeneratedRoomNode>();
  const occupied = new Map<string, string>(); // coordKey -> roomId
  let nextIdx = 0;

  const createNode = (
    roomType: RoomType,
    template: RoomTemplateConfig,
    gridX: number,
    gridY: number,
    distanceFromStart: number,
  ): GeneratedRoomNode => {
    const id = `f${floorNumber}_${roomType}_${nextIdx++}`;
    const node: GeneratedRoomNode = {
      id,
      gridX,
      gridY,
      roomType,
      template,
      doors: [],
      distanceFromStart,
    };
    rooms.set(id, node);
    occupied.set(coordKey(gridX, gridY), id);
    return node;
  };

  const linkNodes = (a: GeneratedRoomNode, b: GeneratedRoomNode, dir: Direction4, isSecret: boolean) => {
    if (!a.doors.some((d) => d.direction === dir)) {
      a.doors.push({ direction: dir, targetRoomId: b.id, isSecret });
    }
    const opp = oppositeDirection(dir);
    if (!b.doors.some((d) => d.direction === opp)) {
      b.doors.push({ direction: opp, targetRoomId: a.id, isSecret });
    }
  };

  const getFreeNeighbors = (
    node: GeneratedRoomNode,
    avoidAdjacentToId?: string,
  ): Array<{ dir: Direction4; x: number; y: number }> => {
    const validDirs = new Set(node.template.doors.map((d) => d.direction));
    const list: Array<{ dir: Direction4; x: number; y: number }> = [];
    for (const d of DIRECTIONS) {
      if (!validDirs.has(d.dir)) continue;
      const nx = node.gridX + d.dx;
      const ny = node.gridY + d.dy;
      if (occupied.has(coordKey(nx, ny))) continue;
      if (avoidAdjacentToId) {
        let touchesAvoid = false;
        for (const adj of DIRECTIONS) {
          if (occupied.get(coordKey(nx + adj.dx, ny + adj.dy)) === avoidAdjacentToId) {
            touchesAvoid = true;
            break;
          }
        }
        if (touchesAvoid) continue;
      }
      list.push({ dir: d.dir, x: nx, y: ny });
    }
    return list;
  };

  // 1. Place Start Room at (0, 0)
  const startNode = createNode("start", rng.pick(startTemplates), 0, 0, 0);

  // 2. Grow main spine of 4 combat rooms marching outward in a primary heading
  const primaryHeading = rng.pick(DIRECTIONS);
  const spineLength = Math.min(4, targetCombatCount);
  let spineTip = startNode;
  const combatNodes: GeneratedRoomNode[] = [];

  for (let i = 0; i < spineLength; i++) {
    const free = getFreeNeighbors(spineTip);
    // Prefer moving further from (0, 0) along primary heading
    free.sort((a, b) => {
      const distA = Math.abs(a.x) + Math.abs(a.y);
      const distB = Math.abs(b.x) + Math.abs(b.y);
      const alignA = a.dir === primaryHeading.dir ? 1.5 : 0;
      const alignB = b.dir === primaryHeading.dir ? 1.5 : 0;
      return distB + alignB - (distA + alignA);
    });
    const topPool = free.slice(0, Math.min(2, free.length));
    const choice = rng.pick(topPool);
    const tmpl = combatTemplates[i % combatTemplates.length]!;
    const nextNode = createNode("combat", tmpl, choice.x, choice.y, spineTip.distanceFromStart + 1);
    linkNodes(spineTip, nextNode, choice.dir, false);
    combatNodes.push(nextNode);
    spineTip = nextNode;
  }

  // 3. Place Boss Room at the farthest tip of the main spine (strict degree-1 leaf)
  const bossCandidates = getFreeNeighbors(spineTip);
  bossCandidates.sort((a, b) => Math.abs(b.x) + Math.abs(b.y) - (Math.abs(a.x) + Math.abs(a.y)));
  const bossChoice = bossCandidates[0]!;
  const bossNode = createNode(
    "boss",
    rng.pick(bossTemplates),
    bossChoice.x,
    bossChoice.y,
    spineTip.distanceFromStart + 1,
  );
  linkNodes(spineTip, bossNode, bossChoice.dir, false);

  // Helper to attach a room to any non-boss host with free cardinal space
  const attachBranch = (
    roomType: RoomType,
    template: RoomTemplateConfig,
    hosts: GeneratedRoomNode[],
    isSecret: boolean,
  ): GeneratedRoomNode => {
    const shuffledHosts = rng.shuffle(hosts);
    // First pass: prefer hosts with fewer doors and avoid touching boss
    shuffledHosts.sort((a, b) => a.doors.length - b.doors.length);

    for (const avoidBoss of [true, false]) {
      for (const host of shuffledHosts) {
        if (host.id === bossNode.id) continue;
        const free = getFreeNeighbors(host, avoidBoss ? bossNode.id : undefined);
        if (free.length === 0) continue;
        const choice = rng.pick(free);
        const child = createNode(
          roomType,
          template,
          choice.x,
          choice.y,
          host.distanceFromStart + 1,
        );
        linkNodes(host, child, choice.dir, isSecret);
        return child;
      }
    }

    // Guaranteed fallback: extend outward from any non-boss node
    const allNonBoss = [...rooms.values()].filter((r) => r.id !== bossNode.id);
    for (const host of allNonBoss) {
      const free = getFreeNeighbors(host);
      if (free.length > 0) {
        const choice = free[0]!;
        const child = createNode(
          roomType,
          template,
          choice.x,
          choice.y,
          host.distanceFromStart + 1,
        );
        linkNodes(host, child, choice.dir, isSecret);
        return child;
      }
    }
    throw new Error(`Unable to place ${roomType} room on floor grid`);
  };

  // 4. Add remaining combat branches (keeping distance < boss distance)
  while (combatNodes.length < targetCombatCount) {
    const eligibleHosts = [startNode, ...combatNodes].filter(
      (n) => n.distanceFromStart + 1 < bossNode.distanceFromStart,
    );
    const tmpl = rng.pick(combatTemplates);
    const added = attachBranch(
      "combat",
      tmpl,
      eligibleHosts.length > 0 ? eligibleHosts : [startNode, ...combatNodes],
      false,
    );
    combatNodes.push(added);
  }

  // 5. Attach required side rooms: 2 treasure, 1 shop, 1 special
  const sideHosts = (): GeneratedRoomNode[] =>
    [startNode, ...combatNodes].filter(
      (n) => n.distanceFromStart + 1 <= bossNode.distanceFromStart,
    );

  const treasure1 = attachBranch("treasure", rng.pick(treasureTemplates), sideHosts(), false);
  const treasure2 = attachBranch("treasure", rng.pick(treasureTemplates), sideHosts(), false);
  const shopNode = attachBranch("shop", rng.pick(shopTemplates), sideHosts(), false);
  const specialNode = attachBranch("special", rng.pick(specialTemplates), sideHosts(), false);

  // 6. Attach 1 secret room via a secret door to a non-boss room (preferring combat/shop/treasure)
  const secretHosts = [...combatNodes, shopNode, treasure1, treasure2, specialNode, startNode];
  const secretNode = attachBranch("secret", rng.pick(secretTemplates), secretHosts, true);

  return {
    seed: rng.seed,
    floorNumber,
    startRoomId: startNode.id,
    bossRoomId: bossNode.id,
    secretRoomId: secretNode.id,
    rooms,
  };
}

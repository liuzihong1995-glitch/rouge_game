import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { generateFloorLayout, oppositeDirection } from "../src/world/floorGenerator.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

describe("Procedural Floor 1 Generator & Room Loop (ENG-04)", () => {
  it("produces identical deterministic layouts for the same seed", () => {
    const a = generateFloorLayout("xianxia-seed-42", REAL_BUNDLE.rooms);
    const b = generateFloorLayout("xianxia-seed-42", REAL_BUNDLE.rooms);

    expect(a.seed).toBe(b.seed);
    expect(a.startRoomId).toBe(b.startRoomId);
    expect(a.bossRoomId).toBe(b.bossRoomId);
    expect(a.secretRoomId).toBe(b.secretRoomId);
    expect([...a.rooms.keys()]).toEqual([...b.rooms.keys()]);
    for (const [id, roomA] of a.rooms) {
      const roomB = b.rooms.get(id)!;
      expect(roomA.gridX).toBe(roomB.gridX);
      expect(roomA.gridY).toBe(roomB.gridY);
      expect(roomA.roomType).toBe(roomB.roomType);
      expect(roomA.doors).toEqual(roomB.doors);
    }
  });

  it("generates 100% connected, overlap-free floors containing all 7 required room types across 120 seeds", () => {
    for (let seed = 1; seed <= 120; seed++) {
      const floor = generateFloorLayout(seed * 7919 + 13, REAL_BUNDLE.rooms);

      // 1. Unique grid coordinates (zero overlaps)
      const coords = new Set<string>();
      const countsByType = new Map<string, number>();

      for (const room of floor.rooms.values()) {
        const key = `${room.gridX},${room.gridY}`;
        expect(coords.has(key)).toBe(false);
        coords.add(key);
        countsByType.set(room.roomType, (countsByType.get(room.roomType) ?? 0) + 1);

        // Symmetric door validation
        for (const edge of room.doors) {
          const neighbor = floor.rooms.get(edge.targetRoomId);
          expect(neighbor).toBeDefined();
          const back = neighbor!.doors.find((d) => d.targetRoomId === room.id);
          expect(back).toBeDefined();
          expect(back!.direction).toBe(oppositeDirection(edge.direction));
          expect(back!.isSecret).toBe(edge.isSecret);
        }
      }

      // 2. All 7 required room types present
      expect(countsByType.get("start")).toBe(1);
      const combatCount = countsByType.get("combat") ?? 0;
      expect(combatCount).toBeGreaterThanOrEqual(6);
      expect(combatCount).toBeLessThanOrEqual(8);
      expect(countsByType.get("treasure")).toBe(2);
      expect(countsByType.get("shop")).toBe(1);
      expect(countsByType.get("special")).toBe(1);
      expect(countsByType.get("secret")).toBe(1);
      expect(countsByType.get("boss")).toBe(1);

      // 3. Boss room is a degree-1 leaf
      const boss = floor.rooms.get(floor.bossRoomId)!;
      expect(boss.doors).toHaveLength(1);

      // 4. Secret room connected exclusively via secret door
      const secret = floor.rooms.get(floor.secretRoomId)!;
      expect(secret.doors.length).toBeGreaterThanOrEqual(1);
      expect(secret.doors.every((d) => d.isSecret)).toBe(true);

      // 5. BFS reachability from start: all non-secret rooms reachable without secret doors,
      //    and 100% of rooms reachable when secret doors are opened.
      const reachableNormal = new Set<string>([floor.startRoomId]);
      const queueNormal = [floor.startRoomId];
      while (queueNormal.length > 0) {
        const cur = floor.rooms.get(queueNormal.shift()!)!;
        for (const d of cur.doors) {
          if (d.isSecret || reachableNormal.has(d.targetRoomId)) continue;
          reachableNormal.add(d.targetRoomId);
          queueNormal.push(d.targetRoomId);
        }
      }
      expect(reachableNormal.size).toBe(floor.rooms.size - 1);
      expect(reachableNormal.has(floor.bossRoomId)).toBe(true);
      expect(reachableNormal.has(floor.secretRoomId)).toBe(false);

      const reachableAll = new Set<string>([floor.startRoomId]);
      const queueAll = [floor.startRoomId];
      while (queueAll.length > 0) {
        const cur = floor.rooms.get(queueAll.shift()!)!;
        for (const d of cur.doors) {
          if (reachableAll.has(d.targetRoomId)) continue;
          reachableAll.add(d.targetRoomId);
          queueAll.push(d.targetRoomId);
        }
      }
      expect(reachableAll.size).toBe(floor.rooms.size);
    }
  });

  it("locks doors on entering combat room, spawns waves sequentially, and unlocks on full clear", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, { seed: 2026 });
    const combatRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "combat")!;
    expect(combatRoom.node.template.waves.length).toBeGreaterThanOrEqual(2);

    sim.enterRoom(combatRoom.node.id);
    expect(sim.currentRoom.cleared).toBe(false);
    expect(sim.currentRoom.world.doors.every((d) => d.locked)).toBe(true);

    // Advance enough for wave 0 delayed spawns (up to 400ms)
    for (let i = 0; i < 30; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    const wave0Count = sim.enemySystem.aliveCount;
    expect(wave0Count).toBeGreaterThan(0);

    // Clear all waves one by one
    const totalWaves = combatRoom.node.template.waves.length;
    for (let w = 0; w < totalWaves; w++) {
      for (const e of sim.enemySystem.allEnemies) {
        if (e.alive) e.takeDamage(9999);
      }
      // Step forward so next wave spawns (including delayMs) or room clears
      for (let i = 0; i < 30; i++) {
        sim.step(FIXED_DT, createEmptyInput());
      }
    }

    expect(sim.enemySystem.aliveCount).toBe(0);
    expect(sim.currentRoom.cleared).toBe(true);
    expect(sim.currentRoom.world.doors.every((d) => !d.locked)).toBe(true);
    expect(sim.roomsCleared).toBe(1);
  });

  it("reveals secret wall crack on weapon hit and opens secret room doorway with Blank (Q)", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, { seed: 777 });
    const secretRoom = sim.rooms.get(sim.layout.secretRoomId)!;
    const hostRoomId = secretRoom.node.doors[0]!.targetRoomId;
    const hostRoom = sim.rooms.get(hostRoomId)!;

    // Pre-mark host cleared so doors aren't combat-locked
    hostRoom.cleared = true;
    sim.enterRoom(hostRoomId);

    const secretDoor = sim.currentRoom.world.doors.find((d) => d.isSecret)!;
    expect(secretDoor.secretRevealed).toBe(false);
    expect(secretDoor.secretOpened).toBe(false);

    // Before opening, secret door is NOT leaked in minimap doors of host room
    const snapBefore = sim.buildHudSnapshot();
    const hostSnapBefore = snapBefore.minimap.rooms.find((r) => r.id === hostRoomId)!;
    expect(hostSnapBefore.doors).not.toContain(secretDoor.direction);

    // Reveal crack directly via projectile wall-hit detector
    const wx = secretDoor.tileX * sim.room.tileSize + 12;
    const wy = secretDoor.tileY * sim.room.tileSize + 12;
    expect(sim.room.revealSecretWallNear(wx, wy)).toBe(true);
    expect(secretDoor.secretRevealed).toBe(true);

    // Trigger Blank (Q) -> blasts open secret doorway & reciprocal secret room wall
    const blanksBefore = sim.blankSystem.blanks;
    sim.step(FIXED_DT, createEmptyInput({ blankPressed: true }));
    expect(sim.blankSystem.blanks).toBe(blanksBefore - 1);
    expect(secretDoor.secretOpened).toBe(true);
    expect(secretRoom.world.doors.every((d) => d.secretOpened)).toBe(true);

    // After opening, host room minimap doors include the opened secret corridor
    const snapAfter = sim.buildHudSnapshot();
    const hostSnapAfter = snapAfter.minimap.rooms.find((r) => r.id === hostRoomId)!;
    expect(hostSnapAfter.doors).toContain(secretDoor.direction);
  });
});

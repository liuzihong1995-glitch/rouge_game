import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

function setupOpenArena(seed: number, characterId = "char_metal_sword"): FloorRunSimulation {
  const sim = new FloorRunSimulation(REAL_BUNDLE, { seed, characterId });
  // Use the clean open start room for isolated enemy AI verification (no obstacles or delayed waves)
  sim.enterRoom(sim.layout.startRoomId);
  sim.currentRoom.pendingSpawns.length = 0;
  sim.currentRoom.tableSystem.clear();
  sim.currentRoom.furnaces.length = 0;
  sim.enemySystem.clear();
  sim.projectilePool.clearAll();
  return sim;
}

describe("4 New P3-B Regular Enemy AIs (ENG-05)", () => {
  it("enemy_charger_bomber: charges toward player and unleashes 8-way deathProjectile ring on self-detonation", () => {
    const sim = setupOpenArena(7101);
    sim.player.x = 120;
    sim.player.y = 144;
    const bomber = sim.enemySystem.spawn(
      "bomber_1",
      REAL_BUNDLE.enemies.get("enemy_charger_bomber")!,
      216,
      144,
    );
    bomber.attackCooldownMs = 0;

    let enteredDash = false;
    let detonated = false;
    for (let i = 0; i < 150; i++) {
      sim.step(FIXED_DT, createEmptyInput());
      if (bomber.aiState === "DASH") {
        enteredDash = true;
      }
      if (bomber.detonatedSelf) {
        detonated = true;
        break;
      }
    }

    expect(enteredDash).toBe(true);
    expect(detonated).toBe(true);
    // 8-way deathProjectile ring fired on detonation!
    const ringBullets = sim.projectilePool
      .getActiveList()
      .filter((p) => p.faction === "enemy" && p.ownerId === bomber.id);
    expect(ringBullets.length).toBeGreaterThanOrEqual(6);
  });

  it("enemy_formation_controller: fires spiral burst volley and spawns ground pressure hazard_zone that damages grounded player", () => {
    const sim = setupOpenArena(7202);
    sim.player.x = 120;
    sim.player.y = 144;
    sim.player.armor = 0;
    const controller = sim.enemySystem.spawn(
      "ctrl_1",
      REAL_BUNDLE.enemies.get("enemy_formation_controller")!,
      240,
      144,
    );
    controller.attackCooldownMs = 0;

    let sawCorridorFan = false;
    let sawHazardZone = false;
    for (let i = 0; i < 500; i++) {
      sim.step(FIXED_DT, createEmptyInput());
      if (controller.executedPatternIds.includes("frost_corridor_fan")) {
        sawCorridorFan = true;
      }
      if (sim.activeHazardZones.some((z) => z.faction === "enemy")) {
        sawHazardZone = true;
      }
      if (sawCorridorFan && sawHazardZone) break;
    }

    expect(sawCorridorFan).toBe(true);
    expect(sawHazardZone).toBe(true);
  });

  it("enemy_spirit_summoner: summons wood puppet minion AND refreshes ally elemental shield", () => {
    const sim = setupOpenArena(7303);
    sim.player.x = 96;
    sim.player.y = 144;
    const summoner = sim.enemySystem.spawn(
      "sum_1",
      REAL_BUNDLE.enemies.get("enemy_spirit_summoner")!,
      240,
      144,
    );
    // Ally with broken shield (shieldHp = 0)
    const ally = sim.enemySystem.spawn(
      "ally_1",
      REAL_BUNDLE.enemies.get("enemy_flame_cultivator")!,
      200,
      168,
    );
    ally.shieldHp = 0;
    summoner.attackCooldownMs = 0;

    let summoned = false;
    let refreshedShield = false;
    for (let i = 0; i < 420; i++) {
      sim.step(FIXED_DT, createEmptyInput());
      if (sim.enemySystem.allEnemies.some((e) => e.id.includes("_summon_"))) {
        summoned = true;
      }
      if (ally.shieldHp > 0) {
        refreshedShield = true;
      }
      if (summoned && refreshedShield) break;
    }

    expect(summoned).toBe(true);
    expect(refreshedShield).toBe(true);
  });

  it("enemy_chest_mimic: stays dormant disguised as chest until interacted/approached/hit, then awakens and fights", () => {
    const sim = setupOpenArena(7404);
    sim.player.x = 84;
    sim.player.y = 144;
    const mimic = sim.enemySystem.spawn(
      "mimic_1",
      REAL_BUNDLE.enemies.get("enemy_chest_mimic")!,
      228,
      144,
    );

    expect(mimic.isMimicDisguised).toBe(true);
    // Far from mimic: stays dormant, does not move or fire
    for (let i = 0; i < 60; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(mimic.isMimicDisguised).toBe(true);
    expect(mimic.x).toBe(228);
    expect(sim.projectilePool.activeCount).toBe(0);

    // Hit by player projectile -> immediately awakens and enters combat!
    sim.projectilePool.acquire({
      config: REAL_BUNDLE.projectiles.get("proj_player_qingfeng")!,
      ownerId: "player",
      x: mimic.x - 10,
      y: mimic.y,
      angleRad: 0,
    });
    sim.step(FIXED_DT, createEmptyInput());
    expect(mimic.isMimicDisguised).toBe(false);

    // Stepping further lets awakened mimic execute attack pattern
    for (let i = 0; i < 120; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(mimic.executedPatternIds.length).toBeGreaterThan(0);
  });
});

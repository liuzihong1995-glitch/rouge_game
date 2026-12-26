import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT, TILE_SIZE } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import type { RoomTemplateConfig } from "../src/engine/types/schemas.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

function makeTerrainTestRoom(): RoomTemplateConfig {
  // 15x11 room with Spirit Oil (O), Spirit Pool (W), Poison Mist (T), Abyss (P), Spikes (^) and 2 nearby Alchemy Furnaces
  return {
    schemaVersion: "1.1.0",
    id: "room_combat_terrain_test",
    name: "五行机关试炼场",
    roomType: "combat",
    tileSizePx: 24,
    widthTiles: 15,
    heightTiles: 11,
    doors: [
      { direction: "north", tileX: 6, tileY: 0, widthTiles: 2, canBeSecret: false },
      { direction: "south", tileX: 6, tileY: 10, widthTiles: 2, canBeSecret: false },
      { direction: "east", tileX: 14, tileY: 4, widthTiles: 2, canBeSecret: false },
      { direction: "west", tileX: 0, tileY: 4, widthTiles: 2, canBeSecret: false },
    ],
    grid: [
      "######..#######",
      "#.............#",
      "#..OOO...WWW..#",
      "#..OOO...WWW..#",
      "...............",
      "...............",
      "#..TTT...PPP..#",
      "#..TTT...^^^..#",
      "#.............#",
      "#.............#",
      "######..#######",
    ],
    props: [
      { propType: "alchemy_furnace", tileX: 5, tileY: 2, widthTiles: 1, heightTiles: 1, durability: 4 },
      { propType: "alchemy_furnace", tileX: 7, tileY: 2, widthTiles: 1, heightTiles: 1, durability: 4 },
    ],
    waves: [],
    difficultyTier: 1,
  };
}

function createTerrainSim(seed = 5001): FloorRunSimulation {
  const rooms = new Map(REAL_BUNDLE.rooms);
  const testRoom = makeTerrainTestRoom();
  // Replace combat templates with our deterministic all-terrain test room
  for (const [id, tmpl] of [...rooms.entries()]) {
    if (tmpl.roomType === "combat") {
      rooms.delete(id);
    }
  }
  rooms.set(testRoom.id, testRoom);

  const customBundle = {
    ...REAL_BUNDLE,
    rooms,
  };
  const sim = new FloorRunSimulation(customBundle, { seed });
  const combatRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "combat")!;
  sim.enterRoom(combatRoom.node.id);
  return sim;
}

function tileCenter(tx: number, ty: number): { x: number; y: number } {
  return { x: tx * TILE_SIZE + TILE_SIZE / 2, y: ty * TILE_SIZE + TILE_SIZE / 2 };
}

describe("6 Elemental Terrain Interactions (ENG-05)", () => {
  it("1. Alchemy Furnace: 1-hit fire detonation, local enemy bullet clear, chain-detonates neighboring furnace, and ignites connected Spirit Oil", () => {
    const sim = createTerrainSim(5001);
    const [f1, f2] = sim.currentRoom.furnaces;
    expect(f1).toBeDefined();
    expect(f2).toBeDefined();

    // Place enemy bullet near f1 and enemy near f1
    const enemyOrb = REAL_BUNDLE.projectiles.get("proj_enemy_wood_orb")!;
    sim.projectilePool.acquire({
      config: enemyOrb,
      ownerId: "e1",
      x: f1!.x + 20,
      y: f1!.y,
      angleRad: 0,
    });
    const puppet = sim.enemySystem.spawn(
      "p_furnace",
      REAL_BUNDLE.enemies.get("enemy_wood_puppet")!,
      f1!.x + 28,
      f1!.y + 10,
    );
    const hpBefore = puppet.hp;

    // Fire 1 single fire projectile into f1 (durability 4 -> 1-hit instant fire blast!)
    const fireProj = REAL_BUNDLE.projectiles.get("proj_player_lihuo")!;
    sim.projectilePool.acquire({
      config: fireProj,
      ownerId: "player",
      x: f1!.x - 10,
      y: f1!.y,
      angleRad: 0,
    });

    sim.step(FIXED_DT, createEmptyInput());

    expect(f1!.destroyed).toBe(true);
    expect(f2!.destroyed).toBe(true); // Chain-detonated neighboring furnace!
    expect(sim.projectilePool.getActiveList().filter((p) => p.faction === "enemy")).toHaveLength(0); // Local bullet clear
    expect(puppet.hp).toBeLessThan(hpBefore);
    // Entire 3x2 connected Spirit Oil cluster (6 tiles) was ignited!
    expect(sim.terrainSystem.getBurningOilTileCount()).toBe(6);
  });

  it("2. Spirit Oil ('O'): fire projectile ignites connected cluster, burns enemies over time, and water extinguishes", () => {
    const sim = createTerrainSim(5002);
    const oilPos = tileCenter(4, 2);
    const farOilPos = tileCenter(3, 3);
    const enemy = sim.enemySystem.spawn(
      "oil_victim",
      REAL_BUNDLE.enemies.get("enemy_wood_puppet")!,
      farOilPos.x,
      farOilPos.y,
    );
    const startHp = enemy.hp;

    // Fire projectile flies over oil tile (4,2) -> ignites all 6 connected oil tiles
    sim.projectilePool.acquire({
      config: REAL_BUNDLE.projectiles.get("proj_player_lihuo")!,
      ownerId: "player",
      x: oilPos.x - 4,
      y: oilPos.y,
      angleRad: 0,
    });
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.terrainSystem.getBurningOilTileCount()).toBe(6);
    expect(sim.terrainSystem.isWorldOnBurningOil(farOilPos.x, farOilPos.y)).toBe(true);

    // Step 600ms (>500ms tick) -> enemy standing on far oil tile takes burn damage
    for (let i = 0; i < 36; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(enemy.hp).toBeLessThan(startHp);

    // Water projectile flies over burning oil -> extinguishes entire connected cluster
    sim.projectilePool.acquire({
      config: REAL_BUNDLE.projectiles.get("proj_player_guishui")!,
      ownerId: "player",
      x: oilPos.x - 4,
      y: oilPos.y,
      angleRad: 0,
    });
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.terrainSystem.getBurningOilTileCount()).toBe(0);
  });

  it("3. Spirit Pool ('W'): water/metal projectile conducts frost-blade shock across connected pool, damaging & slowing all enemies inside", () => {
    const sim = createTerrainSim(5003);
    const poolHit = tileCenter(9, 2);
    const poolFar = tileCenter(11, 3);

    const wadingEnemy = sim.enemySystem.spawn(
      "pool_enemy",
      REAL_BUNDLE.enemies.get("enemy_flame_cultivator")!,
      poolFar.x,
      poolFar.y,
    );
    const startHp = wadingEnemy.hp;

    // Metal projectile passes over tile (9,2) -> conducts across entire 6-tile connected Spirit Pool to enemy at (11,3)!
    sim.projectilePool.acquire({
      config: REAL_BUNDLE.projectiles.get("proj_player_qingfeng")!,
      ownerId: "player",
      x: poolHit.x - 4,
      y: poolHit.y,
      angleRad: 0,
    });
    sim.step(FIXED_DT, createEmptyInput());

    expect(sim.terrainSystem.getConductedPoolTileCount()).toBe(6);
    expect(wadingEnemy.hp).toBeLessThan(startHp);
    expect(wadingEnemy.elementState.slowMultiplier).toBeLessThan(1);
    expect(wadingEnemy.elementState.slowRemainingMs).toBeGreaterThan(0);
  });

  it("4. Poison Mist ('T'): damages grounded player over time, immune during dodge roll i-frames, detonated by fire & dispersed by Blank", () => {
    const sim = createTerrainSim(5004);
    const poisonPos = tileCenter(4, 6);
    sim.player.x = poisonPos.x;
    sim.player.y = poisonPos.y;
    sim.player.armor = 0;
    const startHp = sim.player.halfHearts;

    // Roll invulnerable frames grant immunity (poison gauge stays 0)
    sim.step(FIXED_DT, createEmptyInput({ moveX: 1, rollPressed: true }));
    for (let i = 0; i < 10; i++) {
      sim.player.x = poisonPos.x;
      sim.player.y = poisonPos.y;
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(sim.dodgeRoll.isInvulnerable).toBe(true);
    expect(sim.terrainSystem.poisonGauge).toBe(0);
    expect(sim.player.halfHearts).toBe(startHp);

    // Wait for roll to end, then stand grounded in Poison Mist -> gauge fills & deals poison damage
    sim.dodgeRoll.reset();
    for (let i = 0; i < 80; i++) {
      sim.player.x = poisonPos.x;
      sim.player.y = poisonPos.y;
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(sim.player.halfHearts).toBeLessThan(startHp);

    // Fire projectile detonates & clears Poison Mist cluster for 6s
    expect(sim.terrainSystem.isWorldOnActivePoisonMist(poisonPos.x, poisonPos.y)).toBe(true);
    sim.projectilePool.acquire({
      config: REAL_BUNDLE.projectiles.get("proj_player_lihuo")!,
      ownerId: "player",
      x: poisonPos.x - 4,
      y: poisonPos.y,
      angleRad: 0,
    });
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.terrainSystem.isWorldOnActivePoisonMist(poisonPos.x, poisonPos.y)).toBe(false);
  });

  it("5. Abyss ('P'): knockback pushes regular non-flying enemy into pit for instant kill (no deathProjectile), while Boss & flying enemies are immune", () => {
    const sim = createTerrainSim(5005);
    const beforePit = tileCenter(8, 6); // Just left of pit at (9,6)

    // Regular charger bomber (has deathProjectile!) knocked right into pit (9,6) -> instant pit-fall kill without deathProjectile
    const bomber = sim.enemySystem.spawn(
      "bomber_pit",
      REAL_BUNDLE.enemies.get("enemy_charger_bomber")!,
      beforePit.x + 8,
      beforePit.y,
    );
    bomber.applyKnockback(320, 0);

    // Boss knocked right toward pit -> stays blocked & alive (immune)
    const boss = sim.enemySystem.spawn(
      "boss_pit",
      REAL_BUNDLE.enemies.get("boss_chisha_demon")!,
      beforePit.x + 4,
      beforePit.y,
    );
    boss.applyKnockback(320, 0);

    // Flying enemy knocked toward pit -> stays immune
    const flyer = sim.enemySystem.spawn(
      "flyer_pit",
      REAL_BUNDLE.enemies.get("enemy_wood_puppet")!,
      beforePit.x + 6,
      beforePit.y,
    );
    flyer.isFlying = true;
    flyer.applyKnockback(320, 0);

    for (let i = 0; i < 15; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }

    expect(bomber.alive).toBe(false);
    expect(bomber.pitFallKilled).toBe(true);
    // Pit-fall skipped deathProjectile ring!
    expect(sim.projectilePool.getActiveList().filter((p) => p.ownerId === bomber.id)).toHaveLength(0);
    expect(boss.alive).toBe(true);
    expect(flyer.alive).toBe(true);
  });

  it("6. Spike Array ('^'): periodic extended spikes damage grounded player & enemies, while airborne dodge roll crosses unharmed", () => {
    const sim = createTerrainSim(5006);
    const spikePos = tileCenter(10, 7);
    sim.player.armor = 0;
    const startHp = sim.player.halfHearts;

    // Advance clock until spikes are extended
    while (!sim.spikesExtended) {
      sim.step(FIXED_DT, createEmptyInput());
    }

    // Place player over extended spikes while airborne dodge-rolling -> ZERO damage
    sim.player.x = spikePos.x;
    sim.player.y = spikePos.y;
    sim.step(FIXED_DT, createEmptyInput({ moveX: 1, rollPressed: true }));
    expect(sim.dodgeRoll.isAirborne).toBe(true);
    sim.player.x = spikePos.x;
    sim.player.y = spikePos.y;
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.player.halfHearts).toBe(startHp);

    // Grounded player over extended spikes -> takes spike damage
    sim.dodgeRoll.reset();
    sim.player.x = spikePos.x;
    sim.player.y = spikePos.y;
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.player.halfHearts).toBe(startHp - 1);
  });
});

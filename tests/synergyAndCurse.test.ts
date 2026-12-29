import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

describe("Synergy Engine, Curse Level, Shatter-Blank & Bullet/Dodge Mods (ENG-05)", () => {
  it("activates synergies on item/weapon acquisition, pushes banner + HudStateSnapshot.activeSynergies, and applies damage/pierce/bonusElementMark", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 6101,
      characterId: "char_metal_sword",
    });

    // Starts with 0 synergies; granting wpn_guishui_staff activates real syn_hanfeng_sword_intent!
    expect(sim.buildHudSnapshot().activeSynergies).toHaveLength(0);
    sim.grantWeaponById("wpn_guishui_staff");
    const afterStaffSyns = sim.buildHudSnapshot().activeSynergies ?? [];
    expect(afterStaffSyns.some((s) => s.id === "syn_hanfeng_sword_intent")).toBe(true);
    // Switch back to Qingfeng Sword for Frost Tassel Blade verification
    sim.selectWeaponSlot(0);

    // Grant item_xuanbing_tassel -> activates real syn_frost_tassel_blade (bonusElementMark: water)
    sim.grantItemById("item_xuanbing_tassel");
    const snap = sim.buildHudSnapshot();
    expect(snap.activeSynergies?.some((s) => s.id === "syn_frost_tassel_blade")).toBe(true);
    expect(sim.currentBannerText).toContain("法宝羁绊激活");
    expect(sim.currentBannerText).toContain("霜丝飞剑");
    expect(sim.synergyEngine.effects.projectilePierceBonus).toBeGreaterThanOrEqual(1);
    expect(sim.synergyEngine.effects.bonusElementMarks.some((m) => m.element === "water")).toBe(true);

    // Firing Qingfeng Sword (metal) now gains +1 pierce AND attaches water bonus mark -> triggers Hanfeng reaction!
    const combatRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "combat")!;
    sim.enterRoom(combatRoom.node.id);
    sim.enemySystem.clear();
    const target = sim.enemySystem.spawn(
      "syn_target",
      REAL_BUNDLE.enemies.get("enemy_wood_puppet")!,
      sim.player.x + 48,
      sim.player.y,
    );
    target.maxHp = 200;
    target.hp = 200;

    sim.step(
      FIXED_DT,
      createEmptyInput({
        aimWorldX: target.x,
        aimWorldY: target.y,
        fireHeld: true,
        firePressed: true,
      }),
    );
    const spawnedBullet = sim.projectilePool.getActiveList().find((p) => p.faction === "player")!;
    expect(spawnedBullet.remainingPierce).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < 15; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    // Metal sword + water bonus mark triggered react_hanfeng automatically!
    expect(sim.reactionEvents.some((e) => e.reactionId === "react_hanfeng")).toBe(true);
  });

  it("accumulates curseLevel from relics/synergies, pushes HUD curseLevel, and spawns cursed elites with higher HP & Dao Essence", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 6202,
      characterId: "char_metal_sword",
    });

    expect(sim.buildHudSnapshot().curseLevel).toBe(0);

    // Grant item_blood_demon_seal (curseDelta: +2) which also triggers syn_demon_pact (curseDelta: +1) => total 3
    sim.grantItemById("item_blood_demon_seal");
    expect(sim.curseLevel).toBe(3);
    expect(sim.buildHudSnapshot().curseLevel).toBe(3);

    // High curse promotes spawned regular enemies into cursed elites deterministically
    sim.addCurseLevel(4); // curseLevel = 7 -> 65% cursed elite rate
    let sawCursedElite = false;
    for (const room of sim.rooms.values()) {
      if (room.node.roomType !== "combat") continue;
      sim.enterRoom(room.node.id);
      for (let i = 0; i < 30; i++) {
        sim.step(FIXED_DT, createEmptyInput());
      }
      const elite = sim.enemySystem.allEnemies.find((e) => e.isCursedElite);
      if (elite) {
        sawCursedElite = true;
        expect(elite.maxHp).toBeGreaterThan(elite.config.stats.maxHp);
        const essenceBefore = sim.metaManager.daoEssence;
        // Kill cursed elite via player projectile so onEnemyDefeated awards bonus Dao Essence
        elite.hp = 1;
        elite.shieldHp = 0;
        sim.projectilePool.acquire({
          config: REAL_BUNDLE.projectiles.get("proj_player_qingfeng")!,
          ownerId: "player",
          x: elite.x - 4,
          y: elite.y,
          angleRad: 0,
        });
        sim.step(FIXED_DT, createEmptyInput());
        expect(elite.alive).toBe(false);
        expect(sim.metaManager.daoEssence).toBeGreaterThan(essenceBefore);
        break;
      }
    }
    expect(sawCursedElite).toBe(true);
  });

  it("supports shatter-armor passive blank, homing/pierce/bounce bullet mods, and dodge i-frame mods", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 6303,
      characterId: "char_metal_sword",
    });

    // 1. Dodge mod: real item_phantom_step_boots extends dodge roll invulnerableMs by +50ms
    const baseInvuln = sim.dodgeRoll.effectiveInvulnerableMs;
    sim.grantItemById("item_phantom_step_boots");
    expect(sim.dodgeRoll.effectiveInvulnerableMs).toBe(baseInvuln + 50);

    // 2. Bullet mods: real item_abyss_soul_lantern (+1 pierce), item_ricochet_jade_ring (+1 bounce),
    //    and real homing weapon wpn_taiji_disc (proj_player_taiji homingStrengthDegPerSec: 85)
    sim.grantItemById("item_abyss_soul_lantern");
    sim.grantItemById("item_ricochet_jade_ring");
    sim.grantWeaponById("wpn_taiji_disc");
    const combatRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "combat")!;
    sim.enterRoom(combatRoom.node.id);
    sim.enemySystem.clear();
    const offAxisEnemy = sim.enemySystem.spawn(
      "homing_target",
      REAL_BUNDLE.enemies.get("enemy_wood_puppet")!,
      sim.player.x + 80,
      sim.player.y + 50,
    );
    // Fire straight east (aim y === player y) while enemy is southeast -> homing curves vy downward (> 0)!
    sim.step(
      FIXED_DT,
      createEmptyInput({
        aimWorldX: sim.player.x + 120,
        aimWorldY: sim.player.y,
        fireHeld: true,
        firePressed: true,
      }),
    );
    const bullets = sim.projectilePool.getActiveList().filter((p) => p.faction === "player");
    expect(bullets.length).toBeGreaterThanOrEqual(1);
    const bullet = bullets[0]!;
    expect(bullet.remainingPierce).toBeGreaterThanOrEqual(1);
    expect(bullet.remainingBounces).toBeGreaterThanOrEqual(3);
    expect(bullet.homingStrengthDegPerSec).toBeGreaterThan(0);

    const startVy = bullet.vy;
    for (let i = 0; i < 6; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(bullet.vy).toBeGreaterThan(startVy + 2);
    expect(offAxisEnemy.alive).toBe(true);

    // 3. Shatter-armor clears all enemy bullets on screen without consuming blanks
    const blanksBefore = sim.blankSystem.blanks;
    const enemyOrb = REAL_BUNDLE.projectiles.get("proj_enemy_wood_orb")!;
    for (let i = 0; i < 6; i++) {
      sim.projectilePool.acquire({
        config: enemyOrb,
        ownerId: "e",
        x: sim.player.x + 60 + i * 10,
        y: sim.player.y,
        angleRad: Math.PI,
      });
    }
    expect(sim.player.armor).toBeGreaterThanOrEqual(1);
    sim.applyPlayerDamage(1);
    expect(sim.blankSystem.blanks).toBe(blanksBefore);
    expect(sim.projectilePool.getActiveList().filter((p) => p.faction === "enemy")).toHaveLength(0);
  });
});

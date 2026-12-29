import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { createSeededRng } from "../src/engine/rng.js";
import type { CultivationArtConfig } from "../src/engine/types/schemas.js";
import { CultivationSystem } from "../src/systems/cultivationSystem.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

function enterEmptyCombatRoom(sim: FloorRunSimulation) {
  const combatRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "combat")!;
  sim.enterRoom(combatRoom.node.id);
  sim.enemySystem.clear();
  sim.currentRoom.pendingSpawns.length = 0;
  sim.currentRoom.nextWaveCursor = sim.currentRoom.node.template.waves.length;
  sim.currentRoom.cleared = true;
  sim.currentRoom.world.setCombatLocked(false);
  return combatRoom;
}

describe("V11-ENG-02: Cultivation Breakthrough State Machine & All 15 Art Effects", () => {
  it("progresses across all 5 frozen realms with deterministic unique 3-card draw, maxStacks filtering, queued overflow breakthroughs, and 1/2/3 key interception", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 4201,
      startingWeaponIds: ["wpn_qingfeng_sword", "wpn_lihuo_fan", "wpn_guishui_staff"],
    });

    // Starts at Level 1 (qi_refining 炼气)
    const initSnap = sim.buildHudSnapshot();
    expect(initSnap.cultivation?.realmId).toBe("qi_refining");
    expect(initSnap.cultivation?.level).toBe(1);
    expect(initSnap.cultivation?.isMaxRealm).toBe(false);
    expect(initSnap.breakthrough).toBeNull();

    // Grant EXP past Level 2 (100) AND Level 3 (260) simultaneously -> triggers queued chained breakthroughs!
    sim.grantCultivationExp(300);
    expect(sim.gamePhase).toBe("breakthrough");

    const bt1 = sim.buildHudSnapshot().breakthrough!;
    expect(bt1).not.toBeNull();
    expect(bt1.targetRealmId).toBe("foundation");
    expect(bt1.level).toBe(2);
    expect(bt1.choices).toHaveLength(3);
    // All 3 choices must be unique
    expect(new Set(bt1.choices.map((c) => c.id)).size).toBe(3);

    // Simulation time MUST stay frozen while in breakthrough phase
    const elapsedPaused = sim.elapsedSec;
    sim.step(FIXED_DT, createEmptyInput({ moveX: 1, fireHeld: true, firePressed: true }));
    expect(sim.elapsedSec).toBe(elapsedPaused);

    // Press key '2' (weaponSlotPressed = 1) -> selects choice[1] WITHOUT switching active weapon slot!
    expect(sim.weaponSystem.activeSlotIndex).toBe(0);
    sim.drainAudioEvents();
    sim.step(FIXED_DT, createEmptyInput({ weaponSlotPressed: 1 }));
    expect(sim.weaponSystem.activeSlotIndex).toBe(0); // weapon slot NOT switched!
    expect(sim.drainAudioEvents().some((e) => e.type === "breakthrough")).toBe(true);
    expect(sim.cultivationSystem.getArtStacks(bt1.choices[1]!.id)).toBe(1);

    // Because EXP (300) >= Level 3 (260), chained breakthrough for golden_core immediately queues!
    expect(sim.gamePhase).toBe("breakthrough");
    const bt2 = sim.buildHudSnapshot().breakthrough!;
    expect(bt2.targetRealmId).toBe("golden_core");
    expect(bt2.level).toBe(3);

    // Select via UiCallbacks equivalent (`selectBreakthroughArt`) -> resumes 'playing'!
    expect(sim.selectBreakthroughArt("art_nonexistent")).toBe(false);
    expect(sim.selectBreakthroughArt(bt2.choices[0]!.id)).toBe(true);
    expect(sim.gamePhase).toBe("playing");
    expect(sim.buildHudSnapshot().breakthrough).toBeNull();
    expect(sim.buildHudSnapshot().cultivation?.realmId).toBe("golden_core");

    // Advance to nascent_soul (480) and deity_transformation (760)
    sim.grantCultivationExp(200); // 500 >= 480
    expect(sim.gamePhase).toBe("breakthrough");
    expect(sim.buildHudSnapshot().breakthrough?.targetRealmId).toBe("nascent_soul");
    sim.step(FIXED_DT, createEmptyInput({ weaponSlotPressed: 0 }));
    expect(sim.gamePhase).toBe("playing");

    sim.grantCultivationExp(300); // 800 >= 760
    expect(sim.gamePhase).toBe("breakthrough");
    expect(sim.buildHudSnapshot().breakthrough?.targetRealmId).toBe("deity_transformation");
    sim.step(FIXED_DT, createEmptyInput({ weaponSlotPressed: 2 }));
    expect(sim.gamePhase).toBe("playing");

    const maxSnap = sim.buildHudSnapshot().cultivation!;
    expect(maxSnap.realmId).toBe("deity_transformation");
    expect(maxSnap.level).toBe(5);
    expect(maxSnap.isMaxRealm).toBe(true);
    expect(maxSnap.acquiredArts.length).toBeGreaterThanOrEqual(1);
    // Further EXP at max realm does not re-enter breakthrough
    sim.grantCultivationExp(500);
    expect(sim.gamePhase).toBe("playing");
  });

  it("filters out arts at maxStacks and gracefully handles pools smaller than 3", () => {
    const tinyConfig: CultivationArtConfig = {
      schemaVersion: "1.3.0",
      id: "cultivation-arts",
      choicesPerBreakthrough: 3,
      realms: [
        { id: "qi_refining", name: "炼气", level: 1, expRequired: 0 },
        { id: "foundation", name: "筑基", level: 2, expRequired: 50 },
        { id: "golden_core", name: "金丹", level: 3, expRequired: 100 },
        { id: "nascent_soul", name: "元婴", level: 4, expRequired: 150 },
        { id: "deity_transformation", name: "化神", level: 5, expRequired: 200 },
      ],
      arts: [
        {
          id: "art_only_one",
          name: "独一诀",
          description: "仅一层上限。",
          rarity: "white",
          element: "none",
          minRealmLevel: 2,
          maxStacks: 1,
          tagLabel: "测试",
          spriteId: "spr_item_sword_ward",
          effects: [{ type: "move_speed_bonus", value: 0.1 }],
        },
        {
          id: "art_only_two",
          name: "双绝诀",
          description: "仅一层上限。",
          rarity: "green",
          element: "metal",
          minRealmLevel: 2,
          maxStacks: 1,
          tagLabel: "测试",
          spriteId: "spr_item_sword_ward",
          effects: [{ type: "fire_rate_bonus", value: 0.1 }],
        },
        {
          id: "art_late_realm",
          name: "元婴秘术",
          description: "需元婴期才可抽取。",
          rarity: "gold",
          element: "fire",
          minRealmLevel: 4,
          maxStacks: 1,
          tagLabel: "高阶",
          spriteId: "spr_item_sword_ward",
          effects: [{ type: "damage_multiplier_bonus", value: 0.2 }],
        },
      ],
    };

    const rng = createSeededRng(77);
    const sys = new CultivationSystem(tinyConfig, () => rng.next());

    // At level 2 (foundation), only 2 arts meet minRealmLevel <= 2
    const r1 = sys.addExp(50);
    expect(r1.enteredBreakthrough).toBe(true);
    expect(r1.breakthrough?.choices).toHaveLength(2);
    expect(r1.breakthrough?.choices.some((c) => c.id === "art_late_realm")).toBe(false);

    // Pick art_only_one (now at maxStacks=1) -> at level 3 only art_only_two remains!
    sys.selectArt("art_only_one");
    const r2 = sys.addExp(50);
    expect(r2.breakthrough?.choices).toHaveLength(1);
    expect(r2.breakthrough?.choices[0]!.id).toBe("art_only_two");
    sys.selectArt("art_only_two");

    // At level 4 (nascent_soul), art_late_realm unlocks!
    const r3 = sys.addExp(50);
    expect(r3.breakthrough?.choices).toHaveLength(1);
    expect(r3.breakthrough?.choices[0]!.id).toBe("art_late_realm");
    sys.selectArt("art_late_realm");

    // At level 5, ALL arts are at maxStacks -> auto-promotes cleanly without hanging!
    const r4 = sys.addExp(50);
    expect(r4.enteredBreakthrough).toBe(false);
    expect(r4.autoPromotedRealms).toHaveLength(1);
    expect(sys.currentRealm.id).toBe("deity_transformation");
  });

  it("verifies all 15 CultivationArtEffectType mechanics in real FloorRunSimulation combat", () => {
    const customArtsConfig: CultivationArtConfig = {
      schemaVersion: "1.3.0",
      id: "cultivation-arts",
      realms: REAL_BUNDLE.cultivationArts.realms,
      arts: [
        { id: "art_t_extra", name: "extra", description: "d", rarity: "blue", element: "none", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "extra_projectiles", value: 2 }] },
        { id: "art_t_frost", name: "frost", description: "d", rarity: "blue", element: "water", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "roll_frost_clone", value: 20, radiusPx: 70, durationMs: 250 }] },
        { id: "art_t_thunder", name: "thunder", description: "d", rarity: "blue", element: "metal", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "blank_thunder_strike", value: 35, radiusPx: 400 }] },
        { id: "art_t_counter", name: "counter", description: "d", rarity: "blue", element: "none", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "counter_multiplier_bonus", value: 0.5 }] },
        { id: "art_t_refund", name: "refund", description: "d", rarity: "blue", element: "none", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "crit_ammo_refund", value: 1.0 }] },
        { id: "art_t_bounce", name: "bounce", description: "d", rarity: "blue", element: "none", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "projectile_bounce_bonus", value: 2 }] },
        { id: "art_t_pierce", name: "pierce", description: "d", rarity: "blue", element: "none", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "projectile_pierce_bonus", value: 2 }] },
        { id: "art_t_furnace", name: "furnace", description: "d", rarity: "blue", element: "fire", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "furnace_chain_radius", value: 0.6, radiusPx: 20 }] },
        { id: "art_t_killarmor", name: "killarmor", description: "d", rarity: "blue", element: "earth", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "kill_armor_chance", value: 1.0 }] },
        { id: "art_t_firerate", name: "firerate", description: "d", rarity: "blue", element: "none", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "fire_rate_bonus", value: 0.5 }] },
        { id: "art_t_speed", name: "speed", description: "d", rarity: "blue", element: "none", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "move_speed_bonus", value: 0.4 }] },
        { id: "art_t_maxhp", name: "maxhp", description: "d", rarity: "blue", element: "wood", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "max_hp_bonus", value: 2 }] },
        { id: "art_t_react", name: "react", description: "d", rarity: "blue", element: "none", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "reaction_damage_bonus", value: 0.6 }] },
        { id: "art_t_dmg", name: "dmg", description: "d", rarity: "blue", element: "metal", minRealmLevel: 1, maxStacks: 3, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "damage_multiplier_bonus", value: 0.5, elementFilter: "metal" }] },
        { id: "art_t_dodge", name: "dodge", description: "d", rarity: "blue", element: "none", minRealmLevel: 1, maxStacks: 4, tagLabel: "t", spriteId: "spr_item_sword_ward", effects: [{ type: "dodge_cooldown_reduction", value: 0.25 }] },
      ],
    };

    const customBundle = {
      ...REAL_BUNDLE,
      cultivationArts: customArtsConfig,
    };

    const woodCfg = REAL_BUNDLE.enemies.get("enemy_wood_puppet")!;
    const metalProj = REAL_BUNDLE.projectiles.get("proj_player_qingfeng")!;

    // 1 + 6 + 7 + 10: extra_projectiles, projectile_bounce_bonus, projectile_pierce_bonus, fire_rate_bonus
    const simProj = new FloorRunSimulation(customBundle, { seed: 5001 });
    enterEmptyCombatRoom(simProj);
    simProj.step(FIXED_DT, createEmptyInput({ aimWorldX: simProj.player.x + 100, aimWorldY: simProj.player.y, fireHeld: true, firePressed: true }));
    const baseCd = simProj.weaponSystem.activeSlot.fireCooldownMs;
    const baseCount = simProj.projectilePool.getActiveList().filter((p) => p.faction === "player").length;
    const basePierce = simProj.projectilePool.getActiveList()[0]!.remainingPierce;
    const baseBounce = simProj.projectilePool.getActiveList()[0]!.remainingBounces;

    simProj.projectilePool.clearAll();
    simProj.weaponSystem.activeSlot.fireCooldownMs = 0;
    simProj.grantCultivationArtDirectly("art_t_extra");
    simProj.grantCultivationArtDirectly("art_t_bounce");
    simProj.grantCultivationArtDirectly("art_t_pierce");
    simProj.grantCultivationArtDirectly("art_t_firerate");

    simProj.step(FIXED_DT, createEmptyInput({ aimWorldX: simProj.player.x + 100, aimWorldY: simProj.player.y, fireHeld: true, firePressed: true }));
    const boostedBullets = simProj.projectilePool.getActiveList().filter((p) => p.faction === "player");
    expect(boostedBullets.length).toBe(baseCount + 2);
    expect(boostedBullets[0]!.remainingPierce).toBe(basePierce + 2);
    expect(boostedBullets[0]!.remainingBounces).toBe(baseBounce + 2);
    expect(simProj.weaponSystem.activeSlot.fireCooldownMs).toBeLessThan(baseCd * 0.75);

    // 2: roll_frost_clone (leaves mirage at origin -> explodes after 250ms -> damages, slows, and attaches water mark!)
    const simFrost = new FloorRunSimulation(customBundle, { seed: 5002 });
    enterEmptyCombatRoom(simFrost);
    simFrost.grantCultivationArtDirectly("art_t_frost");
    const frostTarget = simFrost.enemySystem.spawn("frost_e", woodCfg, simFrost.player.x + 28, simFrost.player.y);
    frostTarget.maxHp = 200;
    frostTarget.hp = 200;
    simFrost.step(FIXED_DT, createEmptyInput({ moveX: -1, rollPressed: true }));
    expect(simFrost.frostClones).toHaveLength(1);
    for (let i = 0; i < 20; i++) {
      simFrost.step(FIXED_DT, createEmptyInput());
    }
    expect(simFrost.frostClones).toHaveLength(0);
    expect(frostTarget.hp).toBeLessThan(200);
    expect(frostTarget.elementState.activeMark?.element).toBe("water");
    expect(frostTarget.elementState.slowMultiplier).toBeLessThan(1);

    // 3: blank_thunder_strike (Blank Q strikes enemies in room with lightning damage)
    const simThunder = new FloorRunSimulation(customBundle, { seed: 5003 });
    enterEmptyCombatRoom(simThunder);
    simThunder.grantCultivationArtDirectly("art_t_thunder");
    const thunderTarget = simThunder.enemySystem.spawn("th_e", woodCfg, simThunder.player.x + 90, simThunder.player.y);
    thunderTarget.maxHp = 200;
    thunderTarget.hp = 200;
    simThunder.step(FIXED_DT, createEmptyInput({ blankPressed: true }));
    expect(thunderTarget.hp).toBe(165);
    expect(simThunder.activeLightningVfx.length).toBeGreaterThanOrEqual(1);

    // 4 + 5 + 14: counter_multiplier_bonus, crit_ammo_refund, damage_multiplier_bonus (metal vs wood is counter!)
    const simBaseDmg = new FloorRunSimulation(customBundle, { seed: 5004 });
    enterEmptyCombatRoom(simBaseDmg);
    const eBase = simBaseDmg.enemySystem.spawn("eb", woodCfg, simBaseDmg.player.x + 12, simBaseDmg.player.y);
    eBase.maxHp = 300;
    eBase.hp = 300;
    simBaseDmg.projectilePool.acquire({ config: metalProj, ownerId: "player", x: eBase.x - 4, y: eBase.y, angleRad: 0 });
    simBaseDmg.step(FIXED_DT, createEmptyInput());
    const baseDealt = 300 - eBase.hp;

    const simBoostDmg = new FloorRunSimulation(customBundle, { seed: 5004 });
    enterEmptyCombatRoom(simBoostDmg);
    simBoostDmg.grantCultivationArtDirectly("art_t_counter");
    simBoostDmg.grantCultivationArtDirectly("art_t_dmg");
    simBoostDmg.grantCultivationArtDirectly("art_t_refund");
    simBoostDmg.weaponSystem.activeSlot.magazineAmmo = 3;
    const eBoost = simBoostDmg.enemySystem.spawn("ebo", woodCfg, simBoostDmg.player.x + 12, simBoostDmg.player.y);
    eBoost.maxHp = 300;
    eBoost.hp = 300;
    simBoostDmg.projectilePool.acquire({ config: metalProj, ownerId: "player", x: eBoost.x - 4, y: eBoost.y, angleRad: 0 });
    simBoostDmg.step(FIXED_DT, createEmptyInput());
    const boostedDealt = 300 - eBoost.hp;
    expect(boostedDealt).toBeGreaterThan(baseDealt * 1.5);
    // crit_ammo_refund (100% chance) refunded +1 ammo on counter hit!
    expect(simBoostDmg.weaponSystem.activeSlot.magazineAmmo).toBe(4);

    // 8: furnace_chain_radius (blast reaches enemy at 105px, beyond default 72px radius)
    const simFurnace = new FloorRunSimulation(customBundle, { seed: 5005 });
    enterEmptyCombatRoom(simFurnace);
    simFurnace.grantCultivationArtDirectly("art_t_furnace");
    simFurnace.currentRoom.furnaces.push({
      id: "f_test",
      x: 140,
      y: 140,
      radiusPx: 10,
      durability: 1,
      maxDurability: 4,
      destroyed: false,
      hitFlashMs: 0,
    });
    const farEnemy = simFurnace.enemySystem.spawn("far_e", woodCfg, 245, 140); // 105px away!
    farEnemy.maxHp = 200;
    farEnemy.hp = 200;
    simFurnace.projectilePool.acquire({ config: metalProj, ownerId: "player", x: 136, y: 140, angleRad: 0 });
    simFurnace.step(FIXED_DT, createEmptyInput());
    expect(farEnemy.hp).toBeLessThan(200);

    // 9: kill_armor_chance (100% chance grants +1 armor on kill)
    const simKillArmor = new FloorRunSimulation(customBundle, { seed: 5006 });
    enterEmptyCombatRoom(simKillArmor);
    simKillArmor.grantCultivationArtDirectly("art_t_killarmor");
    const armorBefore = simKillArmor.player.armor;
    const doomed = simKillArmor.enemySystem.spawn("doomed_e", woodCfg, simKillArmor.player.x + 12, simKillArmor.player.y);
    doomed.hp = 1;
    simKillArmor.projectilePool.acquire({ config: metalProj, ownerId: "player", x: doomed.x - 4, y: doomed.y, angleRad: 0 });
    simKillArmor.step(FIXED_DT, createEmptyInput());
    expect(doomed.alive).toBe(false);
    expect(simKillArmor.player.armor).toBe(armorBefore + 1);

    // 11: move_speed_bonus (greater displacement over 10 ticks)
    const simSlow = new FloorRunSimulation(customBundle, { seed: 5007 });
    const simFast = new FloorRunSimulation(customBundle, { seed: 5007 });
    simFast.grantCultivationArtDirectly("art_t_speed");
    const x0 = simSlow.player.x;
    for (let i = 0; i < 10; i++) {
      simSlow.step(FIXED_DT, createEmptyInput({ moveX: 1 }));
      simFast.step(FIXED_DT, createEmptyInput({ moveX: 1 }));
    }
    expect(simFast.player.x - x0).toBeGreaterThan((simSlow.player.x - x0) * 1.3);

    // 12: max_hp_bonus (normal character +2 halfHearts; armorOnly character +1 armor!)
    const simNormalHp = new FloorRunSimulation(customBundle, { seed: 5008, characterId: "char_metal_sword" });
    const maxHp0 = simNormalHp.player.maxHalfHearts;
    simNormalHp.player.halfHearts = maxHp0 - 2;
    simNormalHp.grantCultivationArtDirectly("art_t_maxhp");
    expect(simNormalHp.player.maxHalfHearts).toBe(maxHp0 + 2);
    expect(simNormalHp.player.halfHearts).toBe(maxHp0);

    const simArmorOnly = new FloorRunSimulation(customBundle, { seed: 5008, characterId: "char_earth_golemancer" });
    expect(simArmorOnly.characterConfig.stats.armorOnly).toBe(true);
    const arm0 = simArmorOnly.player.armor;
    simArmorOnly.grantCultivationArtDirectly("art_t_maxhp");
    expect(simArmorOnly.player.maxHalfHearts).toBe(0);
    expect(simArmorOnly.player.armor).toBe(arm0 + 1);

    // 13: reaction_damage_bonus (boosts dual-element reaction react_hanfeng damage)
    const simReactBase = new FloorRunSimulation(customBundle, { seed: 5009 });
    enterEmptyCombatRoom(simReactBase);
    const rbEnemy = simReactBase.enemySystem.spawn("rb", woodCfg, simReactBase.player.x + 12, simReactBase.player.y);
    rbEnemy.maxHp = 500;
    rbEnemy.hp = 500;
    rbEnemy.elementState.activeMark = { element: "water", stacks: 1, remainingMs: 4000 };
    simReactBase.projectilePool.acquire({ config: metalProj, ownerId: "player", x: rbEnemy.x - 4, y: rbEnemy.y, angleRad: 0 });
    simReactBase.step(FIXED_DT, createEmptyInput());
    const baseReactDmg = simReactBase.reactionEvents[0]!.damage;

    const simReactBoost = new FloorRunSimulation(customBundle, { seed: 5009 });
    enterEmptyCombatRoom(simReactBoost);
    simReactBoost.grantCultivationArtDirectly("art_t_react");
    const rboEnemy = simReactBoost.enemySystem.spawn("rbo", woodCfg, simReactBoost.player.x + 12, simReactBoost.player.y);
    rboEnemy.maxHp = 500;
    rboEnemy.hp = 500;
    rboEnemy.elementState.activeMark = { element: "water", stacks: 1, remainingMs: 4000 };
    simReactBoost.projectilePool.acquire({ config: metalProj, ownerId: "player", x: rboEnemy.x - 4, y: rboEnemy.y, angleRad: 0 });
    simReactBoost.step(FIXED_DT, createEmptyInput());
    const boostedReactDmg = simReactBoost.reactionEvents[0]!.damage;
    expect(boostedReactDmg).toBeGreaterThan(baseReactDmg * 1.45);

    // 15: dodge_cooldown_reduction (reduces BOTH cooldown & recovery, clamped at 0.6 max!)
    const simDodge = new FloorRunSimulation(customBundle, { seed: 5010 });
    const baseRollCd = simDodge.dodgeRoll.effectiveCooldownMs;
    const baseRollRec = simDodge.dodgeRoll.effectiveRecoveryMs;
    simDodge.grantCultivationArtDirectly("art_t_dodge"); // 0.25
    expect(simDodge.dodgeRoll.effectiveCooldownMs).toBeLessThan(baseRollCd);
    expect(simDodge.dodgeRoll.effectiveRecoveryMs).toBeLessThan(baseRollRec);
    // Stack 3 more times (0.25 * 4 = 1.0 -> MUST clamp at 0.6!)
    simDodge.grantCultivationArtDirectly("art_t_dodge");
    simDodge.grantCultivationArtDirectly("art_t_dodge");
    simDodge.grantCultivationArtDirectly("art_t_dodge");
    expect(simDodge.cultivationSystem.effects.dodgeCooldownReduction).toBeCloseTo(0.6, 5);
    expect(simDodge.dodgeRoll.effectiveCooldownMs).toBe(Math.round(baseRollCd * 0.4));
    expect(simDodge.dodgeRoll.effectiveRecoveryMs).toBe(Math.round(baseRollRec * 0.4));
  });
});

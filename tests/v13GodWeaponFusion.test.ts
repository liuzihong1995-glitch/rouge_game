import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { MetaProgressionManager } from "../src/engine/metaProgression.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { NullRenderer } from "../src/engine/renderer/NullRenderer.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

const ALL_FUSION_INGREDIENTS = [
  "wpn_qingfeng_sword",
  "wpn_guishui_staff",
  "wpn_lihuo_fan",
  "wpn_qingmu_vine_staff",
  "wpn_houtu_bell",
  "wpn_yanlong_spear",
  "wpn_cuishui_needle",
  "wpn_taiji_disc",
] as const;

const FROZEN_FUSION_RECIPES = [
  {
    recipeId: "fusion_taiyi_frost_sword",
    resultWeaponId: "wpn_god_taiyi_frost_sword",
    reactionId: "react_hanfeng",
    primary: "metal",
    secondary: "water",
  },
  {
    recipeId: "fusion_fenlin_flame_fan",
    resultWeaponId: "wpn_god_fenlin_flame_fan",
    reactionId: "react_fenlin",
    primary: "fire",
    secondary: "wood",
  },
  {
    recipeId: "fusion_molten_dragon_cannon",
    resultWeaponId: "wpn_god_molten_dragon_cannon",
    reactionId: "react_rongyan",
    primary: "earth",
    secondary: "fire",
  },
  {
    recipeId: "fusion_lingze_jade_needle",
    resultWeaponId: "wpn_god_lingze_jade_needle",
    reactionId: "react_lingze",
    primary: "water",
    secondary: "wood",
  },
  {
    recipeId: "fusion_wuxing_taiji_blade",
    resultWeaponId: "wpn_god_wuxing_taiji_blade",
    reactionId: "react_zhenyue",
    primary: "metal",
    secondary: "earth",
  },
] as const;

function enterFirstCombatRoom(sim: FloorRunSimulation) {
  const combatRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "combat")!;
  sim.enterRoom(combatRoom.node.id);
  for (let i = 0; i < 8; i++) {
    sim.player.hurtInvulnMs = 9999;
    sim.step(FIXED_DT, createEmptyInput());
  }
  return combatRoom;
}

describe("V13-ENG-02: Nine-Heavens Spirit Forge Dual-Weapon Fusion -> Gold Dual-Element God Weapons", () => {
  it("exposes all 5 frozen fusionOptions in ForgeStateSnapshot, rejects missing ingredients or insufficient coins, inherits tempering affixes, equips Gold God Weapon, updates Codex & god_weapons_fused achievement", () => {
    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      petsConfig: REAL_BUNDLE.pets,
      storage: null,
    });

    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1350,
      debugForgeInStartRoom: true,
      startingWeaponIds: ["wpn_qingfeng_sword", "wpn_lihuo_fan"],
      metaManager: meta,
    });

    const forge = sim.currentRoom.forges[0]!;
    sim.coins = 500;
    expect(sim.openForgeWorkshop(forge)).toBe(true);

    // 1. All 5 frozen recipes exposed, none have both ingredients yet
    const snap1 = sim.buildHudSnapshot().forge!;
    expect(snap1.fusionOptions).toBeDefined();
    expect(snap1.fusionOptions!.length).toBe(5);
    for (const r of FROZEN_FUSION_RECIPES) {
      expect(snap1.fusionOptions!.some((opt) => opt.recipeId === r.recipeId)).toBe(true);
    }
    const taiyiOpt1 = snap1.fusionOptions!.find(
      (opt) => opt.recipeId === "fusion_taiyi_frost_sword",
    )!;
    expect(taiyiOpt1.hasIngredients).toBe(false);
    expect(sim.fuseWeaponAtForge("fusion_taiyi_frost_sword")).toBe(false);

    // 2. Apply a tempering affix on wpn_qingfeng_sword so we can verify affix inheritance!
    const affixOpt = snap1.options.find((o) => o.kind === "reforge_affix" && !o.applied)!;
    expect(sim.selectForgeOption(affixOpt.id)).toBe(true);
    expect(sim.spiritForgeSystem.getWeaponAffixCount("wpn_qingfeng_sword")).toBe(1);
    const inheritedAffixName = sim.spiritForgeSystem.getWeaponAppliedAffixNames(
      "wpn_qingfeng_sword",
    )[0]!;

    // 3. Grant the second ingredient (wpn_guishui_staff), but set coins too low -> rejected!
    expect(sim.closeForgeWorkshop()).toBe(true);
    expect(sim.grantWeaponById("wpn_guishui_staff")).toBe(true);
    expect(sim.openForgeWorkshop(forge)).toBe(true);

    const taiyiCost = sim
      .buildHudSnapshot()
      .forge!.fusionOptions!.find((opt) => opt.recipeId === "fusion_taiyi_frost_sword")!
      .costCoins;
    sim.coins = Math.max(0, taiyiCost - 1);
    expect(sim.buildHudSnapshot().forge!.fusionOptions!.find((o) => o.recipeId === "fusion_taiyi_frost_sword")!.hasIngredients).toBe(true);
    expect(sim.buildHudSnapshot().forge!.fusionOptions!.find((o) => o.recipeId === "fusion_taiyi_frost_sword")!.canAfford).toBe(false);
    expect(sim.fuseWeaponAtForge("fusion_taiyi_frost_sword")).toBe(false);
    expect(sim.weaponSystem.hasWeapon("wpn_qingfeng_sword")).toBe(true);
    expect(sim.weaponSystem.hasWeapon("wpn_guishui_staff")).toBe(true);

    // 4. Grant enough coins -> fusion succeeds!
    sim.coins = taiyiCost + 50;
    sim.drainAudioEvents();
    expect(sim.fuseWeaponAtForge("fusion_taiyi_frost_sword")).toBe(true);

    // Coins deducted, both ingredients consumed, Gold God Weapon inserted & auto-equipped!
    expect(sim.coins).toBe(50);
    expect(sim.weaponSystem.hasWeapon("wpn_qingfeng_sword")).toBe(false);
    expect(sim.weaponSystem.hasWeapon("wpn_guishui_staff")).toBe(false);
    expect(sim.weaponSystem.activeSlot.config.id).toBe("wpn_god_taiyi_frost_sword");
    expect(sim.weaponSystem.activeSlot.config.rarity).toBe("gold");

    // Inherited tempering affix + innate secondaryElement ('water') preserved!
    const hudAfter = sim.buildHudSnapshot();
    const activeSlotSnap = hudAfter.weapons.find((w) => w.isActive)!;
    expect(activeSlotSnap.id).toBe("wpn_god_taiyi_frost_sword");
    expect(activeSlotSnap.infusedElement).toBe("water");
    expect(activeSlotSnap.affixCount).toBe(1);
    expect(hudAfter.forge!.appliedAffixNames).toContain(inheritedAffixName);

    // Audio event, banner, Codex 'weapon' discovery & god_weapons_fused achievement updated!
    expect(
      sim
        .drainAudioEvents()
        .some(
          (ev) =>
            ev.type === "god_weapon_fused" &&
            ev.weaponId === "wpn_god_taiyi_frost_sword" &&
            ev.recipeId === "fusion_taiyi_frost_sword",
        ),
    ).toBe(true);
    expect(sim.currentBannerText).toContain("神兵飞升");
    expect(meta.codex.weapon?.["wpn_god_taiyi_frost_sword"]).toBeGreaterThanOrEqual(1);
    expect(meta.achievementProgress["god_weapons_fused"]).toBe(1);

    const claim = meta.claimAchievement("ach_god_weapon_fused", REAL_BUNDLE.achievements);
    expect(claim.ok).toBe(true);
    expect(claim.rewardDaoEssence).toBeGreaterThan(0);

    // Close forge and render cleanly
    expect(sim.closeForgeWorkshop()).toBe(true);
    const renderer = new NullRenderer(576, 384);
    expect(() => sim.render(renderer)).not.toThrow();
  });

  it("all 5 fused Gold God Weapons self-trigger their dual-element WuXing reactions on a single weapon attack", () => {
    for (const spec of FROZEN_FUSION_RECIPES) {
      const sim = new FloorRunSimulation(REAL_BUNDLE, {
        seed: 1360,
        debugForgeInStartRoom: true,
        startingWeaponIds: [...ALL_FUSION_INGREDIENTS],
        petId: null, // isolate pure single-weapon self-reaction
      });
      sim.coins = 500;
      expect(sim.openForgeWorkshop(sim.currentRoom.forges[0]!)).toBe(true);
      expect(sim.fuseWeaponAtForge(spec.recipeId)).toBe(true);
      expect(sim.weaponSystem.activeSlot.config.id).toBe(spec.resultWeaponId);
      expect(sim.closeForgeWorkshop()).toBe(true);

      enterFirstCombatRoom(sim);
      const target = sim.enemySystem.allEnemies.find((e) => e.alive)!;
      target.elementState.activeMark = null;
      target.hp = 600;
      target.maxHp = 600;
      target.x = sim.player.x + 48;
      target.y = sim.player.y;
      sim.reactionEvents.length = 0;

      // Fire ONE attack with the fused God Weapon -> must self-trigger its signature dual-element reaction!
      sim.step(
        FIXED_DT,
        createEmptyInput({
          aimWorldX: target.x,
          aimWorldY: target.y,
          firePressed: true,
          fireHeld: true,
        }),
      );
      for (let i = 0; i < 24; i++) {
        sim.player.hurtInvulnMs = 9999;
        sim.step(FIXED_DT, createEmptyInput());
        if (sim.reactionEvents.length > 0) break;
      }

      expect(
        sim.reactionEvents.some((ev) => ev.reactionId === spec.reactionId),
        `Expected ${spec.resultWeaponId} (${spec.primary}+${spec.secondary}) to self-trigger ${spec.reactionId}`,
      ).toBe(true);
    }
  });
});

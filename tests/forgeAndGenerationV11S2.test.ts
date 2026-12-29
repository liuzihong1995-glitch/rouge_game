import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import type { GameDataBundle } from "../src/engine/dataLoader.js";
import { createEmptyInput } from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { NullRenderer } from "../src/engine/renderer/NullRenderer.js";
import type { WeaponConfig, WuXingElement } from "../src/engine/types/schemas.js";
import { FORGE_EXPAND_AMMO_OPTION_ID } from "../src/systems/forgeAndGenerationSystem.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

function makeElementalTestBundle(): {
  bundle: GameDataBundle;
  weaponIdsByElement: Record<WuXingElement, string>;
} {
  const baseWeapon = REAL_BUNDLE.weapons.get("wpn_qingfeng_sword")!;
  const baseProj = REAL_BUNDLE.projectiles.get(baseWeapon.projectileId)!;
  const weapons = new Map(REAL_BUNDLE.weapons);
  const projectiles = new Map(REAL_BUNDLE.projectiles);

  const elements: WuXingElement[] = ["wood", "fire", "earth", "metal", "water"];
  const weaponIdsByElement = {} as Record<WuXingElement, string>;

  for (const el of elements) {
    const pid = `proj_test_${el}`;
    const wid = `wpn_test_${el}`;
    projectiles.set(pid, {
      ...baseProj,
      id: pid,
      element: el,
      damage: 20,
      pierceCount: 0,
      applyElementStatus: { element: el, durationMs: 4000, stacks: 1 },
    });
    const wCfg: WeaponConfig = {
      ...baseWeapon,
      id: wid,
      name: `试炼${el}法器`,
      element: el,
      projectileId: pid,
      infiniteAmmo: false,
      magazineSize: 10,
      maxReserveAmmo: 40,
      fireIntervalMs: 300,
      spreadDeg: 0,
      projectilesPerShot: 1,
    };
    weapons.set(wid, wCfg);
    weaponIdsByElement[el] = wid;
  }

  return {
    bundle: {
      ...REAL_BUNDLE,
      weapons,
      projectiles,
    },
    weaponIdsByElement,
  };
}

function enterFirstCombatRoom(sim: FloorRunSimulation) {
  const combatRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "combat")!;
  sim.enterRoom(combatRoom.node.id);
  for (let i = 0; i < 10; i++) {
    sim.step(FIXED_DT, createEmptyInput());
  }
  return combatRoom;
}

describe("V11-ENG-03: WuXing Generation Cycle (五行相生连携) & Nine-Heavens Spirit Forge (九霄炼器炉)", () => {
  it("triggers all 5 frozen WuXing generation links (wood->fire->earth->metal->water->wood) only in active combat, applies real combat buffs, and enforces generationCooldownMs", () => {
    const { bundle, weaponIdsByElement } = makeElementalTestBundle();
    const orderedWeapons = [
      weaponIdsByElement.wood,
      weaponIdsByElement.fire,
      weaponIdsByElement.earth,
      weaponIdsByElement.metal,
      weaponIdsByElement.water,
    ];
    const sim = new FloorRunSimulation(bundle, {
      seed: 2201,
      startingWeaponIds: orderedWeapons,
    });

    // Safe start room (cleared, no alive enemies) must NEVER trigger generation cycle or waste cooldown!
    expect(sim.currentRoom.cleared).toBe(true);
    expect(sim.selectWeaponSlot(1)).toBe(true); // wood -> fire in safe room
    expect(sim.buildHudSnapshot().activeGenerationLink).toBeNull();
    expect(sim.generationEngine.generationCooldownRemainingMs).toBe(0);

    // Switch back to slot 0 (wood) and enter an active combat room
    sim.selectWeaponSlot(0);
    enterFirstCombatRoom(sim);
    expect(sim.currentRoom.cleared).toBe(false);
    expect(sim.enemySystem.aliveCount).toBeGreaterThan(0);

    const expectedCycle: Array<{
      slot: number;
      id: string;
      from: WuXingElement;
      to: WuXingElement;
    }> = [
      { slot: 1, id: "gen_wood_to_fire", from: "wood", to: "fire" },
      { slot: 2, id: "gen_fire_to_earth", from: "fire", to: "earth" },
      { slot: 3, id: "gen_earth_to_metal", from: "earth", to: "metal" },
      { slot: 4, id: "gen_metal_to_water", from: "metal", to: "water" },
      { slot: 0, id: "gen_water_to_wood", from: "water", to: "wood" },
    ];

    const cooldownMs = bundle.forgeAffixes.generationCooldownMs;

    for (const stepSpec of expectedCycle) {
      // Keep enemies alive & player healthy while exercising all 5 generation links
      sim.player.hurtInvulnMs = 9999;
      for (const e of sim.enemySystem.allEnemies) {
        if (e.alive) e.hp = Math.max(e.hp, 500);
      }

      if (stepSpec.id === "gen_water_to_wood") {
        sim.player.halfHearts = Math.max(2, sim.player.maxHalfHearts - 2);
        sim.weaponSystem.allSlots[0]!.magazineAmmo = 2;
      }

      const armorBefore = sim.player.armor;
      const hpBefore = sim.player.halfHearts;
      sim.drainAudioEvents();

      expect(sim.selectWeaponSlot(stepSpec.slot)).toBe(true);

      const snap = sim.buildHudSnapshot();
      expect(snap.activeGenerationLink).not.toBeNull();
      expect(snap.activeGenerationLink!.id).toBe(stepSpec.id);
      expect(snap.activeGenerationLink!.fromElement).toBe(stepSpec.from);
      expect(snap.activeGenerationLink!.toElement).toBe(stepSpec.to);
      expect(snap.activeGenerationLink!.remainingMs).toBeGreaterThan(0);
      expect(sim.currentBannerText).toContain(snap.activeGenerationLink!.name);
      expect(
        sim.drainAudioEvents().some((ev) => ev.type === "generation_link" && ev.linkId === stepSpec.id),
      ).toBe(true);

      // Verify concrete gameplay effects per link
      if (stepSpec.id === "gen_wood_to_fire") {
        const eff = sim.generationEngine.getActiveEffects();
        expect(eff.damageMultiplier).toBeGreaterThan(1);
        expect(eff.fireRateMultiplier).toBeGreaterThan(1);
      } else if (stepSpec.id === "gen_fire_to_earth") {
        expect(sim.player.armor).toBe(armorBefore + 1);
      } else if (stepSpec.id === "gen_earth_to_metal") {
        // Shoot once and verify spawned projectile gains +1 pierce bonus from gen_earth_to_metal
        sim.projectilePool.clearAll();
        sim.step(
          FIXED_DT,
          createEmptyInput({
            aimWorldX: sim.player.x + 80,
            aimWorldY: sim.player.y,
            firePressed: true,
            fireHeld: true,
          }),
        );
        const projs = sim.projectilePool.getActiveList().filter((p) => p.faction === "player");
        expect(projs.length).toBeGreaterThanOrEqual(1);
        expect(projs[0]!.remainingPierce).toBeGreaterThanOrEqual(1);
      } else if (stepSpec.id === "gen_metal_to_water") {
        // Verify noAmmoConsume prevents magazine deduction while firing
        const ammoBefore = sim.weaponSystem.activeSlot.magazineAmmo;
        sim.step(
          FIXED_DT,
          createEmptyInput({
            aimWorldX: sim.player.x + 80,
            aimWorldY: sim.player.y,
            firePressed: true,
            fireHeld: true,
          }),
        );
        expect(sim.weaponSystem.activeSlot.magazineAmmo).toBe(ammoBefore);
      } else if (stepSpec.id === "gen_water_to_wood") {
        // Instant heal + magazine refill + move speed buff
        expect(sim.player.halfHearts).toBe(hpBefore + 1);
        expect(sim.weaponSystem.activeSlot.magazineAmmo).toBe(
          sim.weaponSystem.activeSlot.maxMagazineSize,
        );
        expect(sim.generationEngine.getActiveEffects().moveSpeedMultiplier).toBeGreaterThan(1);
      }

      // Cooldown anti-spam: immediate next switch on generation ring must NOT trigger while cooldown > 0
      expect(sim.generationEngine.generationCooldownRemainingMs).toBeGreaterThan(0);
      const nextSlot = (stepSpec.slot + 1) % 5;
      sim.selectWeaponSlot(nextSlot);
      expect(sim.buildHudSnapshot().activeGenerationLink!.id).toBe(stepSpec.id);
      // Restore slot so next iteration switches cleanly from stepSpec.to -> next
      sim.selectWeaponSlot(stepSpec.slot);

      // Advance simulation past cooldown + duration so link expires cleanly and cooldown resets
      const stepsToExpire = Math.ceil((cooldownMs + 500) / (FIXED_DT * 1000));
      for (let i = 0; i < stepsToExpire; i++) {
        sim.player.hurtInvulnMs = 9999;
        sim.step(FIXED_DT, createEmptyInput());
      }
      expect(sim.buildHudSnapshot().activeGenerationLink).toBeNull();
      expect(sim.generationEngine.generationCooldownRemainingMs).toBe(0);
    }

    // Verify rendering with active generation aura never throws
    const renderer = new NullRenderer(576, 384);
    expect(() => sim.render(renderer)).not.toThrow();
  });

  it("spawns Spirit Forge in special room & debug start room, supports E-open/Esc-close pause isolation, orb infusion single-weapon dual reaction, affix reroll, and +35% ammo expansion", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 3301,
      debugForgeInStartRoom: true,
      startingWeaponIds: ["wpn_qingfeng_sword", "wpn_lihuo_fan"],
    });

    // Both special room and ?forge=1 start room contain a Nine-Heavens Spirit Forge
    const specialRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "special")!;
    expect(specialRoom.forges.length).toBeGreaterThanOrEqual(1);
    expect(sim.currentRoom.node.roomType).toBe("start");
    expect(sim.currentRoom.forges.length).toBeGreaterThanOrEqual(1);

    const forge = sim.currentRoom.forges[0]!;
    sim.coins = 500;
    sim.player.x = forge.x;
    sim.player.y = forge.y;

    // Approaching forge pushes nearbyInteractable.kind === 'forge'
    const nearSnap = sim.buildHudSnapshot();
    expect(nearSnap.nearbyInteractable).toEqual({
      kind: "forge",
      label: "九霄炼器炉",
    });

    // Press E -> enters gamePhase = 'forge', pauses elapsedSec & movement, populates HudStateSnapshot.forge
    sim.step(FIXED_DT, createEmptyInput({ interactPressed: true }));
    expect(sim.gamePhase).toBe("forge");
    const elapsedInForge = sim.elapsedSec;
    const pxInForge = sim.player.x;
    sim.step(FIXED_DT, createEmptyInput({ moveX: 1 }));
    expect(sim.elapsedSec).toBe(elapsedInForge); // frozen during forge!
    expect(sim.player.x).toBe(pxInForge); // movement frozen during forge!

    const forgeSnap = sim.buildHudSnapshot();
    expect(forgeSnap.forge).not.toBeNull();
    expect(forgeSnap.forge!.weaponId).toBe("wpn_qingfeng_sword");
    expect(forgeSnap.forge!.options.some((o) => o.kind === "infuse_orb")).toBe(true);
    expect(forgeSnap.forge!.options.some((o) => o.kind === "reforge_affix")).toBe(true);
    expect(forgeSnap.forge!.options.some((o) => o.kind === "expand_ammo")).toBe(true);

    // 1. Test Reroll: deducts rerollCostCoins & increments next reroll cost
    const coinsBeforeReroll = sim.coins;
    const rerollCost1 = forgeSnap.forge!.rerollCostCoins;
    sim.drainAudioEvents();
    expect(sim.rerollForgeOptions()).toBe(true);
    expect(sim.coins).toBe(coinsBeforeReroll - rerollCost1);
    expect(sim.buildHudSnapshot().forge!.rerollCostCoins).toBeGreaterThanOrEqual(rerollCost1);
    expect(
      sim.drainAudioEvents().some((ev) => ev.type === "forge_temper" && ev.kind === "reroll"),
    ).toBe(true);

    // 2. Test Reforge Affix: applies affix, increments WeaponSlotSnapshot.affixCount, marks applied
    const affixOpt = sim
      .buildHudSnapshot()
      .forge!.options.find((o) => o.kind === "reforge_affix" && !o.applied)!;
    const coinsBeforeAffix = sim.coins;
    expect(sim.selectForgeOption(affixOpt.id)).toBe(true);
    expect(sim.coins).toBe(coinsBeforeAffix - affixOpt.costCoins);
    const snapAfterAffix = sim.buildHudSnapshot();
    expect(snapAfterAffix.weapons[0]!.affixCount).toBe(1);
    expect(snapAfterAffix.forge!.appliedAffixNames).toHaveLength(1);
    expect(
      snapAfterAffix.forge!.options.find((o) => o.id === affixOpt.id)!.applied,
    ).toBe(true);

    // 3. Test Expand Ammo (+35% on infinite-ammo weapon expands magSize & refills)
    const swordMagBefore = sim.weaponSystem.activeSlot.maxMagazineSize;
    sim.weaponSystem.activeSlot.magazineAmmo = 2;
    expect(sim.selectForgeOption(FORGE_EXPAND_AMMO_OPTION_ID)).toBe(true);
    expect(sim.weaponSystem.activeSlot.maxMagazineSize).toBeGreaterThanOrEqual(
      Math.ceil(swordMagBefore * 1.35),
    );
    expect(sim.weaponSystem.activeSlot.magazineAmmo).toBe(
      sim.weaponSystem.activeSlot.maxMagazineSize,
    );

    // 4. Test Esc closes forge workshop back to 'playing' with forge === null
    sim.step(FIXED_DT, createEmptyInput({ pausePressed: true }));
    expect(sim.gamePhase).toBe("playing");
    expect(sim.buildHudSnapshot().forge).toBeNull();

    // 5. Switch to finite-ammo weapon (wpn_lihuo_fan), reopen forge, test +35% reserve expansion & refill!
    sim.selectWeaponSlot(1);
    const fanSlot = sim.weaponSystem.activeSlot;
    expect(fanSlot.config.infiniteAmmo).toBe(false);
    const fanBaseReserve = fanSlot.maxReserveAmmo;
    fanSlot.reserveAmmo = 3;
    fanSlot.magazineAmmo = 1;
    expect(sim.openForgeWorkshop(forge)).toBe(true);
    expect(sim.selectForgeOption(FORGE_EXPAND_AMMO_OPTION_ID)).toBe(true);
    expect(fanSlot.maxReserveAmmo).toBe(Math.ceil(fanBaseReserve * 1.35));
    expect(fanSlot.reserveAmmo).toBe(fanSlot.maxReserveAmmo);
    expect(fanSlot.magazineAmmo).toBe(fanSlot.maxMagazineSize);
    expect(sim.closeForgeWorkshop()).toBe(true);

    // 6. Test Spirit Orb Infusion -> Single Weapon Self-Triggers Dual-Element Reaction!
    // Switch back to metal sword (wpn_qingfeng_sword) and infuse orb_water -> triggers react_hanfeng (metal + water) in 1 hit!
    sim.selectWeaponSlot(0);
    expect(sim.openForgeWorkshop(forge)).toBe(true);
    // Reroll until orb_water appears (or directly select orb_water from station offers if present)
    let waterOrbOpt = sim
      .buildHudSnapshot()
      .forge!.options.find((o) => o.kind === "infuse_orb" && o.element === "water");
    let attempts = 0;
    while (!waterOrbOpt && attempts < 20) {
      sim.coins = 500;
      sim.rerollForgeOptions();
      waterOrbOpt = sim
        .buildHudSnapshot()
        .forge!.options.find((o) => o.kind === "infuse_orb" && o.element === "water");
      attempts += 1;
    }
    expect(waterOrbOpt).toBeDefined();
    expect(sim.selectForgeOption(waterOrbOpt!.id)).toBe(true);
    expect(sim.buildHudSnapshot().weapons[0]!.infusedElement).toBe("water");
    expect(sim.closeForgeWorkshop()).toBe(true);

    // Verify infusedElement & affixCount persist across weapon switches and floor transitions!
    sim.selectWeaponSlot(1);
    sim.selectWeaponSlot(0);
    expect(sim.buildHudSnapshot().weapons[0]!.infusedElement).toBe("water");
    expect(sim.buildHudSnapshot().weapons[0]!.affixCount).toBe(1);

    // Enter combat room and fire ONE metal+water infused sword shot directly at an unmarked enemy -> self-triggers react_hanfeng!
    enterFirstCombatRoom(sim);
    const target = sim.enemySystem.allEnemies.find((e) => e.alive)!;
    target.elementState.activeMark = null;
    target.hp = 500;
    target.maxHp = 500;
    target.x = sim.player.x + 48;
    target.y = sim.player.y;
    sim.reactionEvents.length = 0;

    sim.step(
      FIXED_DT,
      createEmptyInput({
        aimWorldX: target.x,
        aimWorldY: target.y,
        firePressed: true,
        fireHeld: true,
      }),
    );
    for (let i = 0; i < 20; i++) {
      sim.player.hurtInvulnMs = 9999;
      sim.step(FIXED_DT, createEmptyInput());
      if (sim.reactionEvents.length > 0) break;
    }

    expect(sim.reactionEvents.some((ev) => ev.reactionId === "react_hanfeng")).toBe(true);

    // Verify forge infusion & affixCount survive floor 1 -> floor 2 transition
    expect(sim.advanceToNextFloor()).toBe(true);
    expect(sim.floorNumber).toBe(2);
    expect(sim.buildHudSnapshot().weapons[0]!.infusedElement).toBe("water");
    expect(sim.buildHudSnapshot().weapons[0]!.affixCount).toBe(1);

    const renderer = new NullRenderer(576, 384);
    expect(() => sim.render(renderer)).not.toThrow();
  });
});

import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import type { WeaponConfig } from "../src/engine/types/schemas.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

describe("4 Differentiated WuXing Characters (ENG-05)", () => {
  it("char_fire_talisman: fires 3-talisman burst, triggers Fire Crow flame burst + Mimic reveal/dig, and supports charge weapons", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1201,
      characterId: "char_fire_talisman",
    });

    expect(sim.characterConfig.id).toBe("char_fire_talisman");
    expect(sim.characterConfig.spiritRoot).toBe("fire");
    expect(sim.weaponSystem.activeSlot.config.id).toBe("wpn_chiyan_talisman");
    expect(sim.activeItemSystem.equippedItem?.id).toBe("item_fire_crow_seal");
    expect(sim.hasFireCrow).toBe(true);
    expect(sim.fireCrow).not.toBeNull();

    // 1. Starter burst fire talisman emits 3 fire projectiles (proj_player_chiyan)
    const startCrowX = sim.fireCrow!.x;
    sim.player.x = 150;
    sim.player.y = 150;
    sim.step(
      FIXED_DT,
      createEmptyInput({
        aimWorldX: sim.player.x + 100,
        aimWorldY: sim.player.y,
        fireHeld: true,
        firePressed: true,
      }),
    );
    const burstBullets = sim.projectilePool
      .getActiveList()
      .filter((p) => p.faction === "player" && p.config.id === "proj_player_chiyan");
    expect(burstBullets.length).toBeGreaterThanOrEqual(3);
    expect(sim.fireCrow!.x).not.toBe(startCrowX);

    // 2. Real charge weapon (wpn_yanlong_spear, chargeMs: 320) empowers projectile on release
    sim.projectilePool.clearAll();
    sim.grantWeaponById("wpn_yanlong_spear");
    for (let i = 0; i < 22; i++) {
      // 22 * 16.67ms ≈ 367ms hold >= 320ms chargeMs
      sim.step(
        FIXED_DT,
        createEmptyInput({
          aimWorldX: sim.player.x + 100,
          aimWorldY: sim.player.y,
          fireHeld: true,
          firePressed: i === 0,
        }),
      );
    }
    sim.step(
      FIXED_DT,
      createEmptyInput({
        aimWorldX: sim.player.x + 100,
        aimWorldY: sim.player.y,
        fireHeld: false,
      }),
    );
    const chargedBullets = sim.projectilePool
      .getActiveList()
      .filter((p) => p.faction === "player" && p.config.id === "proj_player_yanlong");
    expect(chargedBullets.length).toBeGreaterThanOrEqual(1);
    expect(chargedBullets[0]!.damage).toBeGreaterThan(
      REAL_BUNDLE.projectiles.get("proj_player_yanlong")!.damage,
    );

    // 3. Fire Crow passive familiar warns disguised Mimic AND item_fire_crow_seal triggers real flame burst + reveal
    sim.enterRoom(sim.layout.startRoomId);
    sim.enemySystem.clear();
    sim.player.x = 72;
    sim.player.y = 72;
    sim.player.lastSafePos = { x: 72, y: 72 };
    const mimicCfg = REAL_BUNDLE.enemies.get("enemy_chest_mimic")!;
    const mimic = sim.enemySystem.spawn("mimic_warn_test", mimicCfg, 220, 144);
    expect(mimic.isMimicDisguised).toBe(true);
    expect(mimic.warnedByFamiliar).toBe(false);

    sim.step(FIXED_DT, createEmptyInput());
    expect(mimic.warnedByFamiliar).toBe(true);
    expect(mimic.isMimicDisguised).toBe(true);
    expect(sim.fireCrow?.warnedMimicId).toBe(mimic.id);
    expect(sim.currentBannerText).toContain("火鸦示警");

    // Near warned mimic, interactable hint explicitly warns player
    sim.player.x = mimic.x;
    sim.player.y = mimic.y + 24;
    const hint = sim.detectNearbyInteractable();
    expect(hint?.label).toContain("伪装宝箱怪");

    // Activate real item_fire_crow_seal -> damages & awakens mimic in range, applies fire mark, activates fire buff
    const hpBeforeBurst = mimic.hp;
    sim.step(FIXED_DT, createEmptyInput({ activeItemPressed: true }));
    expect(mimic.hp).toBeLessThan(hpBeforeBurst);
    expect(mimic.isMimicDisguised).toBe(false);
    expect(mimic.elementState.activeMark?.element).toBe("fire");
    expect(sim.activeItemSystem.isBuffActive).toBe(true);

    // 4. Fire Crow deterministic room-clear supply dig across multiple seeds
    let digObserved = false;
    for (let seed = 1; seed <= 20; seed++) {
      const s = new FloorRunSimulation(REAL_BUNDLE, {
        seed,
        characterId: "char_fire_talisman",
      });
      const cRoom = [...s.rooms.values()].find((r) => r.node.roomType === "combat")!;
      s.enterRoom(cRoom.node.id);
      cRoom.pendingSpawns.length = 0;
      cRoom.nextWaveCursor = cRoom.node.template.waves.length;
      s.enemySystem.clear();
      s.step(FIXED_DT, createEmptyInput());
      if (s.currentBannerText?.includes("灵宠火鸦寻得")) {
        digObserved = true;
        expect(cRoom.pickups.length).toBeGreaterThanOrEqual(2);
        break;
      }
    }
    expect(digObserved).toBe(true);
  });

  it("char_wood_water_wanderer: dual spirit roots, Xumi Slow Array, Xuanji Lockpick pool item, shop discount & multi-slot actives", () => {
    // 1. Real dual-root loadout (wood + water, wpn_cuishui_needle, item_xumi_slow_array, item_lotus_dual_root)
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 2202,
      characterId: "char_wood_water_wanderer",
    });

    expect(sim.characterConfig.spiritRoot).toBe("wood");
    expect(sim.characterConfig.secondarySpiritRoot).toBe("water");
    expect(sim.weaponSystem.activeSlot.config.id).toBe("wpn_cuishui_needle");
    expect(sim.activeItemSystem.equippedItem?.id).toBe("item_xumi_slow_array");
    expect(sim.dodgeRoll.effectiveInvulnerableMs).toBeGreaterThanOrEqual(400);

    // 2. Xumi Slow Array (real params: enemyTimeScale 0.42, projectileTimeScale 0.38) slows bullets & enemies
    const combatRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "combat")!;
    sim.enterRoom(combatRoom.node.id);
    sim.enemySystem.clear();
    sim.projectilePool.clearAll();
    sim.player.x = 180;
    sim.player.y = 160;

    sim.step(FIXED_DT, createEmptyInput({ activeItemPressed: true }));
    expect(sim.slowFields.length).toBe(1);
    expect(sim.slowFields[0]!.enemySlowMultiplier).toBeCloseTo(0.42, 2);
    expect(sim.slowFields[0]!.bulletSlowMultiplier).toBeCloseTo(0.38, 2);

    const enemyOrb = REAL_BUNDLE.projectiles.get("proj_enemy_wood_orb")!;
    const insideBullet = sim.projectilePool.acquire({
      config: enemyOrb,
      ownerId: "e_in",
      x: sim.player.x + 30,
      y: sim.player.y,
      angleRad: 0,
    })!;
    const outsideBullet = sim.projectilePool.acquire({
      config: enemyOrb,
      ownerId: "e_out",
      x: sim.player.x + 140,
      y: sim.player.y,
      angleRad: 0,
    })!;
    const slowedEnemy = sim.enemySystem.spawn(
      "slowed_puppet",
      REAL_BUNDLE.enemies.get("enemy_wood_puppet")!,
      sim.player.x + 40,
      sim.player.y + 10,
    );

    const inStartX = insideBullet.x;
    const outStartX = outsideBullet.x;
    sim.step(FIXED_DT, createEmptyInput());
    expect(insideBullet.x - inStartX).toBeLessThan((outsideBullet.x - outStartX) * 0.5);
    expect(slowedEnemy.externalSlowMultiplier).toBeCloseTo(0.42, 2);

    // 3. Multi-slot active capacity & shop discount (via real item_abyss_soul_lantern 15% discount)
    sim.activeItemSystem.setMaxSlots(2);
    sim.grantItemById("item_xuanji_lockpick");
    expect(sim.activeItemSystem.slotCount).toBe(2);
    expect(sim.activeItemSystem.allEquippedItems.map((i) => i.id)).toContain("item_xumi_slow_array");
    expect(sim.activeItemSystem.allEquippedItems.map((i) => i.id)).toContain("item_xuanji_lockpick");

    sim.grantItemById("item_abyss_soul_lantern");
    const shopRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "shop")!;
    sim.enterRoom(shopRoom.node.id);
    const offer = shopRoom.shopOffers[0]!;
    const expectedDiscounted = Math.max(1, Math.floor(offer.priceCoins * 0.85));
    expect(sim.computeShopOfferPrice(offer)).toBe(expectedDiscounted);
    expect(expectedDiscounted).toBeLessThan(offer.priceCoins);

    sim.player.x = offer.x;
    sim.player.y = offer.y + 10;
    const hint = sim.detectNearbyInteractable();
    expect(hint?.kind).toBe("shop_item");
    expect(hint?.costCoins).toBe(expectedDiscounted);

    sim.coins = expectedDiscounted;
    sim.step(FIXED_DT, createEmptyInput({ interactPressed: true }));
    expect(offer.sold).toBe(true);
    expect(sim.coins).toBe(0);

    // 4. Xuanji Lockpick (real pool item): verify BOTH deterministic free unlock and jam-lock across seeds
    let sawSuccess = false;
    let sawJam = false;
    for (let seed = 10; seed <= 60 && (!sawSuccess || !sawJam); seed++) {
      const s = new FloorRunSimulation(REAL_BUNDLE, {
        seed,
        characterId: "char_wood_water_wanderer",
      });
      s.grantItemById("item_xuanji_lockpick");
      const treasureRoom = [...s.rooms.values()].find((r) => r.node.roomType === "treasure")!;
      s.enterRoom(treasureRoom.node.id);
      const chest = treasureRoom.chests.find((c) => c.locked && !c.opened)!;
      const keysBefore = s.keys;
      s.player.x = chest.x;
      s.player.y = chest.y + 14;

      s.step(FIXED_DT, createEmptyInput({ activeItemPressed: true }));
      expect(s.keys).toBe(keysBefore); // Never consumes jade key

      if (chest.opened && !chest.jammed) {
        sawSuccess = true;
      } else if (chest.jammed && !chest.opened) {
        sawJam = true;
        // Once jammed, even with keys, pressing E cannot open it!
        s.keys = 5;
        expect(s.detectNearbyInteractable()?.label).toContain("已锁死");
        s.step(FIXED_DT, createEmptyInput({ interactPressed: true }));
        expect(chest.opened).toBe(false);
        expect(s.keys).toBe(5);
        expect(s.currentBannerText).toContain("锁死");
      }
    }
    expect(sawSuccess).toBe(true);
    expect(sawJam).toBe(true);
  });

  it("char_earth_golemancer: armorOnly survival/death, Earth Bastion Seal blank, and overheat weapon cooling mechanic", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 3303,
      characterId: "char_earth_golemancer",
    });

    // 1. armorOnly: 0 HP, 6 armor, real starter wpn_houtu_bell + item_earth_bastion_seal
    expect(sim.characterConfig.stats.armorOnly).toBe(true);
    expect(sim.weaponSystem.activeSlot.config.id).toBe("wpn_houtu_bell");
    expect(sim.activeItemSystem.equippedItem?.id).toBe("item_earth_bastion_seal");
    expect(sim.player.maxHalfHearts).toBe(0);
    expect(sim.player.halfHearts).toBe(0);
    expect(sim.player.armor).toBe(6);

    sim.applyPlayerDamage(1);
    expect(sim.player.armor).toBe(5);
    expect(sim.player.dead).toBe(false);

    expect(sim.grantItemById("item_qi_armor", 1)).toBe(true);
    expect(sim.player.armor).toBe(6);

    // 2. Real item_earth_bastion_seal (trigger_blank) clears enemy bullets on activation
    const enemyOrb = REAL_BUNDLE.projectiles.get("proj_enemy_wood_orb")!;
    for (let i = 0; i < 4; i++) {
      sim.projectilePool.acquire({
        config: enemyOrb,
        ownerId: "e_bastion",
        x: sim.player.x + 40 + i * 10,
        y: sim.player.y,
        angleRad: Math.PI,
      });
    }
    sim.step(FIXED_DT, createEmptyInput({ activeItemPressed: true }));
    expect(sim.projectilePool.getActiveList().filter((p) => p.faction === "enemy")).toHaveLength(0);

    // 3. Overheat weapon cooling mechanic verified via overheat-tagged fixture derived from wpn_houtu_bell
    const baseBell = REAL_BUNDLE.weapons.get("wpn_houtu_bell")!;
    const overheatBellFixture: WeaponConfig = {
      ...baseBell,
      id: "wpn_houtu_bell_overheat_fixture",
      fireMode: "auto",
      fireIntervalMs: 165,
      magazineSize: 100,
      synergyTags: [...(baseBell.synergyTags ?? []), "overheat"],
    };
    sim.weaponSystem.addWeapon(overheatBellFixture, true);
    expect(sim.weaponSystem.getHeatState().isOverheatWeapon).toBe(true);
    expect(sim.weaponSystem.getHeatState().heat).toBe(0);

    let firedShots = 0;
    for (let i = 0; i < 120; i++) {
      const beforeBullets = sim.projectilePool.totalAcquired;
      sim.step(
        FIXED_DT,
        createEmptyInput({
          aimWorldX: sim.player.x + 100,
          aimWorldY: sim.player.y,
          fireHeld: true,
          firePressed: i === 0,
        }),
      );
      if (sim.projectilePool.totalAcquired > beforeBullets) {
        firedShots += 1;
      }
      if (sim.weaponSystem.getHeatState().overheated) {
        break;
      }
    }
    expect(firedShots).toBeGreaterThanOrEqual(5);
    expect(sim.weaponSystem.getHeatState().overheated).toBe(true);

    // While overheated, firing is blocked
    const acquiredWhileOverheated = sim.projectilePool.totalAcquired;
    sim.step(
      FIXED_DT,
      createEmptyInput({
        aimWorldX: sim.player.x + 100,
        aimWorldY: sim.player.y,
        fireHeld: true,
        firePressed: true,
      }),
    );
    expect(sim.projectilePool.totalAcquired).toBe(acquiredWhileOverheated);

    // After cooling ~2.2 seconds, overheat clears and weapon can fire again
    for (let i = 0; i < 140; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(sim.weaponSystem.getHeatState().overheated).toBe(false);
    expect(sim.weaponSystem.getHeatState().heat).toBe(0);

    // 4. Draining armor to 0 kills armorOnly golemancer -> gameover
    sim.player.armor = 1;
    sim.applyPlayerDamage(1);
    expect(sim.player.armor).toBe(0);
    expect(sim.player.dead).toBe(true);
    expect(sim.gamePhase).toBe("gameover");
  });
});

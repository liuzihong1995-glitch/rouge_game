import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

describe("4 Differentiated WuXing Characters (ENG-05)", () => {
  it("char_fire_talisman: supports charged fire talisman, Fire Crow room-clear supply dig, and early Mimic warning", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1201,
      characterId: "char_fire_talisman",
    });

    expect(sim.characterConfig.id).toBe("char_fire_talisman");
    expect(sim.characterConfig.spiritRoot).toBe("fire");
    expect(sim.hasFireCrow).toBe(true);
    expect(sim.fireCrow).not.toBeNull();

    // 1. Charged fire talisman releases empowered 3-talisman fan after holding >= chargeMs (420ms)
    const startCrowX = sim.fireCrow!.x;
    sim.player.x = 150;
    sim.player.y = 150;
    for (let i = 0; i < 27; i++) {
      // 27 * 16.67ms ≈ 450ms hold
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
    // Release to fire charged shot
    sim.step(
      FIXED_DT,
      createEmptyInput({
        aimWorldX: sim.player.x + 100,
        aimWorldY: sim.player.y,
        fireHeld: false,
      }),
    );
    const playerBullets = sim.projectilePool
      .getActiveList()
      .filter((p) => p.faction === "player");
    expect(playerBullets.length).toBeGreaterThanOrEqual(3);
    expect(playerBullets[0]!.damage).toBeGreaterThan(
      REAL_BUNDLE.projectiles.get("proj_player_fire_talisman")!.damage,
    );
    // Fire crow smoothly followed player
    expect(sim.fireCrow!.x).not.toBe(startCrowX);

    // 2. Fire Crow immediately warns disguised Mimic in room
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

    // 3. Fire Crow deterministic room-clear supply dig across multiple seeds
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

  it("char_wood_water_wanderer: Xuanji Lockpick 50% free unlock vs jam-lock, 20% shop discount, and extra active slot", () => {
    // 1. Extra active item slot & 20% shop discount
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 2202,
      characterId: "char_wood_water_wanderer",
    });

    expect(sim.characterConfig.spiritRoot).toBe("wood");
    expect(sim.characterConfig.secondarySpiritRoot).toBe("water");
    expect(sim.activeItemSystem.maxSlotCount).toBeGreaterThanOrEqual(2);
    expect(sim.activeItemSystem.equippedItem?.id).toBe("item_xuanji_lockpick");

    // Equipping a second active item keeps BOTH slots instead of overwriting slot 0
    sim.grantItemById("item_sword_ward");
    expect(sim.activeItemSystem.slotCount).toBe(2);
    expect(sim.activeItemSystem.allEquippedItems.map((i) => i.id)).toContain("item_xuanji_lockpick");
    expect(sim.activeItemSystem.allEquippedItems.map((i) => i.id)).toContain("item_sword_ward");

    // Verify 20% shop discount (8折, min 1 spirit stone) in both hint & purchase
    const shopRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "shop")!;
    sim.enterRoom(shopRoom.node.id);
    const offer = shopRoom.shopOffers[0]!;
    const expectedDiscounted = Math.max(1, Math.floor(offer.priceCoins * 0.8));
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

    // 2. Xuanji Lockpick: verify BOTH deterministic success (free open, 0 keys spent) and failure (chest jammed!)
    let sawSuccess = false;
    let sawJam = false;
    for (let seed = 10; seed <= 60 && (!sawSuccess || !sawJam); seed++) {
      const s = new FloorRunSimulation(REAL_BUNDLE, {
        seed,
        characterId: "char_wood_water_wanderer",
      });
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

  it("char_earth_golemancer: overheat weapon cooling, Xumi Slow Field slowing bullets/enemies, and armorOnly survival/death", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 3303,
      characterId: "char_earth_golemancer",
    });

    // 1. armorOnly: 0 HP, 6 armor, armor pickup works, dies when armor hits 0
    expect(sim.characterConfig.stats.armorOnly).toBe(true);
    expect(sim.player.maxHalfHearts).toBe(0);
    expect(sim.player.halfHearts).toBe(0);
    expect(sim.player.armor).toBe(6);

    sim.applyPlayerDamage(1);
    expect(sim.player.armor).toBe(5);
    expect(sim.player.dead).toBe(false);

    expect(sim.grantItemById("item_qi_armor", 1)).toBe(true);
    expect(sim.player.armor).toBe(6);

    // 2. Overheat weapon builds heat until overheated lockout, then cools back down cleanly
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

    // 3. Active item Xumi Slow Field slows enemy projectiles & enemies inside radius
    const combatRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "combat")!;
    sim.enterRoom(combatRoom.node.id);
    sim.enemySystem.clear();
    sim.projectilePool.clearAll();
    sim.player.x = 180;
    sim.player.y = 160;

    // Activate Xumi Slow Field
    sim.step(FIXED_DT, createEmptyInput({ activeItemPressed: true }));
    expect(sim.slowFields.length).toBe(1);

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
    const inDist = insideBullet.x - inStartX;
    const outDist = outsideBullet.x - outStartX;

    expect(inDist).toBeLessThan(outDist * 0.5);
    expect(slowedEnemy.externalSlowMultiplier).toBeLessThan(0.5);

    // 4. Draining armor to 0 kills armorOnly golemancer -> gameover
    sim.player.armor = 1;
    sim.applyPlayerDamage(1);
    expect(sim.player.armor).toBe(0);
    expect(sim.player.dead).toBe(true);
    expect(sim.gamePhase).toBe("gameover");
  });
});

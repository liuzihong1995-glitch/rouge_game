import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { NullRenderer } from "../src/engine/renderer/NullRenderer.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";
import {
  CombatSandboxSimulation,
  formatShieldBreakBanner,
} from "../src/world/sandboxSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

describe("Economy, Chests, Shop, Active Sword Ward, HUD Snapshot & P0 Audit Fixes", () => {
  it("opens locked chests with jade keys, refuses when out of keys, and drops new weapon/passive", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, { seed: 303 });
    const treasureRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "treasure")!;
    sim.enterRoom(treasureRoom.node.id);

    const artifactChest = sim.currentRoom.chests.find((c) => c.propType === "chest_artifact")!;
    const treasureChest = sim.currentRoom.chests.find((c) => c.propType === "chest_treasure")!;

    // Player starts with 1 key: open artifact chest
    expect(sim.keys).toBe(1);
    sim.player.x = artifactChest.x;
    sim.player.y = artifactChest.y + 12;
    sim.step(FIXED_DT, createEmptyInput({ interactPressed: true }));

    expect(sim.keys).toBe(0);
    expect(artifactChest.opened).toBe(true);
    const wpnPickup = sim.currentRoom.pickups.find((p) => p.weaponId !== null);
    expect(wpnPickup).toBeDefined();

    // Wait past chest pop-out delay and walk over weapon pickup -> added to WeaponSystem!
    const weaponsBefore = sim.weaponSystem.allSlots.length;
    sim.player.x = wpnPickup!.x;
    sim.player.y = wpnPickup!.y;
    for (let i = 0; i < 20; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(sim.weaponSystem.allSlots.length).toBe(weaponsBefore + 1);

    // Attempt to open second chest with 0 keys -> stays locked and prints warning
    sim.player.x = treasureChest.x;
    sim.player.y = treasureChest.y + 12;
    sim.step(FIXED_DT, createEmptyInput({ interactPressed: true }));
    expect(treasureChest.opened).toBe(false);
    expect(sim.currentBannerText).toContain("玉钥不足");
  });

  it("handles shop purchases, rejects insufficient coins without deduction, and applies pickups", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, { seed: 404 });
    const shopRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "shop")!;
    sim.enterRoom(shopRoom.node.id);

    const offer = sim.currentRoom.shopOffers[0]!;
    // Insufficient coins -> refused, coins unchanged
    sim.coins = offer.priceCoins - 1;
    sim.player.x = offer.x;
    sim.player.y = offer.y + 14;
    sim.step(FIXED_DT, createEmptyInput({ interactPressed: true }));

    expect(offer.sold).toBe(false);
    expect(sim.coins).toBe(offer.priceCoins - 1);
    expect(sim.currentBannerText).toContain("灵石不足");

    // Sufficient coins -> purchased & deducted
    sim.coins = offer.priceCoins + 10;
    sim.step(FIXED_DT, createEmptyInput({ interactPressed: true }));
    expect(offer.sold).toBe(true);
    expect(sim.coins).toBe(10);

    // Pickups: spirit stone, jade key, blank, armor, half heart, ammo pouch
    sim.player.halfHearts = 4;
    sim.grantWeaponById("wpn_lihuo_fan");
    const fanSlot = sim.weaponSystem.activeSlot;
    fanSlot.reserveAmmo = 10;

    expect(sim.grantItemById("item_spirit_stone", 5)).toBe(true);
    expect(sim.coins).toBe(15);
    expect(sim.grantItemById("item_jade_key", 1)).toBe(true);
    expect(sim.keys).toBe(2);
    expect(sim.grantItemById("item_blank_talisman", 1)).toBe(true);
    expect(sim.blankSystem.blanks).toBe(3);
    expect(sim.grantItemById("item_qi_armor", 1)).toBe(true);
    expect(sim.player.armor).toBe(2);
    expect(sim.grantItemById("item_spirit_heart_half", 1)).toBe(true);
    expect(sim.player.halfHearts).toBe(5);
    expect(sim.grantItemById("item_ammo_pouch", 1)).toBe(true);
    expect(fanSlot.reserveAmmo).toBeGreaterThan(10);
  });

  it("triggers active Sword Ward (item_sword_ward) on F, clears close bullets, grants buff, and recharges by damage", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, { seed: 505 });
    expect(sim.activeItemSystem.isReady).toBe(true);

    const enemyOrb = REAL_BUNDLE.projectiles.get("proj_enemy_wood_orb")!;
    // Spawn 1 enemy bullet inside 72px radius and 1 outside
    sim.projectilePool.acquire({
      config: enemyOrb,
      ownerId: "e1",
      x: sim.player.x + 30,
      y: sim.player.y,
      angleRad: Math.PI,
    });
    sim.projectilePool.acquire({
      config: enemyOrb,
      ownerId: "e2",
      x: sim.player.x + 140,
      y: sim.player.y,
      angleRad: Math.PI,
    });

    sim.step(FIXED_DT, createEmptyInput({ activeItemPressed: true }));
    expect(sim.activeItemSystem.isReady).toBe(false);
    expect(sim.activeItemSystem.isBuffActive).toBe(true);
    expect(sim.activeItemSystem.cooldownProgress01).toBe(0);
    // Close bullet cleared, distant bullet remains
    expect(sim.projectilePool.activeCount).toBe(1);

    // Recharge via damage dealt (180 required)
    sim.activeItemSystem.addDamageCharge(90);
    expect(sim.activeItemSystem.cooldownProgress01).toBeCloseTo(0.5, 4);
    expect(sim.activeItemSystem.isReady).toBe(false);

    sim.activeItemSystem.addDamageCharge(90);
    expect(sim.activeItemSystem.cooldownProgress01).toBe(1);
    expect(sim.activeItemSystem.isReady).toBe(true);
  });

  it("validates P0 fixes: non-counter shield break banner text and armorOnly death boundary", () => {
    // 1. Shield break banner text must ONLY claim "克" when shieldRelation === "counter"
    const counterText = formatShieldBreakBanner("water", "fire", "counter");
    expect(counterText).toContain("水克火");

    const neutralText = formatShieldBreakBanner("metal", "earth", "neutral");
    expect(neutralText).not.toContain("克");
    expect(neutralText).toContain("破盾");

    const resistedText = formatShieldBreakBanner("metal", "fire", "resisted");
    expect(resistedText).not.toContain("克");
    expect(resistedText).toContain("破盾");

    // 2. armorOnly death boundary in both FloorRunSimulation and CombatSandboxSimulation
    const baseChar = REAL_BUNDLE.characters.get("char_metal_sword")!;
    const armorOnlyChar = {
      ...baseChar,
      id: "char_armor_puppet",
      stats: {
        ...baseChar.stats,
        maxHalfHearts: 0,
        startingArmor: 2,
        armorOnly: true,
      },
    };
    const customBundle = {
      ...REAL_BUNDLE,
      characters: new Map([[armorOnlyChar.id, armorOnlyChar]]),
    };

    const floorSim = new FloorRunSimulation(customBundle, {
      seed: 606,
      characterId: "char_armor_puppet",
    });
    expect(floorSim.player.armor).toBe(2);
    expect(floorSim.player.dead).toBe(false);

    // Hit 1: armor 2 -> 1, still alive
    floorSim.applyPlayerDamage(1);
    expect(floorSim.player.armor).toBe(1);
    expect(floorSim.player.dead).toBe(false);
    expect(floorSim.gamePhase).toBe("playing");

    // Hit 2: armor 1 -> 0, armorOnly immediately dies -> gameover!
    floorSim.applyPlayerDamage(1);
    expect(floorSim.player.armor).toBe(0);
    expect(floorSim.player.dead).toBe(true);
    expect(floorSim.gamePhase).toBe("gameover");

    // Also verify CombatSandboxSimulation armorOnly boundary
    const sandboxSim = new CombatSandboxSimulation({ character: armorOnlyChar });
    sandboxSim.applyPlayerDamage(1);
    expect(sandboxSim.player.armor).toBe(1);
    expect(sandboxSim.player.dead).toBe(false);
    sandboxSim.applyPlayerDamage(1);
    expect(sandboxSim.player.armor).toBe(0);
    expect(sandboxSim.player.dead).toBe(true);

    // Normal character (armorOnly: false) stays alive when armor drops 1 -> 0 with HP > 0
    const normalSim = new FloorRunSimulation(REAL_BUNDLE, { seed: 607 });
    expect(normalSim.player.armor).toBe(1);
    expect(normalSim.player.halfHearts).toBe(6);
    normalSim.applyPlayerDamage(1);
    expect(normalSim.player.armor).toBe(0);
    expect(normalSim.player.halfHearts).toBe(6);
    expect(normalSim.player.dead).toBe(false);
  });

  it("produces complete HudStateSnapshot, handles pause/restart cleanly, and renders 220+ projectiles leak-free", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, { seed: 808 });
    const renderer = new NullRenderer(576, 384);
    sim.registerSprites(renderer);

    const snap = sim.buildHudSnapshot();
    expect(snap.characterId).toBe("char_metal_sword");
    expect(snap.spiritRoot).toBe("metal");
    expect(snap.hp).toBe(6);
    expect(snap.maxHp).toBe(6);
    expect(snap.armor).toBe(1);
    expect(snap.blanks).toBe(2);
    expect(snap.keys).toBe(1);
    expect(snap.coins).toBe(10);
    expect(snap.weapons.filter((w) => w.isActive)).toHaveLength(1);
    expect(snap.activeItem?.id).toBe("item_sword_ward");
    expect(snap.minimap.rooms.length).toBe(sim.rooms.size);
    expect(snap.gamePhase).toBe("playing");
    expect(snap.runStats.floor).toBe(1);

    // Pause / Resume via Escape
    sim.step(FIXED_DT, createEmptyInput({ pausePressed: true }));
    expect(sim.gamePhase).toBe("paused");
    const elapsedPaused = sim.elapsedSec;
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.elapsedSec).toBe(elapsedPaused);
    sim.setPaused(false);
    expect(sim.gamePhase).toBe("playing");

    // Stress test: 220 active projectiles rendered & stepped cleanly
    const orb = REAL_BUNDLE.projectiles.get("proj_enemy_wood_orb")!;
    for (let i = 0; i < 220; i++) {
      sim.projectilePool.acquire({
        config: orb,
        ownerId: "stress",
        x: 120 + (i % 15) * 4,
        y: 120 + Math.floor(i / 15) * 4,
        angleRad: (i / 220) * Math.PI * 2,
      });
    }
    expect(sim.projectilePool.activeCount).toBe(220);
    sim.render(renderer);
    expect(renderer.projectilesDrawn).toHaveLength(220);

    // Clean one-click restart resets pool, stats, rooms, and gamePhase
    sim.restartRun(909);
    expect(sim.seed).not.toBe(808);
    expect(sim.projectilePool.activeCount).toBe(0);
    expect(sim.gamePhase).toBe("playing");
    expect(sim.roomsCleared).toBe(0);
    expect(sim.enemiesDefeated).toBe(0);
    expect(sim.player.halfHearts).toBe(6);
  });
});

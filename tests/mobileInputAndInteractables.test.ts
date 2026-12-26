import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import {
  DualInputController,
  SYNTHETIC_MOUSE_IGNORE_WINDOW_MS,
  TOUCH_AIM_DEADZONE,
  TOUCH_MOVE_DEADZONE,
  resolveTouchLayoutFromEnv,
  sanitizeTouchVector,
} from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

describe("Mobile Touch Input Fusion, Auto-Aim Assist & Nearby Interactables", () => {
  it("resolves touch layout from URL ?touch=1/?touch=0 overrides and device capabilities", () => {
    expect(resolveTouchLayoutFromEnv({ search: "?touch=1", maxTouchPoints: 0, coarsePointer: false })).toEqual({
      isTouchLayout: true,
      forced: true,
    });
    expect(resolveTouchLayoutFromEnv({ search: "?touch=0", maxTouchPoints: 5, coarsePointer: true })).toEqual({
      isTouchLayout: false,
      forced: true,
    });
    expect(resolveTouchLayoutFromEnv({ search: "", maxTouchPoints: 5, coarsePointer: false })).toEqual({
      isTouchLayout: true,
      forced: false,
    });
    expect(resolveTouchLayoutFromEnv({ search: "", maxTouchPoints: 0, coarsePointer: true })).toEqual({
      isTouchLayout: true,
      forced: false,
    });
    expect(resolveTouchLayoutFromEnv({ search: "", maxTouchPoints: 0, coarsePointer: false })).toEqual({
      isTouchLayout: false,
      forced: false,
    });
  });

  it("filters joystick deadzone, clamps vector length to 1, fuses with PC WASD without conflict, and consumes touch actions once", () => {
    // Deadzone filtering & length clamping
    expect(sanitizeTouchVector({ x: 0.05, y: 0.05 }, TOUCH_MOVE_DEADZONE)).toEqual({ x: 0, y: 0 });
    expect(sanitizeTouchVector({ x: Number.NaN, y: Number.POSITIVE_INFINITY }, TOUCH_MOVE_DEADZONE)).toEqual({
      x: 0,
      y: 0,
    });
    const clamped = sanitizeTouchVector({ x: 3, y: 4 }, TOUCH_MOVE_DEADZONE);
    expect(Math.hypot(clamped.x, clamped.y)).toBeCloseTo(1, 5);
    expect(clamped.x).toBeCloseTo(0.6, 5);
    expect(clamped.y).toBeCloseTo(0.8, 5);

    const ctrl = new DualInputController({
      screenToWorld: (x, y) => ({ x: x + 10, y: y + 20 }),
      initialIsTouchLayout: false,
      initialAutoAimEnabled: false,
    });

    // Left stick within deadzone -> zero
    ctrl.setTouchMove({ x: 0.03, y: -0.04 });
    let snap = ctrl.consumeTickSnapshot();
    expect(snap.moveX).toBe(0);
    expect(snap.moveY).toBe(0);

    // Left stick valid analog vector -> preserved
    ctrl.setTouchMove({ x: 0.5, y: 0 });
    snap = ctrl.consumeTickSnapshot();
    expect(snap.moveX).toBeCloseTo(0.5, 5);
    expect(snap.moveY).toBe(0);

    // PC WASD coexists cleanly with touch vector
    ctrl.setTouchMove({ x: 0, y: 0 });
    ctrl.setKeyDown("KeyD");
    ctrl.setKeyDown("KeyS");
    ctrl.setMouseCanvasPos(100, 50);
    snap = ctrl.consumeTickSnapshot();
    expect(snap.moveX).toBe(1);
    expect(snap.moveY).toBe(1);
    expect(snap.aimWorldX).toBe(110);
    expect(snap.aimWorldY).toBe(70);

    // Simultaneous keyboard + over-unit touch vector stays clamped <= 1
    ctrl.setTouchMove({ x: 1, y: 1 });
    snap = ctrl.consumeTickSnapshot();
    expect(Math.hypot(snap.moveX, snap.moveY)).toBeCloseTo(1, 5);
    ctrl.setKeyUp("KeyD");
    ctrl.setKeyUp("KeyS");
    ctrl.setTouchMove({ x: 0, y: 0 });

    // Single-shot consumption for all 6 frozen TouchActionKind actions (zero sticky repeats)
    const actionChecks = [
      { action: "dodge" as const, field: "rollPressed" as const },
      { action: "blank" as const, field: "blankPressed" as const },
      { action: "interact" as const, field: "interactPressed" as const },
      { action: "active_item" as const, field: "activeItemPressed" as const },
      { action: "reload" as const, field: "reloadPressed" as const },
    ];

    for (const item of actionChecks) {
      ctrl.triggerTouchAction(item.action);
      const first = ctrl.consumeTickSnapshot();
      expect(first[item.field]).toBe(true);
      const second = ctrl.consumeTickSnapshot();
      expect(second[item.field]).toBe(false);
    }

    ctrl.triggerTouchAction("cycle_weapon");
    const cycleFirst = ctrl.consumeTickSnapshot();
    expect(cycleFirst.weaponWheelDelta).toBe(1);
    const cycleSecond = ctrl.consumeTickSnapshot();
    expect(cycleSecond.weaponWheelDelta).toBe(0);
  });

  it("supports auto-aim toggle, deadzone tap auto-lock onto nearest alive enemy/Boss, and immediate manual right-stick 360 override", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 707,
      isTouchLayout: true,
      autoAimEnabled: true,
    });
    const combatRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "combat")!;
    sim.enterRoom(combatRoom.node.id);
    sim.enemySystem.clear();

    // Place player at center, far enemy to right, closer enemy above
    sim.player.x = 200;
    sim.player.y = 200;
    const woodCfg = REAL_BUNDLE.enemies.get("enemy_wood_puppet")!;
    const bossCfg = REAL_BUNDLE.enemies.get("boss_chisha_demon")!;
    const farEnemy = sim.enemySystem.spawn("far_e", woodCfg, 360, 200);
    const nearEnemy = sim.enemySystem.spawn("near_e", woodCfg, 200, 120);

    const ctrl = new DualInputController({
      initialIsTouchLayout: true,
      initialAutoAimEnabled: true,
    });

    // 1. Deadzone tap/hold firing (< TOUCH_AIM_DEADZONE) auto-locks nearest alive enemy
    ctrl.setTouchAim({ x: TOUCH_AIM_DEADZONE * 0.3, y: 0 }, true);
    const nearest1 = sim.findNearestAliveEnemy();
    expect(nearest1?.id).toBe(nearEnemy.id);
    const autoSnap1 = ctrl.consumeTickSnapshot({
      playerX: sim.player.x,
      playerY: sim.player.y,
      playerFacingAngleRad: sim.player.facingAngleRad,
      nearestEnemyPos: nearest1 ? { x: nearest1.x, y: nearest1.y } : null,
      isTouchLayout: sim.isTouchLayout,
      autoAimEnabled: sim.autoAimEnabled,
    });
    expect(autoSnap1.fireHeld).toBe(true);
    expect(autoSnap1.firePressed).toBe(true);
    expect(autoSnap1.aimWorldX).toBe(nearEnemy.x);
    expect(autoSnap1.aimWorldY).toBe(nearEnemy.y);

    // 2. Kill near enemy & spawn Boss closer than farEnemy -> auto-aim locks onto Boss
    nearEnemy.takeDamage(9999);
    const boss = sim.enemySystem.spawn("boss_e", bossCfg, 160, 200);
    const nearest2 = sim.findNearestAliveEnemy();
    expect(nearest2?.id).toBe(boss.id);
    const autoSnapBoss = ctrl.consumeTickSnapshot({
      playerX: sim.player.x,
      playerY: sim.player.y,
      playerFacingAngleRad: sim.player.facingAngleRad,
      nearestEnemyPos: nearest2 ? { x: nearest2.x, y: nearest2.y } : null,
      isTouchLayout: sim.isTouchLayout,
      autoAimEnabled: sim.autoAimEnabled,
    });
    expect(autoSnapBoss.aimWorldX).toBe(boss.x);
    expect(autoSnapBoss.aimWorldY).toBe(boss.y);

    // 3. Dragging right stick beyond deadzone IMMEDIATELY overrides auto-aim with manual 360° aim
    ctrl.setTouchAim({ x: 0, y: 1 }, true); // Aiming straight down (south), while Boss is to the west
    const manualSnap = ctrl.consumeTickSnapshot({
      playerX: sim.player.x,
      playerY: sim.player.y,
      playerFacingAngleRad: sim.player.facingAngleRad,
      nearestEnemyPos: { x: boss.x, y: boss.y },
      isTouchLayout: sim.isTouchLayout,
      autoAimEnabled: sim.autoAimEnabled,
    });
    expect(manualSnap.aimWorldX).toBeCloseTo(sim.player.x, 4);
    expect(manualSnap.aimWorldY).toBeGreaterThan(sim.player.y + 80);

    // Step simulation and verify player facing angle matches manual south aim (pi/2)
    sim.step(FIXED_DT, manualSnap);
    expect(sim.player.facingAngleRad).toBeCloseTo(Math.PI / 2, 3);

    // 4. Toggle auto-aim OFF -> deadzone tap no longer locks onto enemy, preserves last manual aim direction
    expect(sim.toggleAutoAim()).toBe(false);
    expect(sim.buildHudSnapshot().autoAimEnabled).toBe(false);
    ctrl.setAutoAimEnabled(false);
    ctrl.setTouchAim({ x: 0, y: 0 }, true);
    const offSnap = ctrl.consumeTickSnapshot({
      playerX: sim.player.x,
      playerY: sim.player.y,
      playerFacingAngleRad: sim.player.facingAngleRad,
      nearestEnemyPos: { x: farEnemy.x, y: farEnemy.y },
      isTouchLayout: sim.isTouchLayout,
      autoAimEnabled: sim.autoAimEnabled,
    });
    expect(offSnap.aimWorldX).toBeCloseTo(sim.player.x, 4);
    expect(offSnap.aimWorldY).toBeGreaterThan(sim.player.y + 80);

    // 5. Desktop PC non-touch default keeps exact mouse aiming untouched
    const pcCtrl = new DualInputController({
      screenToWorld: (cx, cy) => ({ x: cx, y: cy }),
      initialIsTouchLayout: false,
      initialAutoAimEnabled: false,
    });
    pcCtrl.setMouseCanvasPos(420, 310);
    const pcSnap = pcCtrl.consumeTickSnapshot({
      playerX: 200,
      playerY: 200,
      playerFacingAngleRad: 0,
      nearestEnemyPos: { x: 100, y: 100 },
      isTouchLayout: false,
      autoAimEnabled: false,
    });
    expect(pcSnap.aimWorldX).toBe(420);
    expect(pcSnap.aimWorldY).toBe(310);
  });

  it("detects nearbyInteractable for table, chest, shop_item (with costCoins), shrine, exit, and null when out of range", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, { seed: 909, isTouchLayout: true });

    // 1. Out of range in start room -> null
    sim.player.x = 120;
    sim.player.y = 120;
    expect(sim.detectNearbyInteractable()).toBeNull();
    expect(sim.buildHudSnapshot().nearbyInteractable).toBeNull();

    // 2. Table (stone_table / talisman_screen)
    const roomWithTable = [...sim.rooms.values()].find((r) => r.tableSystem.allTables.length > 0)!;
    sim.enterRoom(roomWithTable.node.id);
    const table = sim.currentRoom.tableSystem.allTables[0]!;
    sim.player.x = table.x;
    sim.player.y = table.y + table.heightPx / 2 + 8;
    const tableHint = sim.buildHudSnapshot().nearbyInteractable;
    expect(tableHint?.kind).toBe("table");
    expect(tableHint?.label).toBeTruthy();

    // Far away from table -> null
    sim.player.x = 10;
    sim.player.y = 10;
    expect(sim.detectNearbyInteractable()).toBeNull();

    // 3. Chest
    const treasureRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "treasure")!;
    sim.enterRoom(treasureRoom.node.id);
    const chest = sim.currentRoom.chests[0]!;
    sim.player.x = chest.x;
    sim.player.y = chest.y + 12;
    const chestHint = sim.buildHudSnapshot().nearbyInteractable;
    expect(chestHint?.kind).toBe("chest");
    expect(chestHint?.label).toContain("匣");

    // 4. Shop item (with costCoins)
    const shopRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "shop")!;
    sim.enterRoom(shopRoom.node.id);
    const offer = sim.currentRoom.shopOffers[0]!;
    sim.player.x = offer.x;
    sim.player.y = offer.y + 12;
    const shopHint = sim.buildHudSnapshot().nearbyInteractable;
    expect(shopHint?.kind).toBe("shop_item");
    expect(shopHint?.costCoins).toBe(offer.priceCoins);
    expect(shopHint?.label).toContain(offer.name);

    // 5. Dao Altar (shrine)
    const specialRoom = [...sim.rooms.values()].find((r) => r.altars.length > 0)!;
    sim.enterRoom(specialRoom.node.id);
    const altar = sim.currentRoom.altars[0]!;
    sim.player.x = altar.x;
    sim.player.y = altar.y + 12;
    const shrineHint = sim.buildHudSnapshot().nearbyInteractable;
    expect(shrineHint?.kind).toBe("shrine");
    expect(shrineHint?.label).toContain("坛");

    // 6. Boss Exit Formation (null while inactive, "exit" once active)
    const bossRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "boss")!;
    sim.enterRoom(bossRoom.node.id);
    const exit = sim.currentRoom.exitFormation!;
    sim.player.x = exit.x;
    sim.player.y = exit.y + 12;
    expect(exit.active).toBe(false);
    expect(sim.detectNearbyInteractable()).toBeNull();

    exit.active = true;
    const exitHint = sim.buildHudSnapshot().nearbyInteractable;
    expect(exitHint?.kind).toBe("exit");
    expect(exitHint?.label).toContain("传送阵");
  });

  it("guarantees tryInteract() and detectNearbyInteractable() always target the exact same entity on overlapping candidates", () => {
    const sim = new FloorRunSimulation(REAL_BUNDLE, { seed: 950 });
    const treasureRoom = [...sim.rooms.values()].find((r) => r.node.roomType === "treasure")!;
    sim.enterRoom(treasureRoom.node.id);
    const chest = treasureRoom.chests[0]!;

    // Place a flippable table slightly closer than the chest -> BOTH hint and tryInteract must select table!
    treasureRoom.tableSystem.addTable({
      id: "overlap_table",
      propType: "stone_table",
      x: chest.x,
      y: chest.y + 18,
      widthPx: 24,
      heightPx: 24,
      state: "INTACT_FLAT",
      flipDirection: null,
      durability: 8,
      maxDurability: 8,
      flipClearRadiusPx: 48,
      hitFlashMs: 0,
    });

    // Stand right between table and chest, closer to table
    sim.player.x = chest.x;
    sim.player.y = chest.y + 20;
    const hintBefore = sim.detectNearbyInteractable();
    expect(hintBefore?.kind).toBe("table");
    const interacted1 = sim.tryInteract();
    expect(interacted1?.kind).toBe("table");
    expect(chest.opened).toBe(false);

    // Now table is flipped, so BOTH hint and tryInteract resolve to chest!
    const hintAfter = sim.detectNearbyInteractable();
    expect(hintAfter?.kind).toBe("chest");
    const interacted2 = sim.tryInteract();
    expect(interacted2?.kind).toBe("chest");
    expect(chest.opened).toBe(true);
  });

  it("filters browser-synthesized mousemove/mousedown events within the post-touch ignore window", () => {
    let fakeNow = 1000;
    const ctrl = new DualInputController({
      screenToWorld: (x, y) => ({ x, y }),
      initialIsTouchLayout: true,
      initialAutoAimEnabled: true,
      nowFn: () => fakeNow,
    });

    // Touch aim sets touch aim source & records timestamp at t=1000
    ctrl.setTouchAim({ x: 0, y: 0 }, true);
    expect(ctrl.isWithinSyntheticMouseWindow()).toBe(true);

    // Synthetic mousemove & mousedown 100ms later MUST be ignored so auto-aim isn't hijacked!
    fakeNow = 1100;
    expect(ctrl.setMouseCanvasPos(12, 34)).toBe(false);
    expect(ctrl.setMouseButton(0, true)).toBe(false);

    const snapDuringWindow = ctrl.consumeTickSnapshot({
      playerX: 200,
      playerY: 200,
      playerFacingAngleRad: 0,
      nearestEnemyPos: { x: 260, y: 200 },
      isTouchLayout: true,
      autoAimEnabled: true,
    });
    // Aim still locks onto enemy (260, 200), NOT synthetic mouse (12, 34)
    expect(snapDuringWindow.aimWorldX).toBe(260);
    expect(snapDuringWindow.aimWorldY).toBe(200);

    // Once past SYNTHETIC_MOUSE_IGNORE_WINDOW_MS and touch firing stopped, real mouse resumes cleanly
    ctrl.setTouchAim({ x: 0, y: 0 }, false);
    fakeNow += SYNTHETIC_MOUSE_IGNORE_WINDOW_MS + 50;
    expect(ctrl.isWithinSyntheticMouseWindow()).toBe(false);
    expect(ctrl.setMouseCanvasPos(410, 290)).toBe(true);

    const snapAfterWindow = ctrl.consumeTickSnapshot({
      playerX: 200,
      playerY: 200,
      playerFacingAngleRad: 0,
      nearestEnemyPos: { x: 260, y: 200 },
      isTouchLayout: false,
      autoAimEnabled: false,
    });
    expect(snapAfterWindow.aimWorldX).toBe(410);
    expect(snapAfterWindow.aimWorldY).toBe(290);
  });
});

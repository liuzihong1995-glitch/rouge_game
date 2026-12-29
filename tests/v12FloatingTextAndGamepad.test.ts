import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import {
  DualInputController,
  GAMEPAD_AIM_DEADZONE,
  GAMEPAD_MOVE_DEADZONE,
  readBrowserGamepadsSafe,
  sanitizeGamepadStick,
  type GamepadButtonLike,
  type GamepadLike,
} from "../src/engine/input.js";
import { loadGameDataFromDirectory } from "../src/engine/nodeDataLoader.js";
import { NullRenderer } from "../src/engine/renderer/NullRenderer.js";
import { FloatingTextPool, GameFeelSystem } from "../src/systems/gameFeel.js";
import { FloorRunSimulation } from "../src/world/floorSimulation.js";

const REPO_DATA_DIR = path.resolve(process.cwd(), "data");
const REAL_BUNDLE = loadGameDataFromDirectory(REPO_DATA_DIR);

function makeGamepad(overrides?: {
  connected?: boolean;
  axes?: number[];
  pressedIndices?: number[];
  rtValue?: number;
}): GamepadLike {
  const buttons: GamepadButtonLike[] = Array.from({ length: 16 }, (_, idx) => {
    if (idx === 7 && overrides?.rtValue !== undefined) {
      return { pressed: overrides.rtValue > 0.5, value: overrides.rtValue };
    }
    const down = overrides?.pressedIndices?.includes(idx) ?? false;
    return { pressed: down, value: down ? 1 : 0 };
  });
  return {
    connected: overrides?.connected ?? true,
    mapping: "standard",
    axes: overrides?.axes ?? [0, 0, 0, 0],
    buttons,
  };
}

describe("V12-ENG-01: Floating Combat Text Object Pool & Standard Web Gamepad Input", () => {
  it("pre-allocates floating text pool, enforces capacity recycling with zero leaks, renders all 6 semantic styles, and fades out cleanly", () => {
    const pool = new FloatingTextPool(4);
    expect(pool.capacity).toBe(4);
    expect(pool.activeCount).toBe(0);
    const slotRefs = [...pool.allSlots];

    const deterministicRng = () => 0.5;
    const feel = new GameFeelSystem();
    const normal = feel.spawnDamageNumber({ x: 100, y: 100, damage: 18, rng: deterministicRng });
    const crit = feel.spawnDamageNumber({
      x: 110,
      y: 100,
      damage: 42,
      isCrit: true,
      rng: deterministicRng,
    });
    const counter = feel.spawnDamageNumber({
      x: 120,
      y: 100,
      damage: 24,
      isCounter: true,
      attackElement: "water",
      rng: deterministicRng,
    });
    const shieldBreak = feel.spawnFloatingText({
      x: 130,
      y: 100,
      text: "破盾!",
      kind: "shield_break",
      rng: deterministicRng,
    });
    const reaction = feel.spawnFloatingText({
      x: 140,
      y: 100,
      text: "焚林!",
      kind: "reaction",
      color: "#FB7128",
      rng: deterministicRng,
    });
    const heal = feel.spawnHealNumber(150, 100, 2, false, deterministicRng);
    const armorHeal = feel.spawnHealNumber(160, 100, 1, true, deterministicRng);

    expect(normal.text).toBe("18");
    expect(normal.kind).toBe("normal");
    expect(crit.text).toBe("42!");
    expect(crit.kind).toBe("crit");
    expect(crit.baseScale).toBeGreaterThan(normal.baseScale);
    expect(counter.text).toBe("24 克");
    expect(counter.kind).toBe("counter");
    expect(shieldBreak.text).toBe("破盾!");
    expect(shieldBreak.kind).toBe("shield_break");
    expect(reaction.text).toBe("焚林!");
    expect(reaction.color).toBe("#FB7128");
    expect(heal.text).toBe("+2");
    expect(heal.color).toBe("#34D399");
    expect(armorHeal.text).toBe("+1");
    expect(armorHeal.color).toBe("#38BDF8");

    // Verify upward drift, rendering through IRenderer.drawWorldText, and full expiration recycling
    const startY = normal.y;
    const renderer = new NullRenderer(576, 384);
    renderer.beginFrame("#000000", { x: 0, y: 0, shakeX: 0, shakeY: 0, zoom: 1 });
    feel.step(0.15);
    expect(normal.y).toBeLessThan(startY);
    feel.renderOverlayLayer(renderer);
    expect(renderer.worldTextsDrawn.length).toBe(7);
    expect(renderer.worldTextsDrawn.some((t) => t.text === "破盾!")).toBe(true);
    expect(renderer.worldTextsDrawn.some((t) => t.text === "焚林!")).toBe(true);

    // Advance past max lifetime -> all recycled to inactive with zero leaks
    for (let i = 0; i < 12; i++) {
      feel.step(0.1);
    }
    expect(feel.floatingTexts.activeCount).toBe(0);

    // Verify strict fixed-capacity slot recycling without allocating new objects
    pool.spawn({ x: 10, y: 10, text: "1", kind: "normal", durationMs: 500, rng: deterministicRng });
    pool.step(0.2); // oldest item progresses furthest
    pool.spawn({ x: 20, y: 10, text: "2", kind: "normal", durationMs: 500, rng: deterministicRng });
    pool.spawn({ x: 30, y: 10, text: "3", kind: "normal", durationMs: 500, rng: deterministicRng });
    pool.spawn({ x: 40, y: 10, text: "4", kind: "normal", durationMs: 500, rng: deterministicRng });
    expect(pool.activeCount).toBe(4);

    // 5th spawn recycles slot 0 (oldest) in place — same object references!
    const recycled = pool.spawn({
      x: 50,
      y: 10,
      text: "5",
      kind: "crit",
      durationMs: 500,
      rng: deterministicRng,
    });
    expect(pool.activeCount).toBe(4);
    expect(recycled).toBe(slotRefs[0]);
    expect(pool.allSlots.every((slot, idx) => slot === slotRefs[idx])).toBe(true);

    pool.clear();
    expect(pool.activeCount).toBe(0);
  });

  it("degrades safely in headless Node without navigator.getGamepads and maps all standard Web Gamepad inputs with deadzone & rising-edge debounce", () => {
    expect(() => readBrowserGamepadsSafe()).not.toThrow();
    expect(readBrowserGamepadsSafe()).toEqual([]);

    const stickBelowDeadzone = sanitizeGamepadStick(0.1, 0.1, GAMEPAD_MOVE_DEADZONE);
    expect(stickBelowDeadzone).toEqual({ x: 0, y: 0 });
    const aimBelowDeadzone = sanitizeGamepadStick(0.12, -0.1, GAMEPAD_AIM_DEADZONE);
    expect(aimBelowDeadzone).toEqual({ x: 0, y: 0 });

    let pads: (GamepadLike | null)[] = [];
    const controller = new DualInputController({
      gamepadProvider: () => pads,
    });

    expect(controller.pollGamepads()).toBe(false);
    expect(controller.gamepadConnected).toBe(false);

    // Connect standard gamepad with left stick move, right stick 360° aim, RT > 0.3 fire, and action buttons
    pads = [
      makeGamepad({
        axes: [0.8, 0, 0, -0.9], // move east, aim north
        rtValue: 0.65,
        pressedIndices: [0, 1, 2, 3, 9], // A=roll, B=blank, X=interact, Y=cycleWeapon, Start=pause
      }),
    ];
    expect(controller.pollGamepads()).toBe(true);
    expect(controller.gamepadConnected).toBe(true);

    const aimCtx = {
      playerX: 100,
      playerY: 200,
      playerFacingAngleRad: 0,
      nearestEnemyPos: null,
    };
    const tick1 = controller.consumeTickSnapshot(aimCtx);
    expect(tick1.gamepadConnected).toBe(true);
    expect(tick1.moveX).toBeGreaterThan(0.5);
    expect(tick1.moveY).toBeCloseTo(0, 4);
    expect(tick1.aimWorldX).toBeCloseTo(100, 1);
    expect(tick1.aimWorldY).toBeLessThan(120); // aiming north
    expect(tick1.fireHeld).toBe(true);
    expect(tick1.firePressed).toBe(true);
    expect(tick1.rollPressed).toBe(true);
    expect(tick1.blankPressed).toBe(true);
    expect(tick1.interactPressed).toBe(true);
    expect(tick1.weaponWheelDelta).toBe(1);
    expect(tick1.pausePressed).toBe(true);

    // Holding the same buttons on next tick does NOT re-trigger rising-edge actions, and right stick retains last direction when centered
    pads = [
      makeGamepad({
        axes: [0, 0, 0.05, 0.05], // inside aim deadzone -> retain north aim
        rtValue: 0.65,
        pressedIndices: [0, 1, 2, 3, 9],
      }),
    ];
    controller.pollGamepads();
    const tick2 = controller.consumeTickSnapshot(aimCtx);
    expect(tick2.fireHeld).toBe(true);
    expect(tick2.firePressed).toBe(false);
    expect(tick2.rollPressed).toBe(false);
    expect(tick2.blankPressed).toBe(false);
    expect(tick2.interactPressed).toBe(false);
    expect(tick2.weaponWheelDelta).toBe(0);
    expect(tick2.pausePressed).toBe(false);
    expect(tick2.aimWorldY).toBeLessThan(120); // retained north direction

    // LB (4) -> roll & RB (5) -> blank rising edge after release
    pads = [makeGamepad({ pressedIndices: [4, 5] })];
    controller.pollGamepads();
    const tick3 = controller.consumeTickSnapshot(aimCtx);
    expect(tick3.rollPressed).toBe(true);
    expect(tick3.blankPressed).toBe(true);

    // Propagates gamepadConnected cleanly into FloorRunSimulation HudStateSnapshot
    const sim = new FloorRunSimulation(REAL_BUNDLE, { seed: 1201 });
    sim.step(FIXED_DT, tick3);
    expect(sim.buildHudSnapshot().gamepadConnected).toBe(true);

    // Disconnect gamepad
    pads = [];
    expect(controller.pollGamepads()).toBe(false);
    const tick4 = controller.consumeTickSnapshot(aimCtx);
    sim.step(FIXED_DT, tick4);
    expect(sim.buildHudSnapshot().gamepadConnected).toBe(false);
  });
});

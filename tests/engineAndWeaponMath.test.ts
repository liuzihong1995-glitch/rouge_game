import { describe, expect, it } from "vitest";
import { FIXED_DT, FIXED_DT_MS, MAX_FRAME_DELTA_MS } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import { FixedTimestepStepper } from "../src/engine/loop.js";
import { NullRenderer } from "../src/engine/renderer/NullRenderer.js";
import { DamagePipeline } from "../src/systems/damagePipeline.js";
import { computeWeaponTransform } from "../src/systems/weaponMath.js";
import { CombatSandboxSimulation } from "../src/world/sandboxSimulation.js";

describe("FixedTimestepStepper (60Hz deterministic loop)", () => {
  it("executes deterministic 1/60s steps across uneven frame deltas", () => {
    const stepper = new FixedTimestepStepper();
    const dts: number[] = [];

    // 50ms -> 3 steps of 16.6667ms (accumulates 0ms)
    const steps1 = stepper.advance(50, (dt) => dts.push(dt));
    expect(steps1).toBe(3);
    expect(stepper.tick).toBe(3);
    for (const dt of dts) {
      expect(dt).toBeCloseTo(FIXED_DT, 6);
    }

    // 8ms -> 0 steps (accumulated), then +10ms -> 1 step (18ms total)
    expect(stepper.advance(8, (dt) => dts.push(dt))).toBe(0);
    expect(stepper.advance(10, (dt) => dts.push(dt))).toBe(1);
    expect(stepper.tick).toBe(4);
  });

  it("clamps huge lag spikes to MAX_FRAME_DELTA_MS (100ms)", () => {
    const stepper = new FixedTimestepStepper();
    const steps = stepper.advance(2500, () => {});
    const expectedMaxSteps = Math.floor((MAX_FRAME_DELTA_MS + 1e-6) / FIXED_DT_MS);
    expect(steps).toBe(expectedMaxSteps);
    expect(steps).toBe(6);
  });
});

describe("Separated 360-degree weapon rotation & muzzle coordinates", () => {
  const weapon = { muzzleOffset: { x: 10, y: -2 } };
  const mountOffset = { x: 4, y: 2 };
  const center = { x: 100, y: 100 };

  it("keeps weapon upright when aiming right (0 rad) and left (PI rad via flipY)", () => {
    const right = computeWeaponTransform(center, mountOffset, weapon, { x: 200, y: 102 });
    expect(right.flipY).toBe(false);
    expect(right.mountX).toBe(104);
    expect(right.mountY).toBe(102);
    expect(right.muzzleWorldX).toBeCloseTo(114, 3);
    expect(right.muzzleWorldY).toBeCloseTo(100, 3); // 2px above grip

    const left = computeWeaponTransform(center, mountOffset, weapon, { x: 0, y: 102 });
    expect(left.flipY).toBe(true);
    expect(left.mountX).toBe(96);
    expect(left.mountY).toBe(102);
    expect(left.muzzleWorldX).toBeCloseTo(86, 3);
    expect(left.muzzleWorldY).toBeCloseTo(100, 3); // STILL 2px above grip after flipY
  });

  it("computes accurate muzzle coordinates at +90 deg (down) and -90 deg (up)", () => {
    const down = computeWeaponTransform(center, { x: 0, y: 0 }, { muzzleOffset: { x: 12, y: 0 } }, { x: 100, y: 200 });
    expect(down.muzzleWorldX).toBeCloseTo(100, 3);
    expect(down.muzzleWorldY).toBeCloseTo(112, 3);

    const up = computeWeaponTransform(center, { x: 0, y: 0 }, { muzzleOffset: { x: 12, y: 0 } }, { x: 100, y: 0 });
    expect(up.muzzleWorldX).toBeCloseTo(100, 3);
    expect(up.muzzleWorldY).toBeCloseTo(88, 3);
  });
});

describe("DamagePipeline extensibility & headless simulation smoke", () => {
  it("supports registering custom damage modifier hooks cleanly", () => {
    const pipeline = new DamagePipeline();
    const unregister = pipeline.registerHook((ctx, acc) => {
      if (ctx.metadata?.affinityBonus === true) {
        acc.multiplier *= 1.5;
        acc.appliedModifiers.push("affinity_bonus");
      }
    });

    const boosted = pipeline.resolve({
      sourceType: "projectile",
      sourceFaction: "player",
      targetId: "enemy_0",
      targetKind: "enemy",
      baseDamage: 10,
      metadata: { affinityBonus: true },
    });
    expect(boosted.finalDamage).toBe(15);
    expect(boosted.appliedModifiers).toContain("affinity_bonus");

    unregister();
    const base = pipeline.resolve({
      sourceType: "projectile",
      sourceFaction: "player",
      targetId: "enemy_0",
      targetKind: "enemy",
      baseDamage: 10,
      metadata: { affinityBonus: true },
    });
    expect(base.finalDamage).toBe(10);
  });

  it("steps and renders CombatSandboxSimulation cleanly in Node without DOM", () => {
    const sim = new CombatSandboxSimulation({ rng: () => 0.5 });
    const renderer = new NullRenderer(sim.room.widthPx, sim.room.heightPx);
    sim.registerSprites(renderer);

    for (let i = 0; i < 30; i++) {
      sim.step(
        FIXED_DT,
        createEmptyInput({ moveX: 1, moveY: 0, aimWorldX: 350, aimWorldY: 180, fireHeld: true }),
      );
    }
    sim.render(renderer);

    expect(sim.tick).toBe(30);
    expect(renderer.spritesDrawn.length).toBeGreaterThanOrEqual(4); // player + 3 enemies
    expect(renderer.weaponsDrawn).toHaveLength(1);
    expect(renderer.projectilesDrawn.length).toBeGreaterThan(0);
  });
});

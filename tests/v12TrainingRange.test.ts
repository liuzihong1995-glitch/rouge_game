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

describe("V12-ENG-01: Sect Training Range (练功木桩靶场) — Immortal Dummy, Element Cycle, Infinite Ammo & 3s Sliding DPS", () => {
  it("enters safe training arena without mutating combat run stats, keeps dummy immortal, cycles WuXing elements with shield break, and tracks 3s sliding DPS + peak + reset", () => {
    const meta = new MetaProgressionManager({
      config: REAL_BUNDLE.metaUnlocks,
      encountersConfig: REAL_BUNDLE.encounters,
      achievementsConfig: REAL_BUNDLE.achievements,
      storage: null,
    });

    const sim = new FloorRunSimulation(REAL_BUNDLE, {
      seed: 1210,
      startInHub: true,
      metaManager: meta,
    });

    expect(meta.totalRuns).toBe(0);
    expect(sim.startTrainingRange()).toBe(true);
    expect(sim.runMode).toBe("training");
    expect(sim.gamePhase).toBe("playing");
    expect(meta.totalRuns).toBe(0); // training never increments totalRuns

    const dummy = sim.trainingDummy!;
    expect(dummy).not.toBeNull();
    expect(dummy.isImmortal).toBe(true);
    expect(dummy.alive).toBe(true);
    expect(dummy.element).toBe("none");

    // Immortal check: massive direct damage never kills dummy
    expect(dummy.takeDamage(999999)).toBe(false);
    expect(dummy.alive).toBe(true);
    expect(dummy.hp).toBe(dummy.maxHp);

    // Snapshot includes trainingDps & all unlocked weapons with infiniteAmmo = true
    const initSnap = sim.buildHudSnapshot();
    expect(initSnap.runMode).toBe("training");
    expect(initSnap.trainingDps).not.toBeNull();
    expect(initSnap.trainingDps!.dummyElement).toBe("none");
    expect(initSnap.trainingDps!.availableWeapons.length).toBeGreaterThanOrEqual(3);
    expect(initSnap.weapons.every((w) => w.infiniteAmmo)).toBe(true);

    // Cycle dummy element through none -> metal -> wood -> water -> fire -> earth -> none
    const cycleOrder = ["metal", "wood", "water", "fire", "earth", "none"] as const;
    for (const expected of cycleOrder) {
      expect(sim.cycleTrainingDummyElement()).toBe(expected);
      expect(dummy.element).toBe(expected);
      if (expected !== "none") {
        expect(dummy.maxShieldHp).toBeGreaterThan(0);
        expect(dummy.shieldHp).toBe(dummy.maxShieldHp);
        expect(dummy.shieldElement).toBe(expected);
      } else {
        expect(dummy.maxShieldHp).toBe(0);
        expect(dummy.shieldHp).toBe(0);
      }
    }

    // Set dummy to "fire" and equip water staff (`wpn_guishui_staff`) to test WuXing counter, shield break & floating text!
    expect(sim.cycleTrainingDummyElement()).toBe("metal");
    expect(sim.cycleTrainingDummyElement()).toBe("wood");
    expect(sim.cycleTrainingDummyElement()).toBe("water");
    expect(sim.cycleTrainingDummyElement()).toBe("fire");
    expect(sim.equipTrainingWeapon("wpn_guishui_staff")).toBe(true);
    expect(sim.weaponSystem.activeSlot.config.id).toBe("wpn_guishui_staff");
    expect(sim.buildHudSnapshot().weapons.find((w) => w.isActive)?.infiniteAmmo).toBe(true);

    // Fire repeatedly at the dummy until shield breaks and DPS accumulates
    let sawShieldBreakFloat = false;
    let sawCounterFloat = false;
    for (let i = 0; i < 180; i++) {
      sim.step(
        FIXED_DT,
        createEmptyInput({
          aimWorldX: dummy.x,
          aimWorldY: dummy.y,
          fireHeld: true,
          firePressed: i % 8 === 0,
          touchFireHeld: true,
        }),
      );
      const activeFloats = sim.gameFeel.floatingTexts.getActiveItems();
      if (activeFloats.some((f) => f.kind === "shield_break" && f.text === "破盾!")) {
        sawShieldBreakFloat = true;
      }
      if (activeFloats.some((f) => f.kind === "counter" && f.text.includes("克"))) {
        sawCounterFloat = true;
      }
    }

    expect(dummy.alive).toBe(true);
    expect(sawShieldBreakFloat).toBe(true);
    expect(sawCounterFloat).toBe(true);

    const dpsSnap = sim.buildHudSnapshot().trainingDps!;
    expect(dpsSnap.totalDamage).toBeGreaterThan(80);
    expect(dpsSnap.lastHitDamage).toBeGreaterThan(0);
    expect(dpsSnap.currentDps).toBeGreaterThan(0);
    expect(dpsSnap.peakDps).toBeGreaterThanOrEqual(dpsSnap.currentDps);

    // Verify infinite reserve ammo: reload even after firing multiple magazines never runs out
    const activeSlot = sim.weaponSystem.activeSlot;
    activeSlot.magazineAmmo = 0;
    activeSlot.reserveAmmo = 0;
    expect(sim.weaponSystem.tryStartReload()).toBe(true);
    for (let i = 0; i < 120; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(activeSlot.magazineAmmo).toBe(activeSlot.maxMagazineSize);

    // Verify 3-second sliding window decays currentDps smoothly to 0 while keeping peakDps & totalDamage
    for (let i = 0; i < 200; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    const decayed = sim.buildHudSnapshot().trainingDps!;
    expect(decayed.currentDps).toBe(0);
    expect(decayed.peakDps).toBeGreaterThan(0);
    expect(decayed.totalDamage).toBeGreaterThan(0);

    // Reset DPS clears all counters cleanly
    expect(sim.resetTrainingDps()).toBe(true);
    const resetSnap = sim.buildHudSnapshot().trainingDps!;
    expect(resetSnap.currentDps).toBe(0);
    expect(resetSnap.peakDps).toBe(0);
    expect(resetSnap.lastHitDamage).toBe(0);
    expect(resetSnap.totalDamage).toBe(0);

    // Renders cleanly on NullRenderer & returns to hub without settling combat rewards
    const renderer = new NullRenderer(576, 384);
    expect(() => sim.render(renderer)).not.toThrow();
    const essenceBefore = meta.daoEssence;
    expect(sim.returnToHub()).toBe(0);
    expect(sim.gamePhase).toBe("hub");
    expect(sim.runMode).toBe("standard");
    expect(meta.daoEssence).toBe(essenceBefore);
    expect(meta.totalRuns).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import { FIXED_DT } from "../src/engine/constants.js";
import { createEmptyInput } from "../src/engine/input.js";
import type { ElementReactionConfig } from "../src/engine/types/schemas.js";
import {
  ElementReactionEngine,
  createTargetElementState,
} from "../src/systems/elementReactionSystem.js";
import {
  SANDBOX_ELEMENT_REACTIONS,
  SANDBOX_ENEMIES,
  SANDBOX_PROJECTILES,
} from "../src/world/sandboxData.js";
import { CombatSandboxSimulation } from "../src/world/sandboxSimulation.js";

describe("ElementReactionEngine — WuXing counter multipliers & shield break", () => {
  const engine = new ElementReactionEngine(SANDBOX_ELEMENT_REACTIONS);

  it("evaluates all 5 standard WuXing counter pairs, reverse resisted pairs, same-element, and none", () => {
    // Standard cycle: metal->wood->earth->water->fire->metal
    const counterPairs = [
      ["metal", "wood"],
      ["wood", "earth"],
      ["earth", "water"],
      ["water", "fire"],
      ["fire", "metal"],
    ] as const;

    for (const [atk, def] of counterPairs) {
      expect(engine.resolveCounterRelation(atk, def)).toBe("counter");
      expect(engine.resolveCounterRelation(def, atk)).toBe("resisted");

      const counterDmg = engine.computeElementalDamage({
        baseDamage: 10,
        attackElement: atk,
        targetElement: def,
      });
      expect(counterDmg.bodyRelation).toBe("counter");
      expect(counterDmg.bodyMultiplier).toBeCloseTo(1.35, 5);
      expect(counterDmg.bodyDamage).toBeCloseTo(13.5, 5);

      const resistedDmg = engine.computeElementalDamage({
        baseDamage: 10,
        attackElement: def,
        targetElement: atk,
      });
      expect(resistedDmg.bodyRelation).toBe("resisted");
      expect(resistedDmg.bodyMultiplier).toBeCloseTo(0.85, 5);
      expect(resistedDmg.bodyDamage).toBeCloseTo(8.5, 5);
    }

    // Same element & neutral ("none") pairs => 1.0x
    expect(engine.resolveCounterRelation("metal", "metal")).toBe("neutral");
    expect(engine.resolveCounterRelation("metal", "fire")).toBe("resisted");
    expect(engine.resolveCounterRelation("metal", "water")).toBe("neutral");
    expect(engine.resolveCounterRelation("none", "wood")).toBe("neutral");
    expect(engine.resolveCounterRelation("fire", "none")).toBe("neutral");

    const neutralRes = engine.computeElementalDamage({
      baseDamage: 10,
      attackElement: "none",
      targetElement: "fire",
    });
    expect(neutralRes.bodyMultiplier).toBe(1);
    expect(neutralRes.bodyDamage).toBe(10);
  });

  it("is 100% data-driven from ElementReactionConfig without hardcoded multipliers", () => {
    const customConfig: ElementReactionConfig = {
      ...SANDBOX_ELEMENT_REACTIONS,
      counterMatrix: {
        metal: "fire",
        fire: "water",
        water: "earth",
        earth: "wood",
        wood: "metal",
      },
      counterMultiplier: 1.75,
      resistedMultiplier: 0.6,
      shieldBreakBonus: 3,
    };
    const customEngine = new ElementReactionEngine(customConfig);

    const res = customEngine.computeElementalDamage({
      baseDamage: 10,
      attackElement: "metal",
      targetElement: "fire",
    });
    expect(res.bodyRelation).toBe("counter");
    expect(res.bodyDamage).toBeCloseTo(17.5, 5);
  });

  it("absorbs damage on elemental shield with counter shield-break bonus and overflows proportionally to HP", () => {
    // Water vs Fire shield: counterMultiplier(1.35) * (counterBreakMultiplier(2.0) + shieldBreakBonus(0.2)) = 2.97x
    // baseDamage = 10 -> potentialShieldDmg = 29.7 against shieldHp = 20 -> breaks shield!
    // Used fraction = 20 / 29.7; remaining raw = 10 * (1 - 20/29.7) ≈ 3.26599
    // Remaining raw hits Fire body with Water (counter 1.35x) -> ~4.409 HP damage
    const res = engine.computeElementalDamage({
      baseDamage: 10,
      attackElement: "water",
      targetElement: "fire",
      attackerBonuses: { shieldBreakBonus: 0.2 },
      shield: {
        element: "fire",
        currentHp: 20,
        counterBreakMultiplier: 2,
        staggerOnBreakMs: 800,
      },
    });

    expect(res.shieldRelation).toBe("counter");
    expect(res.shieldBroken).toBe(true);
    expect(res.remainingShieldHp).toBe(0);
    expect(res.staggerOnBreakMs).toBe(800);
    expect(res.bodyDamage).toBeGreaterThan(4);
    expect(res.bodyDamage).toBeLessThan(5);
  });
});

describe("ElementReactionEngine — Element mark lifecycle & dual-element reactions", () => {
  const engine = new ElementReactionEngine(SANDBOX_ELEMENT_REACTIONS);

  it("attaches mark, refreshes/stacks on same element, and expires deterministically", () => {
    const state = createTargetElementState();

    // Attach fire mark
    const r1 = engine.processElementStatus({
      targetState: state,
      incoming: { element: "fire", durationMs: 2000, stacks: 1 },
      triggerDamage: 10,
    });
    expect(r1.action).toBe("applied");
    expect(state.activeMark).toEqual({ element: "fire", stacks: 1, remainingMs: 2000 });

    // Advance 1200ms -> 800ms remaining
    engine.tickTargetState(state, 1200);
    expect(state.activeMark?.remainingMs).toBe(800);

    // Same element refreshes duration & increments stacks
    const r2 = engine.processElementStatus({
      targetState: state,
      incoming: { element: "fire", durationMs: 2000, stacks: 1 },
      triggerDamage: 10,
    });
    expect(r2.action).toBe("refreshed");
    expect(state.activeMark).toEqual({ element: "fire", stacks: 2, remainingMs: 2000 });

    // Advance 2050ms -> mark expires cleanly
    engine.tickTargetState(state, 2050);
    expect(state.activeMark).toBeNull();
  });

  it("triggers unordered dual-element reaction, consumes mark, enforces internal cooldown, and merges reactionModifiers", () => {
    const state = createTargetElementState();

    // Attach metal mark, then hit with water -> triggers react_hanfeng (寒锋)
    engine.processElementStatus({
      targetState: state,
      incoming: { element: "metal", durationMs: 4000, stacks: 1 },
      triggerDamage: 10,
    });

    const reacted = engine.processElementStatus({
      targetState: state,
      incoming: { element: "water", durationMs: 4000, stacks: 1 },
      triggerDamage: 10,
      attackerBonuses: { reactionDamageBonus: 0.1 },
      reactionModifiers: [
        { reactionId: "react_hanfeng", damageMultiplierAdd: 0.5, areaRadiusBonusPx: 14 },
      ],
    });

    expect(reacted.action).toBe("reacted");
    expect(reacted.reaction?.reactionId).toBe("react_hanfeng");
    expect(reacted.reaction?.name).toBe("寒锋");
    // Base mult 1.5 + mod 0.5 = 2.0; 10 * 2.0 * (1 + 0.1) = 22
    expect(reacted.reaction?.reactionDamage).toBeCloseTo(22, 5);
    expect(reacted.reaction?.areaRadiusPx).toBe(50); // 36 + 14
    // Active mark MUST be consumed!
    expect(state.activeMark).toBeNull();
    // Internal cooldown active (250ms)
    expect(state.reactionCooldowns.get("react_hanfeng")).toBe(250);

    // Immediately re-applying metal + water during cooldown must NOT re-trigger reaction
    engine.processElementStatus({
      targetState: state,
      incoming: { element: "metal", durationMs: 4000, stacks: 1 },
      triggerDamage: 10,
    });
    const blocked = engine.processElementStatus({
      targetState: state,
      incoming: { element: "water", durationMs: 4000, stacks: 1 },
      triggerDamage: 10,
    });
    expect(blocked.action).toBe("replaced_on_cooldown");
    expect(blocked.reaction).toBeNull();
    // Old mark replaced by incoming element so combo doesn't stall
    expect(state.activeMark?.element).toBe("water");

    // Advance past 250ms cooldown -> water + metal now triggers react_hanfeng in reverse order!
    engine.tickTargetState(state, 300);
    const reverseReacted = engine.processElementStatus({
      targetState: state,
      incoming: { element: "metal", durationMs: 4000, stacks: 1 },
      triggerDamage: 10,
    });
    expect(reverseReacted.action).toBe("reacted");
    expect(reverseReacted.reaction?.reactionId).toBe("react_hanfeng");
  });

  it("executes deterministic dot_burn (焚林), slow_pierce (寒锋), lava_zone (熔岩), and knockback_armor (镇岳) in CombatSandboxSimulation", () => {
    const sim = new CombatSandboxSimulation({ rng: () => 0.5 });
    sim.enemySystem.clear();

    const woodCfg = SANDBOX_ENEMIES.find((e) => e.id === "enemy_wood_puppet")!;
    const target = sim.enemySystem.spawn("target_1", {
      ...woodCfg,
      stats: { ...woodCfg.stats, maxHp: 200, moveSpeedPxPerSec: 0 },
    }, 240, 180);

    // Pre-mark target with wood, then shoot with Fire (proj_player_lihuo) -> triggers 焚林 dot_burn!
    target.elementState.activeMark = { element: "wood", stacks: 1, remainingMs: 4000 };
    const fireProj = SANDBOX_PROJECTILES.find((p) => p.id === "proj_player_lihuo")!;
    sim.projectilePool.acquire({
      config: fireProj,
      ownerId: "player",
      x: target.x - 4,
      y: target.y,
      angleRad: 0,
    });

    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.reactionEvents.some((e) => e.reactionId === "react_fenlin")).toBe(true);
    expect(target.elementState.activeDots.length).toBeGreaterThan(0);

    // Advance 600ms (> 500ms tickIntervalMs) -> burn DoT ticks deterministically
    const hpAfterTrigger = target.hp;
    for (let i = 0; i < 40; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(target.hp).toBeLessThan(hpAfterTrigger);

    // Test Fire + Earth -> 熔岩 lava_zone creation & deterministic hazard damage
    target.elementState.activeMark = { element: "earth", stacks: 1, remainingMs: 4000 };
    sim.projectilePool.acquire({
      config: fireProj,
      ownerId: "player",
      x: target.x - 4,
      y: target.y,
      angleRad: 0,
    });
    sim.step(FIXED_DT, createEmptyInput());
    expect(sim.reactionEvents.some((e) => e.reactionId === "react_rongyan")).toBe(true);
    expect(sim.activeHazardZones.length).toBe(1);

    // Test Metal + Earth -> 镇岳 knockback_armor grants +1 armor to player!
    const armorBefore = sim.player.armor;
    target.elementState.activeMark = { element: "earth", stacks: 1, remainingMs: 4000 };
    const metalProj = SANDBOX_PROJECTILES.find((p) => p.id === "proj_player_qingfeng")!;
    sim.projectilePool.acquire({
      config: metalProj,
      ownerId: "player",
      x: target.x - 4,
      y: target.y,
      angleRad: 0,
    });
    // Step a few ticks in case hitstop is active from prior reaction
    for (let i = 0; i < 5; i++) {
      sim.step(FIXED_DT, createEmptyInput());
    }
    expect(sim.reactionEvents.some((e) => e.reactionId === "react_zhenyue")).toBe(true);
    expect(sim.player.armor).toBe(armorBefore + 1);
  });
});

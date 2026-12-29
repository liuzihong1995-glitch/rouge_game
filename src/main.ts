import {
  XianxiaAudioEngine,
  readPersistedMetaPrefs,
  writePersistedMetaPref,
  type BgmTrackId,
} from "./engine/audio.js";
import { loadGameDataFromFetch, normalizeBaseUrl } from "./engine/dataLoader.js";
import { BrowserInputManager, resolveTouchLayoutFromEnv } from "./engine/input.js";
import { GameLoop } from "./engine/loop.js";
import { MetaProgressionManager } from "./engine/metaProgression.js";
import { Canvas2DRenderer } from "./engine/renderer/Canvas2DRenderer.js";
import {
  mountGameUi,
  type HudStateSnapshot,
  type RunMode,
  type TouchActionKind,
  type TouchVector,
} from "./ui/index.js";
import { FloorRunSimulation } from "./world/floorSimulation.js";

const LOGICAL_WIDTH = 576;
const LOGICAL_HEIGHT = 384;

function getViewportDimensions(): { width: number; height: number } {
  const vv = window.visualViewport;
  const width = Math.max(1, vv ? vv.width : window.innerWidth);
  const height = Math.max(1, vv ? vv.height : window.innerHeight);
  return { width, height };
}

function fitCanvasResponsive(
  canvas: HTMLCanvasElement,
  renderer: Canvas2DRenderer,
  logicalWidth: number,
  logicalHeight: number,
  isTouchLayout: boolean,
): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setLogicalViewport(logicalWidth, logicalHeight, dpr);

  const { width: vw, height: vh } = getViewportDimensions();
  if (isTouchLayout) {
    // Edge-to-edge aspect-preserving landscape fill on mobile/touch viewports
    const scale = Math.min(vw / logicalWidth, vh / logicalHeight);
    canvas.style.width = `${Math.max(1, Math.floor(logicalWidth * scale))}px`;
    canvas.style.height = `${Math.max(1, Math.floor(logicalHeight * scale))}px`;
    return;
  }

  const maxW = Math.max(1, vw - 24);
  const maxH = Math.max(1, vh - 24);
  const rawScale = Math.min(maxW / logicalWidth, maxH / logicalHeight);
  // Prefer integer scale >= 1 on desktop for sharpest 24x24 pixel presentation
  const crispScale = rawScale >= 1 ? Math.floor(rawScale) : Math.min(vw / logicalWidth, vh / logicalHeight);
  canvas.style.width = `${Math.max(1, Math.round(logicalWidth * crispScale))}px`;
  canvas.style.height = `${Math.max(1, Math.round(logicalHeight * crispScale))}px`;
}

function parseUrlParams(): {
  seed: number | string;
  allWeapons: boolean;
  debug: boolean;
  skipHub: boolean;
  floorNumber: number;
  startExp: number;
  runMode: RunMode;
  debugForge: boolean;
  debugEncounter: boolean;
} {
  const params = new URLSearchParams(window.location.search);
  const seedParam = params.get("seed");
  let seed: number | string = Date.now() & 0x7fffffff;
  if (seedParam && seedParam.trim().length > 0) {
    const numeric = Number(seedParam);
    seed = Number.isFinite(numeric) ? numeric : seedParam.trim();
  }
  const rawFloor = Number.parseInt(params.get("floor") ?? "1", 10);
  const floorNumber = Number.isFinite(rawFloor) && rawFloor >= 1 ? rawFloor : 1;
  const rawExp = Number.parseInt(params.get("exp") ?? "0", 10);
  const startExp = Number.isFinite(rawExp) && rawExp > 0 ? rawExp : 0;
  const rawMode = params.get("mode")?.trim().toLowerCase();
  const runMode: RunMode =
    rawMode === "endless" || rawMode === "daily" || rawMode === "training"
      ? rawMode
      : "standard";
  return {
    seed,
    allWeapons: params.get("allWeapons") === "1",
    debug: params.get("debug") === "1",
    skipHub: params.get("skipHub") === "1",
    floorNumber,
    startExp,
    runMode,
    debugForge: params.get("forge") === "1",
    debugEncounter: params.get("encounter") === "1",
  };
}

function resolveBgmForSimulation(simulation: FloorRunSimulation): BgmTrackId {
  if (simulation.gamePhase === "hub") {
    return "hub";
  }
  if (simulation.gamePhase !== "playing") {
    return "none";
  }
  if (simulation.currentRoom.node.roomType === "boss" && !simulation.currentRoom.cleared) {
    return "boss";
  }
  return "dungeon";
}

async function bootstrap(): Promise<void> {
  const canvas = document.getElementById("game-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Missing #game-canvas element");
  }

  const uiRoot = document.getElementById("ui-root");
  if (!(uiRoot instanceof HTMLElement)) {
    throw new Error("Missing #ui-root element");
  }

  const touchDetection = resolveTouchLayoutFromEnv({
    search: window.location.search,
    maxTouchPoints: typeof navigator !== "undefined" ? navigator.maxTouchPoints : 0,
    coarsePointer:
      typeof window.matchMedia === "function"
        ? window.matchMedia("(pointer: coarse)").matches
        : false,
  });

  let isTouchLayout = touchDetection.isTouchLayout;
  const persistedPrefs = readPersistedMetaPrefs();
  const initialAutoAim = isTouchLayout
    ? typeof persistedPrefs.autoAimEnabled === "boolean"
      ? persistedPrefs.autoAimEnabled
      : true
    : false;

  const audio = new XianxiaAudioEngine();

  const applyTouchLayoutClass = () => {
    document.documentElement.classList.toggle("is-touch-layout", isTouchLayout);
  };
  applyTouchLayoutClass();

  const baseUrl = normalizeBaseUrl(import.meta.env.BASE_URL);
  const bundle = await loadGameDataFromFetch({ baseUrl });
  if (bundle.warnings.length > 0) {
    for (const warning of bundle.warnings) {
      console.warn(warning);
    }
  }

  const urlOpts = parseUrlParams();
  const startingWeaponIds = urlOpts.allWeapons
    ? ["wpn_qingfeng_sword", "wpn_lihuo_fan", "wpn_guishui_staff"]
    : undefined;

  const metaManager = new MetaProgressionManager({
    config: bundle.metaUnlocks,
    encountersConfig: bundle.encounters,
    achievementsConfig: bundle.achievements,
  });

  const simulation = new FloorRunSimulation(bundle, {
    seed: urlOpts.seed,
    floorNumber: urlOpts.floorNumber,
    runMode: urlOpts.runMode,
    debugForgeInStartRoom: urlOpts.debugForge,
    debugEncounterInStartRoom: urlOpts.debugEncounter,
    viewportWidthPx: LOGICAL_WIDTH,
    viewportHeightPx: LOGICAL_HEIGHT,
    startingWeaponIds,
    debugOverlayEnabled: urlOpts.debug,
    isTouchLayout,
    autoAimEnabled: initialAutoAim,
    audioMuted: audio.isMuted,
    startInHub: !urlOpts.skipHub,
    metaManager,
  });

  if (urlOpts.skipHub && urlOpts.startExp > 0) {
    simulation.grantCultivationExp(urlOpts.startExp);
  }
  if (urlOpts.debugForge && simulation.coins < 150) {
    simulation.coins = 150;
  }

  const renderer = new Canvas2DRenderer(canvas, {
    assetBasePath: `${baseUrl}assets/`,
    enableImageLoading: true,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
  });
  simulation.registerSprites(renderer);

  const onResize = () => {
    fitCanvasResponsive(canvas, renderer, LOGICAL_WIDTH, LOGICAL_HEIGHT, isTouchLayout);
  };
  onResize();
  window.addEventListener("resize", onResize);
  window.addEventListener("orientationchange", onResize);
  window.visualViewport?.addEventListener("resize", onResize);

  const input = new BrowserInputManager(
    canvas,
    (cx, cy) => renderer.screenToWorld(cx, cy),
    {
      getLogicalSize: () => renderer.getViewportSize(),
      initialIsTouchLayout: isTouchLayout,
      initialAutoAimEnabled: initialAutoAim,
    },
  );

  // Runtime first-touch detection automatically activates touch layout unless explicitly locked via ?touch=0
  const onRuntimeFirstTouch = (e: PointerEvent | TouchEvent) => {
    if (touchDetection.forced || isTouchLayout) {
      return;
    }
    if ("pointerType" in e && e.pointerType !== "touch") {
      return;
    }
    isTouchLayout = true;
    applyTouchLayoutClass();
    simulation.setTouchLayout(true);
    input.setTouchLayout(true);
    const nextAutoAim =
      typeof persistedPrefs.autoAimEnabled === "boolean" ? persistedPrefs.autoAimEnabled : true;
    simulation.setAutoAimEnabled(nextAutoAim);
    input.setAutoAimEnabled(nextAutoAim);
    onResize();
  };

  if (!touchDetection.forced && !isTouchLayout) {
    window.addEventListener("pointerdown", onRuntimeFirstTouch, { passive: true });
    window.addEventListener("touchstart", onRuntimeFirstTouch, { passive: true, once: true });
  }

  const pushSnapshot = (): HudStateSnapshot => {
    const snap = simulation.buildHudSnapshot();
    ui.update(snap);
    return snap;
  };

  const ui = mountGameUi(uiRoot, {
    onResume: () => {
      audio.unlock();
      audio.playSfx("sfx_ui_click");
      simulation.setPaused(false);
    },
    onRestart: () => {
      audio.unlock();
      audio.playSfx("sfx_ui_click");
      input.clearAllHeld();
      const nextSeed = (Date.now() ^ (simulation.seed * 2654435761)) >>> 0;
      simulation.restartRun(nextSeed);
      audio.setBgmTrack(resolveBgmForSimulation(simulation));
      pushSnapshot();
    },
    onSelectCharacter: (characterId: string) => {
      audio.unlock();
      if (simulation.selectHubCharacter(characterId)) {
        audio.playSfx("sfx_ui_click");
      }
      pushSnapshot();
    },
    onStartRun: () => {
      audio.unlock();
      audio.playSfx("sfx_ui_click");
      input.clearAllHeld();
      const nextSeed = (Date.now() ^ (simulation.seed * 2654435761)) >>> 0;
      simulation.startRunFromHub(nextSeed);
      audio.setBgmTrack(resolveBgmForSimulation(simulation));
      pushSnapshot();
    },
    onPurchaseMetaUnlock: (unlockId: string) => {
      audio.unlock();
      if (simulation.purchaseMetaUnlock(unlockId)) {
        audio.playSfx("sfx_chest_open");
      } else {
        audio.playSfx("sfx_ui_click");
      }
      pushSnapshot();
    },
    onReturnToHub: () => {
      audio.unlock();
      audio.playSfx("sfx_ui_click");
      input.clearAllHeld();
      simulation.returnToHub();
      audio.setBgmTrack(resolveBgmForSimulation(simulation));
      pushSnapshot();
    },
    onSelectWeapon: (slotIndex: number) => {
      audio.unlock();
      simulation.selectWeaponSlot(slotIndex);
    },
    onTogglePause: () => {
      audio.unlock();
      audio.playSfx("sfx_ui_click");
      simulation.togglePause();
    },
    onTouchMove: (vec: TouchVector) => {
      audio.unlock();
      input.setTouchMove(vec);
    },
    onTouchAim: (vec: TouchVector, firing: boolean) => {
      audio.unlock();
      input.setTouchAim(vec, firing);
    },
    onTouchAction: (action: TouchActionKind) => {
      audio.unlock();
      input.triggerTouchAction(action);
    },
    onToggleAutoAim: () => {
      audio.unlock();
      const next = simulation.toggleAutoAim();
      input.setAutoAimEnabled(next);
      metaManager.setAutoAimEnabled(next);
      writePersistedMetaPref({ autoAimEnabled: next });
      pushSnapshot();
    },
    onToggleMute: () => {
      audio.unlock();
      const muted = audio.toggleMute();
      simulation.setAudioMuted(muted);
      metaManager.setAudioMuted(muted);
      if (!muted) {
        audio.playSfx("sfx_ui_click");
      }
      pushSnapshot();
    },
    onSelectBreakthroughArt: (artId: string) => {
      audio.unlock();
      if (simulation.selectBreakthroughArt(artId)) {
        input.clearAllHeld();
        for (const ev of simulation.drainAudioEvents()) {
          audio.handleSimulationEvent(ev);
        }
        audio.setBgmTrack(resolveBgmForSimulation(simulation));
      }
      pushSnapshot();
    },
    onSelectRunMode: (mode: RunMode) => {
      audio.unlock();
      if (simulation.selectRunMode(mode)) {
        audio.playSfx("sfx_ui_click");
      }
      pushSnapshot();
    },
    onForgeSelectOption: (optionId: string) => {
      audio.unlock();
      if (simulation.selectForgeOption(optionId)) {
        for (const ev of simulation.drainAudioEvents()) {
          audio.handleSimulationEvent(ev);
        }
      } else {
        audio.playSfx("sfx_ui_click");
      }
      pushSnapshot();
    },
    onForgeReroll: () => {
      audio.unlock();
      if (simulation.rerollForgeOptions()) {
        for (const ev of simulation.drainAudioEvents()) {
          audio.handleSimulationEvent(ev);
        }
      } else {
        audio.playSfx("sfx_ui_click");
      }
      pushSnapshot();
    },
    onForgeClose: () => {
      audio.unlock();
      if (simulation.closeForgeWorkshop()) {
        input.clearAllHeld();
        audio.playSfx("sfx_ui_click");
        audio.setBgmTrack(resolveBgmForSimulation(simulation));
      }
      pushSnapshot();
    },
    onEncounterSelectChoice: (choiceId: string) => {
      audio.unlock();
      if (simulation.selectEncounterChoice(choiceId)) {
        for (const ev of simulation.drainAudioEvents()) {
          audio.handleSimulationEvent(ev);
        }
      } else {
        audio.playSfx("sfx_ui_click");
      }
      pushSnapshot();
    },
    onEncounterClose: () => {
      audio.unlock();
      if (simulation.closeEncounter()) {
        input.clearAllHeld();
        for (const ev of simulation.drainAudioEvents()) {
          audio.handleSimulationEvent(ev);
        }
        audio.setBgmTrack(resolveBgmForSimulation(simulation));
      }
      pushSnapshot();
    },
    onSelectNpcBlessing: (blessingId: string | null) => {
      audio.unlock();
      if (simulation.selectNpcBlessing(blessingId)) {
        audio.playSfx("sfx_ui_click");
      }
      pushSnapshot();
    },
    onClaimAchievement: (achievementId: string) => {
      audio.unlock();
      if (simulation.claimAchievement(achievementId)) {
        for (const ev of simulation.drainAudioEvents()) {
          audio.handleSimulationEvent(ev);
        }
      } else {
        audio.playSfx("sfx_ui_click");
      }
      pushSnapshot();
    },
    onStartTraining: () => {
      audio.unlock();
      audio.playSfx("sfx_ui_click");
      input.clearAllHeld();
      simulation.startTrainingRange();
      audio.setBgmTrack(resolveBgmForSimulation(simulation));
      pushSnapshot();
    },
    onTrainingResetDps: () => {
      audio.unlock();
      if (simulation.resetTrainingDps()) {
        audio.playSfx("sfx_ui_click");
      }
      pushSnapshot();
    },
    onTrainingCycleDummyElement: () => {
      audio.unlock();
      if (simulation.cycleTrainingDummyElement() !== null) {
        audio.playSfx("sfx_ui_click");
      }
      pushSnapshot();
    },
    onTrainingEquipWeapon: (weaponId: string) => {
      audio.unlock();
      if (simulation.equipTrainingWeapon(weaponId)) {
        for (const ev of simulation.drainAudioEvents()) {
          audio.handleSimulationEvent(ev);
        }
      }
      pushSnapshot();
    },
  });

  audio.setBgmTrack(resolveBgmForSimulation(simulation));
  pushSnapshot();

  let prevPhase = simulation.gamePhase;
  const loop = new GameLoop({
    onFixedUpdate(dtSec) {
      const nearestEnemy = simulation.findNearestAliveEnemy();
      const snapshot = input.consumeTickSnapshot({
        playerX: simulation.player.x,
        playerY: simulation.player.y,
        playerFacingAngleRad: simulation.player.facingAngleRad,
        nearestEnemyPos: nearestEnemy ? { x: nearestEnemy.x, y: nearestEnemy.y } : null,
        isTouchLayout: simulation.isTouchLayout,
        autoAimEnabled: simulation.autoAimEnabled,
      });
      simulation.setGamepadConnected(input.gamepadConnected);
      simulation.step(dtSec, snapshot);
      if (
        (simulation.gamePhase === "breakthrough" && prevPhase !== "breakthrough") ||
        (simulation.gamePhase === "forge" && prevPhase !== "forge") ||
        (simulation.gamePhase === "encounter" && prevPhase !== "encounter")
      ) {
        input.clearAllHeld();
      }
      prevPhase = simulation.gamePhase;

      const audioEvents = simulation.drainAudioEvents();
      for (const ev of audioEvents) {
        audio.handleSimulationEvent(ev);
      }
      audio.setBgmTrack(resolveBgmForSimulation(simulation));
    },
    onRender() {
      simulation.render(renderer);
      pushSnapshot();
    },
  });

  loop.start();

  window.addEventListener("beforeunload", () => {
    loop.stop();
    input.dispose();
    audio.dispose();
    ui.unmount();
    window.removeEventListener("resize", onResize);
    window.removeEventListener("orientationchange", onResize);
    window.visualViewport?.removeEventListener("resize", onResize);
    window.removeEventListener("pointerdown", onRuntimeFirstTouch);
    window.removeEventListener("touchstart", onRuntimeFirstTouch);
  });
}

void bootstrap();

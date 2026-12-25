import { loadGameDataFromFetch, normalizeBaseUrl } from "./engine/dataLoader.js";
import { BrowserInputManager } from "./engine/input.js";
import { GameLoop } from "./engine/loop.js";
import { Canvas2DRenderer } from "./engine/renderer/Canvas2DRenderer.js";
import { mountGameUi, type HudStateSnapshot } from "./ui/index.js";
import { FloorRunSimulation } from "./world/floorSimulation.js";

const LOGICAL_WIDTH = 576;
const LOGICAL_HEIGHT = 384;

function fitCanvasPixelCrisp(
  canvas: HTMLCanvasElement,
  logicalWidth: number,
  logicalHeight: number,
): void {
  const maxW = Math.max(logicalWidth, window.innerWidth - 28);
  const maxH = Math.max(logicalHeight, window.innerHeight - 28);
  const scale = Math.min(maxW / logicalWidth, maxH / logicalHeight);
  // Prefer integer scale when >= 1 for sharpest 24x24 pixel presentation
  const crispScale = scale >= 1 ? Math.floor(scale) : scale;
  canvas.style.width = `${Math.round(logicalWidth * crispScale)}px`;
  canvas.style.height = `${Math.round(logicalHeight * crispScale)}px`;
}

function parseUrlParams(): {
  seed: number | string;
  allWeapons: boolean;
  debug: boolean;
} {
  const params = new URLSearchParams(window.location.search);
  const seedParam = params.get("seed");
  let seed: number | string = Date.now() & 0x7fffffff;
  if (seedParam && seedParam.trim().length > 0) {
    const numeric = Number(seedParam);
    seed = Number.isFinite(numeric) ? numeric : seedParam.trim();
  }
  return {
    seed,
    allWeapons: params.get("allWeapons") === "1",
    debug: params.get("debug") === "1",
  };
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

  canvas.width = LOGICAL_WIDTH;
  canvas.height = LOGICAL_HEIGHT;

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

  const simulation = new FloorRunSimulation(bundle, {
    seed: urlOpts.seed,
    viewportWidthPx: LOGICAL_WIDTH,
    viewportHeightPx: LOGICAL_HEIGHT,
    startingWeaponIds,
    debugOverlayEnabled: urlOpts.debug,
  });

  const renderer = new Canvas2DRenderer(canvas, {
    assetBasePath: `${baseUrl}assets/`,
    enableImageLoading: true,
  });
  simulation.registerSprites(renderer);

  const onResize = () => fitCanvasPixelCrisp(canvas, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  onResize();
  window.addEventListener("resize", onResize);

  const input = new BrowserInputManager(canvas, (cx, cy) =>
    renderer.screenToWorld(cx, cy),
  );

  const ui = mountGameUi(uiRoot, {
    onResume: () => {
      simulation.setPaused(false);
    },
    onRestart: () => {
      const nextSeed = (Date.now() ^ (simulation.seed * 2654435761)) >>> 0;
      simulation.restartRun(nextSeed);
      ui.update(simulation.buildHudSnapshot());
    },
    onSelectWeapon: (slotIndex: number) => {
      simulation.selectWeaponSlot(slotIndex);
    },
    onTogglePause: () => {
      simulation.togglePause();
    },
  });

  const pushSnapshot = (): HudStateSnapshot => {
    const snap = simulation.buildHudSnapshot();
    ui.update(snap);
    return snap;
  };

  pushSnapshot();

  const loop = new GameLoop({
    onFixedUpdate(dtSec) {
      const snapshot = input.consumeTickSnapshot();
      simulation.step(dtSec, snapshot);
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
    ui.unmount();
    window.removeEventListener("resize", onResize);
  });
}

void bootstrap();

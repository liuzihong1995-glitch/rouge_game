import { BrowserInputManager } from "./engine/input.js";
import { GameLoop } from "./engine/loop.js";
import { Canvas2DRenderer } from "./engine/renderer/Canvas2DRenderer.js";
import { CombatSandboxSimulation } from "./world/sandboxSimulation.js";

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

function bootstrap(): void {
  const canvas = document.getElementById("game-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Missing #game-canvas element");
  }

  const simulation = new CombatSandboxSimulation();
  canvas.width = simulation.room.widthPx;
  canvas.height = simulation.room.heightPx;

  const renderer = new Canvas2DRenderer(canvas, {
    assetBasePath: "/assets/",
    enableImageLoading: true,
  });
  simulation.registerSprites(renderer);

  const onResize = () =>
    fitCanvasPixelCrisp(canvas, simulation.room.widthPx, simulation.room.heightPx);
  onResize();
  window.addEventListener("resize", onResize);

  const input = new BrowserInputManager(canvas, (cx, cy) =>
    renderer.screenToWorld(cx, cy),
  );

  const loop = new GameLoop({
    onFixedUpdate(dtSec) {
      const snapshot = input.consumeTickSnapshot();
      simulation.step(dtSec, snapshot);
    },
    onRender() {
      simulation.render(renderer);
    },
  });

  loop.start();
}

bootstrap();

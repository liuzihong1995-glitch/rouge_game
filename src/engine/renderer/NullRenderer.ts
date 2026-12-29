import type { FloorTilePalette, SpriteManifestConfig } from "../types/schemas.js";
import type {
  CameraTransform,
  CircleDrawCommand,
  IRenderer,
  LineDrawCommand,
  ProjectileDrawCommand,
  RectDrawCommand,
  RingDrawCommand,
  SpriteDrawCommand,
  TextDrawCommand,
  WeaponDrawCommand,
  WorldTextDrawCommand,
} from "./IRenderer.js";

/**
 * Headless no-op renderer for Node/Vitest environments that records call counts
 * and draw commands for inspection without requiring DOM or Canvas2D.
 */
export class NullRenderer implements IRenderer {
  public readonly manifests = new Map<string, SpriteManifestConfig>();
  public readonly spritesDrawn: SpriteDrawCommand[] = [];
  public readonly weaponsDrawn: WeaponDrawCommand[] = [];
  public readonly projectilesDrawn: ProjectileDrawCommand[] = [];
  public readonly ringsDrawn: RingDrawCommand[] = [];
  public readonly linesDrawn: LineDrawCommand[] = [];
  public readonly worldTextsDrawn: WorldTextDrawCommand[] = [];
  public lastFloorPalette: FloorTilePalette | null = null;
  public lastClearColor = "";

  private readonly width: number;
  private readonly height: number;

  constructor(width = 576, height = 384) {
    this.width = width;
    this.height = height;
  }

  public registerSpriteManifest(manifest: SpriteManifestConfig): void {
    this.manifests.set(manifest.id, manifest);
  }

  public setFloorTilePalette(palette: FloorTilePalette | null): void {
    this.lastFloorPalette = palette ? { ...palette } : null;
  }

  public getViewportSize(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }

  public beginFrame(clearColor: string, _camera: CameraTransform): void {
    this.lastClearColor = clearColor;
    this.spritesDrawn.length = 0;
    this.weaponsDrawn.length = 0;
    this.projectilesDrawn.length = 0;
    this.ringsDrawn.length = 0;
    this.linesDrawn.length = 0;
    this.worldTextsDrawn.length = 0;
  }

  public drawRect(_cmd: RectDrawCommand): void {}
  public drawCircle(_cmd: CircleDrawCommand): void {}

  public drawRing(cmd: RingDrawCommand): void {
    this.ringsDrawn.push(cmd);
  }

  public drawLine(cmd: LineDrawCommand): void {
    this.linesDrawn.push(cmd);
  }

  public drawSprite(cmd: SpriteDrawCommand): void {
    this.spritesDrawn.push(cmd);
  }

  public drawWeapon(cmd: WeaponDrawCommand): void {
    this.weaponsDrawn.push(cmd);
  }

  public drawProjectile(cmd: ProjectileDrawCommand): void {
    this.projectilesDrawn.push(cmd);
  }

  public drawWorldText(cmd: WorldTextDrawCommand): void {
    this.worldTextsDrawn.push(cmd);
  }

  public beginScreenSpace(): void {}
  public drawScreenRect(_cmd: RectDrawCommand): void {}
  public drawScreenText(_cmd: TextDrawCommand): void {}
  public endFrame(): void {}
}

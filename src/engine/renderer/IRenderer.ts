import type {
  ElementType,
  FallbackShape,
  FloorTilePalette,
  ProjectileFaction,
  SpriteManifestConfig,
  WeaponConfig,
} from "../types/schemas.js";

export interface CameraTransform {
  x: number;
  y: number;
  shakeX: number;
  shakeY: number;
  zoom: number;
}

export interface RectDrawCommand {
  x: number;
  y: number;
  width: number;
  height: number;
  fillColor?: string;
  strokeColor?: string;
  lineWidth?: number;
  alpha?: number;
}

export interface CircleDrawCommand {
  x: number;
  y: number;
  radius: number;
  fillColor?: string;
  strokeColor?: string;
  lineWidth?: number;
  alpha?: number;
}

export interface RingDrawCommand {
  x: number;
  y: number;
  radius: number;
  strokeColor: string;
  lineWidth: number;
  alpha?: number;
}

export interface LineDrawCommand {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  lineWidth?: number;
  dashed?: boolean;
  alpha?: number;
}

export interface TextDrawCommand {
  x: number;
  y: number;
  text: string;
  color: string;
  font?: string;
  align?: "left" | "center" | "right";
  alpha?: number;
}

export interface WorldTextDrawCommand {
  x: number;
  y: number;
  text: string;
  color: string;
  outlineColor?: string;
  font?: string;
  scale?: number;
  align?: "left" | "center" | "right";
  alpha?: number;
}

export interface SpriteDrawCommand {
  spriteId: string;
  animation?: string;
  frameIndex?: number;
  /** World-space center / anchor coordinates */
  x: number;
  y: number;
  rotationRad?: number;
  scale?: number;
  flipX?: boolean;
  flipY?: boolean;
  alpha?: number;
  flashWhite?: boolean;
  /** Optional directional indicator angle for fallback geometry readability */
  facingAngleRad?: number;
  outlineOverride?: string;
  fallbackOverride?: {
    shape?: FallbackShape;
    fillColor?: string;
    outlineColor?: string;
    widthPx?: number;
    heightPx?: number;
  };
}

export interface WeaponDrawCommand {
  /** World-space hand mount (pivot) position */
  mountX: number;
  mountY: number;
  rotationRad: number;
  flipY: boolean;
  recoilKickPx: number;
  weapon: WeaponConfig;
  animation?: string;
  frameIndex?: number;
  alpha?: number;
  flashWhite?: boolean;
}

export interface ProjectileDrawCommand {
  x: number;
  y: number;
  radiusPx: number;
  faction: ProjectileFaction;
  element: ElementType;
  coreColor: string;
  outlineColor: string;
  spriteId?: string | null;
  rotationRad?: number;
  frameIndex?: number;
  alpha?: number;
}

/**
 * Backend-agnostic renderer abstraction (Canvas 2D today, PixiJS-ready tomorrow).
 * Simulation systems emit pure-data draw commands and never depend on Canvas2D or DOM APIs.
 */
export interface IRenderer {
  registerSpriteManifest(manifest: SpriteManifestConfig): void;
  setFloorTilePalette?(palette: FloorTilePalette | null): void;
  getViewportSize(): { width: number; height: number };
  beginFrame(clearColor: string, camera: CameraTransform): void;
  drawRect(cmd: RectDrawCommand): void;
  drawCircle(cmd: CircleDrawCommand): void;
  drawRing(cmd: RingDrawCommand): void;
  drawLine(cmd: LineDrawCommand): void;
  drawSprite(cmd: SpriteDrawCommand): void;
  drawWeapon(cmd: WeaponDrawCommand): void;
  drawProjectile(cmd: ProjectileDrawCommand): void;
  drawWorldText?(cmd: WorldTextDrawCommand): void;
  beginScreenSpace(): void;
  drawScreenRect(cmd: RectDrawCommand): void;
  drawScreenText(cmd: TextDrawCommand): void;
  endFrame(): void;
}

import { PALETTE, TILE_SIZE, WUXING_PALETTE } from "../constants.js";
import type {
  FallbackShape,
  FloorTilePalette,
  SpriteAnimationSpec,
  SpriteManifestConfig,
} from "../types/schemas.js";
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
import { SpriteRegistry } from "./SpriteRegistry.js";

/**
 * Pixel-crisp HTML5 Canvas 2D implementation of IRenderer (v1.1 WuXing Xianxia).
 * - Forces `imageSmoothingEnabled = false` every frame
 * - Rounds coordinates to integer pixels to eliminate subpixel jitter
 * - Uses an isolated offscreen canvas (`source-atop`) for PNG `flashWhite`
 *   so transparent sprite backgrounds are never painted white
 * - Renders real PNG sprites (characters, weapons, projectiles, enemies, Boss,
 *   tiles, props, reaction VFX) and seamlessly falls back to 24x24 WuXing geometry.
 */
export class Canvas2DRenderer implements IRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sprites: SpriteRegistry;
  private flashCanvas: HTMLCanvasElement | null = null;
  private flashCtx: CanvasRenderingContext2D | null = null;
  private camera: CameraTransform = { x: 0, y: 0, shakeX: 0, shakeY: 0, zoom: 1 };
  private inWorldSpace = false;
  private logicalWidth: number;
  private logicalHeight: number;
  private dpr = 1;
  private activeFloorPalette: FloorTilePalette | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    options?: { assetBasePath?: string; enableImageLoading?: boolean; dpr?: number },
  ) {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Failed to acquire 2D rendering context");
    }
    this.canvas = canvas;
    this.ctx = ctx;
    this.logicalWidth = Math.max(1, canvas.width || 576);
    this.logicalHeight = Math.max(1, canvas.height || 384);
    this.dpr = Math.max(1, Math.min(2, options?.dpr ?? 1));
    this.ctx.imageSmoothingEnabled = false;
    this.sprites = new SpriteRegistry(options);
  }

  /**
   * Configures the logical pixel viewport (e.g. 576x384) and clamps backing-store DPR to [1, 2]
   * for crisp pixel rendering and steady 60fps on high-DPI mobile screens.
   */
  public setLogicalViewport(logicalWidth: number, logicalHeight: number, rawDpr = 1): void {
    const clampedDpr = Math.max(1, Math.min(2, Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1));
    this.logicalWidth = Math.max(1, Math.round(logicalWidth));
    this.logicalHeight = Math.max(1, Math.round(logicalHeight));
    this.dpr = clampedDpr;

    const targetW = Math.round(this.logicalWidth * clampedDpr);
    const targetH = Math.round(this.logicalHeight * clampedDpr);
    if (this.canvas.width !== targetW) {
      this.canvas.width = targetW;
    }
    if (this.canvas.height !== targetH) {
      this.canvas.height = targetH;
    }
    this.ctx.imageSmoothingEnabled = false;
  }

  public getDpr(): number {
    return this.dpr;
  }

  public registerSpriteManifest(manifest: SpriteManifestConfig): void {
    this.sprites.register(manifest, true);
  }

  public getSpriteRegistry(): SpriteRegistry {
    return this.sprites;
  }

  /**
   * Configures the active floor's ecological tile palette for crisp pixel-art fallback rendering
   * when floor-specific tile sprite PNGs are not yet loaded.
   */
  public setFloorTilePalette(palette: FloorTilePalette | null): void {
    this.activeFloorPalette = palette ? { ...palette } : null;
  }

  public getFloorTilePalette(): Readonly<FloorTilePalette> | null {
    return this.activeFloorPalette;
  }

  public getViewportSize(): { width: number; height: number } {
    return { width: this.logicalWidth, height: this.logicalHeight };
  }

  public screenToWorld(canvasX: number, canvasY: number): { x: number; y: number } {
    const zoom = this.camera.zoom || 1;
    return {
      x: canvasX / zoom + this.camera.x - this.camera.shakeX,
      y: canvasY / zoom + this.camera.y - this.camera.shakeY,
    };
  }

  public beginFrame(clearColor: string, camera: CameraTransform): void {
    this.camera = { ...camera };
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    ctx.fillStyle = clearColor;
    ctx.fillRect(0, 0, this.logicalWidth, this.logicalHeight);

    ctx.save();
    const zoom = camera.zoom || 1;
    const tx = Math.round((-camera.x + camera.shakeX) * zoom);
    const ty = Math.round((-camera.y + camera.shakeY) * zoom);
    ctx.translate(tx, ty);
    if (zoom !== 1) {
      ctx.scale(zoom, zoom);
    }
    this.inWorldSpace = true;
  }

  public drawRect(cmd: RectDrawCommand): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = cmd.alpha ?? 1;
    const x = Math.round(cmd.x);
    const y = Math.round(cmd.y);
    const w = Math.round(cmd.width);
    const h = Math.round(cmd.height);
    if (cmd.fillColor) {
      ctx.fillStyle = cmd.fillColor;
      ctx.fillRect(x, y, w, h);
    }
    if (cmd.strokeColor) {
      ctx.strokeStyle = cmd.strokeColor;
      ctx.lineWidth = cmd.lineWidth ?? 1;
      ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
    }
    ctx.restore();
  }

  public drawCircle(cmd: CircleDrawCommand): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = cmd.alpha ?? 1;
    ctx.beginPath();
    ctx.arc(Math.round(cmd.x), Math.round(cmd.y), cmd.radius, 0, Math.PI * 2);
    if (cmd.fillColor) {
      ctx.fillStyle = cmd.fillColor;
      ctx.fill();
    }
    if (cmd.strokeColor) {
      ctx.strokeStyle = cmd.strokeColor;
      ctx.lineWidth = cmd.lineWidth ?? 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  public drawRing(cmd: RingDrawCommand): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = cmd.alpha ?? 1;
    ctx.beginPath();
    ctx.arc(Math.round(cmd.x), Math.round(cmd.y), cmd.radius, 0, Math.PI * 2);
    ctx.strokeStyle = cmd.strokeColor;
    ctx.lineWidth = cmd.lineWidth;
    ctx.stroke();
    ctx.restore();
  }

  public drawLine(cmd: LineDrawCommand): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = cmd.alpha ?? 1;
    ctx.strokeStyle = cmd.color;
    ctx.lineWidth = cmd.lineWidth ?? 1;
    if (cmd.dashed) {
      ctx.setLineDash([4, 3]);
    }
    ctx.beginPath();
    ctx.moveTo(Math.round(cmd.x1) + 0.5, Math.round(cmd.y1) + 0.5);
    ctx.lineTo(Math.round(cmd.x2) + 0.5, Math.round(cmd.y2) + 0.5);
    ctx.stroke();
    ctx.restore();
  }

  public drawSprite(cmd: SpriteDrawCommand): void {
    const entry = this.sprites.get(cmd.spriteId);
    const ctx = this.ctx;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = cmd.alpha ?? 1;
    ctx.translate(Math.round(cmd.x), Math.round(cmd.y));
    if (cmd.rotationRad) {
      ctx.rotate(cmd.rotationRad);
    }
    const uniformScale = cmd.scale && cmd.scale > 0 ? cmd.scale : 1;
    if (uniformScale !== 1) {
      ctx.scale(uniformScale, uniformScale);
    }

    if (entry && entry.status === "loaded" && entry.image) {
      const m = entry.manifest;
      const anim = this.resolveAnimation(m, cmd.animation);
      const frameIndex = anim
        ? Math.abs(Math.floor(cmd.frameIndex ?? 0)) % Math.max(1, anim.frameCount)
        : 0;
      const sx = ((anim?.startCol ?? 0) + frameIndex) * m.frameWidthPx;
      const sy = (anim?.row ?? 0) * m.frameHeightPx;
      const flipX = Boolean(cmd.flipX) !== Boolean(anim?.flipX);
      const flipY = Boolean(cmd.flipY);

      ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      this.drawImageFrame(
        entry.image,
        sx,
        sy,
        m.frameWidthPx,
        m.frameHeightPx,
        Math.round(-m.anchor.x),
        Math.round(-m.anchor.y),
        Boolean(cmd.flashWhite),
      );
      ctx.restore();
      return;
    }

    if (!entry && !cmd.fallbackOverride) {
      this.sprites.warnMissingOnce(cmd.spriteId, `unregistered:${cmd.spriteId}`);
    }

    const fallback = entry?.manifest.fallback;
    const shape: FallbackShape =
      cmd.fallbackOverride?.shape ?? fallback?.shape ?? "rect";
    const widthPx =
      cmd.fallbackOverride?.widthPx ??
      fallback?.widthPx ??
      entry?.manifest.frameWidthPx ??
      TILE_SIZE;
    const heightPx =
      cmd.fallbackOverride?.heightPx ??
      fallback?.heightPx ??
      entry?.manifest.frameHeightPx ??
      TILE_SIZE;
    const fillColor = cmd.flashWhite
      ? "#FFFFFF"
      : (cmd.fallbackOverride?.fillColor ?? fallback?.fillColor ?? PALETTE.actor.enemy);
    const outlineColor = cmd.flashWhite
      ? "#FFFFFF"
      : (cmd.outlineOverride ??
        cmd.fallbackOverride?.outlineColor ??
        fallback?.outlineColor ??
        "#0F172A");

    this.drawFallbackShape(shape, widthPx, heightPx, fillColor, outlineColor);

    // Subtle ecological tile bevel & rune accent when rendering floor/wall tile fallbacks
    if (
      !cmd.flashWhite &&
      this.activeFloorPalette &&
      cmd.spriteId.startsWith("spr_tile_")
    ) {
      const hw = Math.round(widthPx / 2);
      const hh = Math.round(heightPx / 2);
      if (cmd.spriteId.includes("wall") && cmd.animation === "wall_front") {
        ctx.fillStyle = this.activeFloorPalette.wallTop;
        ctx.fillRect(-hw + 1, -hh + 1, Math.max(1, widthPx - 2), 3);
      } else if (
        cmd.spriteId.includes("floor") &&
        cmd.animation === "rune" &&
        this.activeFloorPalette.accent
      ) {
        ctx.fillStyle = this.activeFloorPalette.accent;
        ctx.globalAlpha = (cmd.alpha ?? 1) * 0.28;
        ctx.fillRect(-3, -3, 6, 6);
        ctx.globalAlpha = cmd.alpha ?? 1;
      } else if (
        cmd.spriteId.includes("chaos_floor") &&
        cmd.animation === "cracked" &&
        this.activeFloorPalette.accent
      ) {
        // Low-contrast void purple-gold hairline fissure on Secret Floor 4 fallback tiles
        ctx.strokeStyle = this.activeFloorPalette.accent;
        ctx.globalAlpha = (cmd.alpha ?? 1) * 0.24;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-hw + 4, -hh + 5);
        ctx.lineTo(0, 0);
        ctx.lineTo(hw - 5, hh - 4);
        ctx.stroke();
        ctx.globalAlpha = cmd.alpha ?? 1;
      }
    }

    // Crisp purple-gold vortex core when rendering Chaos Rift fallback
    if (!cmd.flashWhite && cmd.spriteId === "spr_prop_chaos_rift") {
      ctx.fillStyle = "#C084FC";
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3, Math.round(Math.min(widthPx, heightPx) * 0.24)), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FEF08A";
      ctx.fillRect(-2, -2, 4, 4);
    }

    // Crisp WuXing companion pet fallback accent when real pet PNGs are not yet loaded
    if (!cmd.flashWhite && cmd.spriteId.startsWith("spr_pet_")) {
      ctx.fillStyle = "#FFFDF0";
      ctx.globalAlpha = (cmd.alpha ?? 1) * 0.9;
      ctx.fillRect(-2, -2, 2, 2);
      ctx.fillRect(1, -2, 2, 2);
      ctx.globalAlpha = cmd.alpha ?? 1;
    }

    if (cmd.facingAngleRad !== undefined && !cmd.flashWhite) {
      const dist = Math.min(widthPx, heightPx) * 0.28;
      const px = Math.round(Math.cos(cmd.facingAngleRad) * dist);
      const py = Math.round(Math.sin(cmd.facingAngleRad) * dist);
      ctx.fillStyle = "#0F172A";
      ctx.fillRect(px - 2, py - 2, 4, 4);
      ctx.fillStyle = "#F8FAFC";
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }

    ctx.restore();
  }

  public drawWeapon(cmd: WeaponDrawCommand): void {
    const { weapon } = cmd;
    const entry = this.sprites.get(weapon.spriteId);
    const ctx = this.ctx;

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = cmd.alpha ?? 1;
    ctx.translate(Math.round(cmd.mountX), Math.round(cmd.mountY));
    ctx.rotate(cmd.rotationRad);
    if (cmd.flipY) {
      ctx.scale(1, -1);
    }
    const kickOffset = -Math.round(cmd.recoilKickPx);

    if (entry && entry.status === "loaded" && entry.image) {
      const m = entry.manifest;
      const anim = this.resolveAnimation(m, cmd.animation ?? "idle");
      const frameIndex = anim
        ? Math.abs(Math.floor(cmd.frameIndex ?? 0)) % Math.max(1, anim.frameCount)
        : 0;
      const sx = ((anim?.startCol ?? 0) + frameIndex) * m.frameWidthPx;
      const sy = (anim?.row ?? 0) * m.frameHeightPx;

      this.drawImageFrame(
        entry.image,
        sx,
        sy,
        m.frameWidthPx,
        m.frameHeightPx,
        Math.round(-weapon.gripAnchor.x) + kickOffset,
        Math.round(-weapon.gripAnchor.y),
        Boolean(cmd.flashWhite),
      );
      ctx.restore();
      return;
    }

    if (!entry) {
      this.sprites.warnMissingOnce(weapon.spriteId, `unregistered:${weapon.spriteId}`);
    }

    const elemColors = WUXING_PALETTE[weapon.element];
    const fallback = entry?.manifest.fallback;
    const len = Math.max(10, Math.round(weapon.muzzleOffset.x));
    const tipY = Math.round(weapon.muzzleOffset.y);
    const mainColor = cmd.flashWhite
      ? "#FFFFFF"
      : (fallback?.fillColor ?? elemColors.outline);
    const outlineColor = fallback?.outlineColor ?? "#0F172A";

    if (weapon.artifactForm === "fan") {
      // Folding elemental fan silhouette
      ctx.beginPath();
      ctx.moveTo(kickOffset - 1, tipY);
      ctx.lineTo(kickOffset + len, tipY - 6);
      ctx.lineTo(kickOffset + len + 1, tipY + 6);
      ctx.closePath();
      ctx.fillStyle = mainColor;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else if (weapon.artifactForm === "staff") {
      // Elemental cultivator staff with glowing spirit orb at muzzle tip
      ctx.fillStyle = "#78716C";
      ctx.fillRect(kickOffset - 4, tipY - 1, len + 2, 3);
      ctx.beginPath();
      ctx.arc(kickOffset + len - 1, tipY, 3, 0, Math.PI * 2);
      ctx.fillStyle = mainColor;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      // Flying sword / default artifact blade silhouette with crossguard
      ctx.fillStyle = PALETTE.actor.weaponAccent;
      ctx.fillRect(kickOffset - 3, tipY - 1, 4, 2);
      ctx.fillStyle = elemColors.outline;
      ctx.fillRect(kickOffset + 1, tipY - 3, 2, 6);
      ctx.beginPath();
      ctx.moveTo(kickOffset + 3, tipY - 2);
      ctx.lineTo(kickOffset + len + 1, tipY);
      ctx.lineTo(kickOffset + 3, tipY + 2);
      ctx.closePath();
      ctx.fillStyle = mainColor;
      ctx.fill();
      ctx.strokeStyle = outlineColor;
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Emit point highlight marker (aligned with muzzleOffset)
    ctx.fillStyle = elemColors.core;
    ctx.fillRect(kickOffset + len - 1, tipY - 1, 2, 2);

    ctx.restore();
  }

  public drawProjectile(cmd: ProjectileDrawCommand): void {
    const ctx = this.ctx;
    const cx = Math.round(cmd.x);
    const cy = Math.round(cmd.y);

    if (cmd.spriteId) {
      const entry = this.sprites.get(cmd.spriteId);
      if (entry && entry.status === "loaded" && entry.image) {
        const m = entry.manifest;
        const anim = this.resolveAnimation(m, "fly");
        const frameIndex = anim
          ? Math.abs(Math.floor(cmd.frameIndex ?? 0)) % Math.max(1, anim.frameCount)
          : 0;
        const sx = ((anim?.startCol ?? 0) + frameIndex) * m.frameWidthPx;
        const sy = (anim?.row ?? 0) * m.frameHeightPx;

        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = cmd.alpha ?? 1;
        ctx.translate(cx, cy);
        if (cmd.rotationRad) {
          ctx.rotate(cmd.rotationRad);
        }
        ctx.drawImage(
          entry.image,
          sx,
          sy,
          m.frameWidthPx,
          m.frameHeightPx,
          Math.round(-m.anchor.x),
          Math.round(-m.anchor.y),
          m.frameWidthPx,
          m.frameHeightPx,
        );
        ctx.restore();
        return;
      }
      if (!entry) {
        this.sprites.warnMissingOnce(cmd.spriteId, `unregistered:${cmd.spriteId}`);
      }
    }

    const r = Math.max(2, cmd.radiusPx);
    const elemPal = WUXING_PALETTE[cmd.element];

    ctx.save();
    ctx.globalAlpha = cmd.alpha ?? 1;

    if (cmd.faction === "enemy") {
      // Mandatory 3-layer high-contrast warm danger outline for enemy bullets (§5.2)
      ctx.beginPath();
      ctx.arc(cx, cy, r + 1.5, 0, Math.PI * 2);
      ctx.fillStyle = cmd.outlineColor || elemPal.enemyOutline;
      ctx.fill();

      if (cmd.element !== "none") {
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(2, r * 0.78), 0, Math.PI * 2);
        ctx.fillStyle = elemPal.outline;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.4, r * 0.48), 0, Math.PI * 2);
      ctx.fillStyle = cmd.coreColor || elemPal.enemyCore;
      ctx.fill();
    } else {
      // Player projectile: crisp WuXing outline + glowing bright core
      ctx.beginPath();
      ctx.arc(cx, cy, r + 1, 0, Math.PI * 2);
      ctx.fillStyle = cmd.outlineColor || elemPal.outline;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.5, r * 0.58), 0, Math.PI * 2);
      ctx.fillStyle = cmd.coreColor || elemPal.core;
      ctx.fill();
    }

    ctx.restore();
  }

  public drawWorldText(cmd: WorldTextDrawCommand): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = cmd.alpha ?? 1;
    ctx.translate(Math.round(cmd.x), Math.round(cmd.y));
    const scale = cmd.scale ?? 1;
    if (scale !== 1) {
      ctx.scale(scale, scale);
    }
    ctx.font = cmd.font ?? "bold 10px ui-monospace, Menlo, Consolas, monospace";
    ctx.textAlign = cmd.align ?? "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = cmd.outlineColor ?? "#0F172A";
    ctx.strokeText(cmd.text, 0, 0);
    ctx.fillStyle = cmd.color;
    ctx.fillText(cmd.text, 0, 0);
    ctx.restore();
  }

  public beginScreenSpace(): void {
    if (this.inWorldSpace) {
      this.ctx.restore();
      this.inWorldSpace = false;
    }
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  public drawScreenRect(cmd: RectDrawCommand): void {
    this.drawRect(cmd);
  }

  public drawScreenText(cmd: TextDrawCommand): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = cmd.alpha ?? 1;
    ctx.fillStyle = cmd.color;
    ctx.font = cmd.font ?? "bold 11px ui-monospace, Menlo, Consolas, monospace";
    ctx.textAlign = cmd.align ?? "left";
    ctx.textBaseline = "top";
    ctx.fillText(cmd.text, Math.round(cmd.x), Math.round(cmd.y));
    ctx.restore();
  }

  public endFrame(): void {
    if (this.inWorldSpace) {
      this.ctx.restore();
      this.inWorldSpace = false;
    }
  }

  private resolveAnimation(
    manifest: SpriteManifestConfig,
    preferred?: string,
  ): SpriteAnimationSpec | undefined {
    if (preferred && manifest.animations[preferred]) {
      return manifest.animations[preferred];
    }
    const firstKey = Object.keys(manifest.animations)[0];
    return firstKey ? manifest.animations[firstKey] : undefined;
  }

  private ensureFlashBuffer(width: number, height: number): CanvasRenderingContext2D | null {
    if (typeof document === "undefined") {
      return null;
    }
    if (!this.flashCanvas) {
      this.flashCanvas = document.createElement("canvas");
      this.flashCanvas.width = Math.max(64, width);
      this.flashCanvas.height = Math.max(64, height);
      this.flashCtx = this.flashCanvas.getContext("2d");
    }
    if (!this.flashCanvas || !this.flashCtx) {
      return null;
    }
    if (this.flashCanvas.width < width || this.flashCanvas.height < height) {
      this.flashCanvas.width = Math.max(this.flashCanvas.width, width);
      this.flashCanvas.height = Math.max(this.flashCanvas.height, height);
    }
    this.flashCtx.imageSmoothingEnabled = false;
    return this.flashCtx;
  }

  /**
   * Draws a single spritesheet frame. When `flashWhite` is enabled, renders onto
   * an isolated offscreen canvas and applies `source-atop` white tint so transparent
   * PNG pixels remain 100% transparent and never paint background tiles white.
   */
  private drawImageFrame(
    image: HTMLImageElement,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    flashWhite: boolean,
  ): void {
    if (!flashWhite) {
      this.ctx.drawImage(image, sx, sy, sw, sh, dx, dy, sw, sh);
      return;
    }

    const fctx = this.ensureFlashBuffer(sw, sh);
    if (!fctx || !this.flashCanvas) {
      // Headless fallback if document is unavailable
      this.ctx.drawImage(image, sx, sy, sw, sh, dx, dy, sw, sh);
      return;
    }

    fctx.globalCompositeOperation = "source-over";
    fctx.clearRect(0, 0, sw, sh);
    fctx.drawImage(image, sx, sy, sw, sh, 0, 0, sw, sh);
    fctx.globalCompositeOperation = "source-atop";
    fctx.fillStyle = "#FFFFFF";
    fctx.fillRect(0, 0, sw, sh);
    fctx.globalCompositeOperation = "source-over";

    this.ctx.drawImage(this.flashCanvas, 0, 0, sw, sh, dx, dy, sw, sh);
  }

  private drawFallbackShape(
    shape: FallbackShape,
    w: number,
    h: number,
    fillColor: string,
    outlineColor: string,
  ): void {
    const ctx = this.ctx;
    const hw = Math.round(w / 2);
    const hh = Math.round(h / 2);

    ctx.fillStyle = fillColor;
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 1;

    if (shape === "circle") {
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, Math.min(hw, hh)), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      return;
    }

    if (shape === "diamond") {
      ctx.beginPath();
      ctx.moveTo(0, -hh);
      ctx.lineTo(hw, 0);
      ctx.lineTo(0, hh);
      ctx.lineTo(-hw, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      return;
    }

    if (shape === "capsule") {
      const r = Math.max(2, Math.min(hw, hh) * 0.45);
      ctx.beginPath();
      ctx.roundRect(-hw, -hh, w, h, r);
      ctx.fill();
      ctx.stroke();
      return;
    }

    ctx.fillRect(-hw, -hh, Math.round(w), Math.round(h));
    ctx.strokeRect(
      -hw + 0.5,
      -hh + 0.5,
      Math.max(1, Math.round(w) - 1),
      Math.max(1, Math.round(h) - 1),
    );
  }
}

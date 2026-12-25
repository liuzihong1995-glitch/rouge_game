import type { SpriteManifestConfig } from "../types/schemas.js";

export interface SpriteAssetEntry {
  manifest: SpriteManifestConfig;
  image: HTMLImageElement | null;
  status: "pending" | "loaded" | "missing";
}

/**
 * Manages SpriteManifestConfig registrations and optional PNG loading.
 * Guarantees at most ONE structured `console.warn` per missing spriteId (never per-frame spam).
 */
export class SpriteRegistry {
  private readonly entries = new Map<string, SpriteAssetEntry>();
  private readonly warnedIds = new Set<string>();
  private readonly assetBasePath: string;
  private readonly enableImageLoading: boolean;

  constructor(options?: { assetBasePath?: string; enableImageLoading?: boolean }) {
    this.assetBasePath = options?.assetBasePath ?? "/assets/";
    this.enableImageLoading =
      options?.enableImageLoading ?? typeof Image !== "undefined";
  }

  public register(manifest: SpriteManifestConfig): void {
    if (this.entries.has(manifest.id)) {
      return;
    }

    const entry: SpriteAssetEntry = {
      manifest,
      image: null,
      status: this.enableImageLoading ? "pending" : "missing",
    };
    this.entries.set(manifest.id, entry);

    if (this.enableImageLoading) {
      const img = new Image();
      const fullPath = `${this.assetBasePath}${manifest.imagePath}`;
      img.onload = () => {
        entry.image = img;
        entry.status = "loaded";
      };
      img.onerror = () => {
        entry.image = null;
        entry.status = "missing";
        this.warnMissingOnce(manifest.id, fullPath);
      };
      img.src = fullPath;
    } else {
      this.warnMissingOnce(manifest.id, `${this.assetBasePath}${manifest.imagePath}`);
    }
  }

  public get(spriteId: string): SpriteAssetEntry | undefined {
    return this.entries.get(spriteId);
  }

  public warnMissingOnce(spriteId: string, expectedPath: string): void {
    if (this.warnedIds.has(spriteId)) {
      return;
    }
    this.warnedIds.add(spriteId);
    console.warn(
      `[SpriteFallback] Missing PNG for spriteId="${spriteId}" (expected "${expectedPath}"). Rendering 24x24 geometric fallback.`,
    );
  }

  public getWarnedCount(): number {
    return this.warnedIds.size;
  }
}

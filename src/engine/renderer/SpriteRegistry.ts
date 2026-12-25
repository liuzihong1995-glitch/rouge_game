import type { SpriteManifestConfig } from "../types/schemas.js";

export interface SpriteAssetEntry {
  manifest: SpriteManifestConfig;
  image: HTMLImageElement | null;
  status: "pending" | "loaded" | "missing";
}

function normalizeAssetBasePath(raw?: string): string {
  const base = raw ?? "/assets/";
  return base.endsWith("/") ? base : `${base}/`;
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
    this.assetBasePath = normalizeAssetBasePath(options?.assetBasePath);
    this.enableImageLoading =
      options?.enableImageLoading ?? typeof Image !== "undefined";
  }

  public register(manifest: SpriteManifestConfig, overwrite = false): void {
    const existing = this.entries.get(manifest.id);
    if (existing && !overwrite) {
      return;
    }

    const entry: SpriteAssetEntry = {
      manifest,
      image: null,
      status: this.enableImageLoading ? "pending" : "missing",
    };
    this.entries.set(manifest.id, entry);

    const cleanImagePath = manifest.imagePath.replace(/^\/+/, "");
    const fullPath = `${this.assetBasePath}${cleanImagePath}`;

    if (this.enableImageLoading) {
      const img = new Image();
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
      this.warnMissingOnce(manifest.id, fullPath);
    }
  }

  public get(spriteId: string): SpriteAssetEntry | undefined {
    return this.entries.get(spriteId);
  }

  public isLoaded(spriteId: string): boolean {
    const entry = this.entries.get(spriteId);
    return Boolean(entry && entry.status === "loaded" && entry.image);
  }

  public getRegisteredCount(): number {
    return this.entries.size;
  }

  public getLoadedCount(): number {
    let count = 0;
    for (const entry of this.entries.values()) {
      if (entry.status === "loaded" && entry.image) {
        count += 1;
      }
    }
    return count;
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

/**
 * Pixel sprite sheet registry & safe asset path resolver for the ancient Xianxia HUD.
 *
 * Uses `import.meta.env.BASE_URL` safely (works under Vite dev/build and Node/Vitest)
 * and tracks image loading states so crisp pixel sheets render cleanly while graceful
 * CSS/glyph fallbacks stay visible whenever an image is pending or unavailable.
 */

export interface SpriteSheetDescriptor {
  readonly relativePath: string;
  readonly cols: number;
  readonly rows: number;
  readonly frameWidthPx: number;
  readonly frameHeightPx: number;
}

export const UI_SPRITE_SHEETS = {
  hearts: {
    relativePath: "assets/sprites/ui/ui_hud_hearts.png",
    cols: 4,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  resources: {
    relativePath: "assets/sprites/ui/ui_hud_resources.png",
    cols: 3,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  wuxing: {
    relativePath: "assets/sprites/ui/ui_wuxing_emblems.png",
    cols: 5,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  minimap: {
    relativePath: "assets/sprites/ui/ui_minimap_icons.png",
    cols: 7,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  ornaments: {
    relativePath: "assets/sprites/ui/ui_ornaments.png",
    cols: 13,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
} as const satisfies Record<string, SpriteSheetDescriptor>;

const KNOWN_SPRITE_MANIFESTS: Readonly<Record<string, SpriteSheetDescriptor>> = {
  // Weapons (MVP + standard 4x2 sheets)
  spr_wpn_qingfeng_sword: {
    relativePath: "assets/sprites/weapons/wpn_qingfeng_sword.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 28,
    frameHeightPx: 12,
  },
  spr_wpn_lihuo_fan: {
    relativePath: "assets/sprites/weapons/wpn_lihuo_fan.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 22,
    frameHeightPx: 16,
  },
  spr_wpn_guishui_staff: {
    relativePath: "assets/sprites/weapons/wpn_guishui_staff.png",
    cols: 4,
    rows: 2,
    frameWidthPx: 30,
    frameHeightPx: 12,
  },
  // Items
  spr_item_sword_ward: {
    relativePath: "assets/sprites/items/item_sword_ward.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_dao_fruit_floor1: {
    relativePath: "assets/sprites/items/item_dao_fruit_floor1.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_metal_sword_heart: {
    relativePath: "assets/sprites/items/item_metal_sword_heart.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_xuanbing_tassel: {
    relativePath: "assets/sprites/items/item_xuanbing_tassel.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_spirit_stone: {
    relativePath: "assets/sprites/items/item_spirit_stone.png",
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_ammo_pouch: {
    relativePath: "assets/sprites/items/item_ammo_pouch.png",
    cols: 1,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_blank_talisman: {
    relativePath: "assets/sprites/items/item_blank_talisman.png",
    cols: 1,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_heart_full: {
    relativePath: "assets/sprites/items/item_heart_full.png",
    cols: 1,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_heart_half: {
    relativePath: "assets/sprites/items/item_heart_half.png",
    cols: 1,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_jade_key: {
    relativePath: "assets/sprites/items/item_jade_key.png",
    cols: 1,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
  spr_item_qi_armor: {
    relativePath: "assets/sprites/items/item_qi_armor.png",
    cols: 1,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  },
};

export function resolveBaseUrl(): string {
  const rawBase =
    typeof import.meta.env === "object" &&
    import.meta.env !== null &&
    typeof import.meta.env.BASE_URL === "string" &&
    import.meta.env.BASE_URL.length > 0
      ? import.meta.env.BASE_URL
      : "/";
  return rawBase.endsWith("/") ? rawBase : `${rawBase}/`;
}

export function resolveAssetUrl(relativePath: string): string {
  const cleanRel = relativePath.replace(/^\/+/, "");
  return `${resolveBaseUrl()}${cleanRel}`;
}

export function resolveSpriteDescriptor(
  spriteId: string,
  category: "weapon" | "item",
): SpriteSheetDescriptor | null {
  const exact = KNOWN_SPRITE_MANIFESTS[spriteId];
  if (exact) {
    return exact;
  }
  if (!spriteId || !/^[a-zA-Z0-9_-]+$/.test(spriteId)) {
    return null;
  }
  const stem = spriteId.replace(/^spr_/, "");
  if (category === "weapon") {
    return {
      relativePath: `assets/sprites/weapons/${stem}.png`,
      cols: 4,
      rows: 2,
      frameWidthPx: 28,
      frameHeightPx: 16,
    };
  }
  return {
    relativePath: `assets/sprites/items/${stem}.png`,
    cols: 2,
    rows: 1,
    frameWidthPx: 16,
    frameHeightPx: 16,
  };
}

/**
 * Computes exact CSS `background-position` percentage for a column/row slice.
 * For `cols = 4`, columns 0..3 map to `0%, 33.3333%, 66.6667%, 100%`.
 */
export function computeSlicePositionPct(index: number, count: number): string {
  if (count <= 1 || index <= 0) {
    return "0%";
  }
  const clamped = Math.min(index, count - 1);
  return `${(clamped / (count - 1)) * 100}%`;
}

export function applySpriteSlice(
  el: HTMLElement,
  sheet: SpriteSheetDescriptor,
  col: number,
  row: number = 0,
): void {
  const url = resolveAssetUrl(sheet.relativePath);
  el.style.backgroundImage = `url("${url}")`;
  el.style.backgroundSize = `${sheet.cols * 100}% ${sheet.rows * 100}%`;
  el.style.backgroundPosition = `${computeSlicePositionPct(col, sheet.cols)} ${computeSlicePositionPct(row, sheet.rows)}`;
}

type LoadStatus = "loading" | "loaded" | "error";

interface LoadEntry {
  status: LoadStatus;
  listeners: Set<(loaded: boolean) => void>;
}

/**
 * Scoped image loader bound to a single HUD mount lifecycle.
 * Calling `dispose()` cancels all pending callbacks so unmounted DOM nodes are never touched.
 */
export class HudSpritePreloader {
  private readonly entries = new Map<string, LoadEntry>();
  private readonly activeImages = new Set<HTMLImageElement>();
  private disposed = false;

  public watch(relativePath: string, onResult: (loaded: boolean) => void): () => void {
    if (this.disposed) {
      return () => {};
    }

    const url = resolveAssetUrl(relativePath);
    const existing = this.entries.get(url);
    if (existing) {
      if (existing.status === "loaded") {
        onResult(true);
        return () => {};
      }
      if (existing.status === "error") {
        onResult(false);
        return () => {};
      }
      existing.listeners.add(onResult);
      return () => {
        existing.listeners.delete(onResult);
      };
    }

    if (typeof Image === "undefined") {
      onResult(false);
      return () => {};
    }

    const entry: LoadEntry = {
      status: "loading",
      listeners: new Set([onResult]),
    };
    this.entries.set(url, entry);

    const img = new Image();
    this.activeImages.add(img);

    const finish = (ok: boolean): void => {
      img.onload = null;
      img.onerror = null;
      this.activeImages.delete(img);
      if (this.disposed) {
        return;
      }
      entry.status = ok ? "loaded" : "error";
      const callbacks = Array.from(entry.listeners);
      entry.listeners.clear();
      for (const cb of callbacks) {
        cb(ok);
      }
    };

    img.onload = () => finish(img.naturalWidth > 0 && img.naturalHeight > 0);
    img.onerror = () => finish(false);
    img.src = url;

    if (img.complete) {
      finish(img.naturalWidth > 0 && img.naturalHeight > 0);
    }

    return () => {
      entry.listeners.delete(onResult);
    };
  }

  public dispose(): void {
    this.disposed = true;
    for (const img of this.activeImages) {
      img.onload = null;
      img.onerror = null;
    }
    this.activeImages.clear();
    for (const entry of this.entries.values()) {
      entry.listeners.clear();
    }
    this.entries.clear();
  }
}

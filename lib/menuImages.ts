import fs from "fs";
import path from "path";
import {
  MENU_CATEGORIES,
  COMBOS,
  MenuCategory,
  ComboOffer,
} from "@/data/restaurantData";

const SUPPORTED_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".avif",
  ".gif",
]);

interface MenuFileEntry {
  src: string;
  mtimeMs: number;
}

/**
 * Scans `public/menu/` and maps each filename (without extension) to its URL path.
 * If multiple files share the same base name (e.g., .jpg and .jpeg), the newest file wins.
 */
function scanMenuImageFiles(): Map<string, MenuFileEntry> {
  const fileMap = new Map<string, MenuFileEntry>();
  const menuDir = path.join(process.cwd(), "public", "menu");

  if (!fs.existsSync(menuDir)) {
    return fileMap;
  }

  const entries = fs.readdirSync(menuDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;

    const ext = path.extname(entry.name).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(ext)) continue;

    const baseName = path.basename(entry.name, path.extname(entry.name)).toLowerCase();
    const fullPath = path.join(menuDir, entry.name);
    const stat = fs.statSync(fullPath);
    const existing = fileMap.get(baseName);

    if (!existing || stat.mtimeMs > existing.mtimeMs) {
      fileMap.set(baseName, {
        src: `/menu/${entry.name}`,
        mtimeMs: stat.mtimeMs,
      });
    }
  }

  return fileMap;
}

/**
 * Resolves the best matching image in `public/menu/` for an item/category/combo.
 * 1. Matches `<id>.<ext>` directly in `public/menu/`.
 * 2. Otherwise matches the base filename of `fallbackImage` in `public/menu/`.
 * 3. Otherwise falls back to `fallbackImage`.
 */
function resolveMenuImage(
  id: string,
  fallbackImage: string,
  fileMap: Map<string, MenuFileEntry>
): string {
  const byId = fileMap.get(id.toLowerCase());
  if (byId) return byId.src;

  if (fallbackImage.startsWith("/menu/")) {
    const fallbackBase = path
      .basename(fallbackImage, path.extname(fallbackImage))
      .toLowerCase();
    const byFallbackBase = fileMap.get(fallbackBase);
    if (byFallbackBase) return byFallbackBase.src;
  }

  return fallbackImage;
}

/**
 * Returns `MENU_CATEGORIES` with all category and item images resolved against `public/menu/`.
 */
export function getResolvedMenuCategories(): MenuCategory[] {
  const fileMap = scanMenuImageFiles();

  return MENU_CATEGORIES.map((category) => ({
    ...category,
    image: resolveMenuImage(category.id, category.image, fileMap),
    items: category.items.map((item) => ({
      ...item,
      image: resolveMenuImage(item.id, item.image, fileMap),
    })),
  }));
}

/**
 * Returns `COMBOS` with all combo images resolved against `public/menu/`.
 */
export function getResolvedCombos(): ComboOffer[] {
  const fileMap = scanMenuImageFiles();

  return COMBOS.map((combo) => ({
    ...combo,
    image: resolveMenuImage(combo.id, combo.image, fileMap),
  }));
}

/**
 * Builds an ID -> resolved image URL lookup table for client state hydration (e.g., CartContext).
 */
export function buildMenuImageMap(
  categories: MenuCategory[],
  combos: ComboOffer[]
): Record<string, string> {
  const imageMap: Record<string, string> = {};

  for (const cat of categories) {
    for (const item of cat.items) {
      imageMap[item.id] = item.image;
    }
  }

  for (const combo of combos) {
    imageMap[combo.id] = combo.image;
  }

  return imageMap;
}

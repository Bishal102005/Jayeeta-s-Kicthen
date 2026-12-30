import fs from "fs";
import path from "path";

const SUPPORTED_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".avif",
  ".gif",
]);

const rootDir = process.cwd();
const menuDir = path.join(rootDir, "public", "menu");
const dataPath = path.join(rootDir, "data", "restaurantData.ts");

function scanMenuFiles() {
  const fileMap = new Map();
  if (!fs.existsSync(menuDir)) {
    throw new Error(`Menu image folder not found: ${menuDir}`);
  }

  for (const entry of fs.readdirSync(menuDir, { withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(ext)) continue;

    const baseName = path.basename(entry.name, path.extname(entry.name)).toLowerCase();
    const fullPath = path.join(menuDir, entry.name);
    const stat = fs.statSync(fullPath);
    const existing = fileMap.get(baseName);

    if (!existing || stat.mtimeMs > existing.mtimeMs) {
      fileMap.set(baseName, {
        name: entry.name,
        src: `/menu/${entry.name}`,
        mtimeMs: stat.mtimeMs,
      });
    }
  }
  return fileMap;
}

function syncRestaurantData() {
  const fileMap = scanMenuFiles();
  let content = fs.readFileSync(dataPath, "utf8");
  let updatedCount = 0;
  const missing = [];

  // Match each object block containing `id: "..."` and `image: "..."`
  const blockRegex = /(\{\s*id:\s*"([^"]+)"[\s\S]*?image:\s*")([^"]+)(")/g;

  content = content.replace(blockRegex, (full, prefix, id, currentImage, suffix) => {
    // Only auto-sync menu/combo/category entries (skip gallery photo-* and menu-page-*)
    if (id.startsWith("photo-") || id.startsWith("menu-page-")) {
      return full;
    }

    let resolved = null;
    const byId = fileMap.get(id.toLowerCase());
    if (byId) {
      resolved = byId.src;
    } else if (currentImage.startsWith("/menu/")) {
      const base = path
        .basename(currentImage, path.extname(currentImage))
        .toLowerCase();
      const byBase = fileMap.get(base);
      if (byBase) resolved = byBase.src;
    }

    if (!resolved) {
      missing.push({ id, expected: currentImage });
      return full;
    }

    if (resolved !== currentImage) {
      updatedCount++;
      console.log(`Updated ${id}: ${currentImage} -> ${resolved}`);
      return `${prefix}${resolved}${suffix}`;
    }

    return full;
  });

  if (updatedCount > 0) {
    fs.writeFileSync(dataPath, content, "utf8");
  }

  console.log(`\nSync complete: ${updatedCount} image path(s) updated in data/restaurantData.ts.`);
  if (missing.length > 0) {
    console.warn("Missing menu images:", missing);
  } else {
    console.log("All menu & combo items have valid images in public/menu/.");
  }
}

syncRestaurantData();

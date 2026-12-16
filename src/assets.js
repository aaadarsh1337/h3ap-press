import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, "../public");

let manifestCache = null;
let rosterCache = null;
const plateDataUriCache = new Map();

const MIME_MAP = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".avif": "image/avif"
};

export function mimeTypeForPath(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_MAP[ext] || "application/octet-stream";
}

export async function loadPlatesManifest() {
  if (manifestCache) return manifestCache;
  const raw = await fs.readFile(path.join(PUBLIC_DIR, "plates.json"), "utf8");
  manifestCache = JSON.parse(raw);
  return manifestCache;
}

export async function loadTeamRoster(customRosterPath = null) {
  if (!customRosterPath && rosterCache) return rosterCache;
  const target = customRosterPath || path.join(PUBLIC_DIR, "authors.json");
  try {
    const raw = await fs.readFile(target, "utf8");
    const parsed = JSON.parse(raw);
    if (!customRosterPath) rosterCache = parsed;
    return parsed;
  } catch {
    return [];
  }
}

export async function getPlateInfo(plateKey) {
  if (!plateKey || plateKey === "none") return null;
  const manifest = await loadPlatesManifest();
  const key = manifest[plateKey] ? plateKey : "hero";
  const info = manifest[key];

  if (!plateDataUriCache.has(key)) {
    const buf = await fs.readFile(path.join(PUBLIC_DIR, info.file));
    plateDataUriCache.set(key, `data:image/webp;base64,${buf.toString("base64")}`);
  }

  return {
    key,
    ...info,
    dataUri: plateDataUriCache.get(key)
  };
}

function normalizeRelPath(p) {
  return String(p || "")
    .replace(/\\/g, "/")
    .replace(/^\.\//, "")
    .replace(/^\/+/, "");
}

/**
 * Resolve local `<img src="...">` paths inside compiled HTML into inline data URIs
 * so GistXY renders every Markdown image self-contained with zero broken paths.
 */
export async function resolveInlineImages(html, { baseDir = null, uploadedImages = null } = {}) {
  const warnings = [];
  const imgTagRegex = /(<img\b[^>]*\bsrc=")([^"]+)("[^>]*>)/gi;
  const matches = [...html.matchAll(imgTagRegex)];
  if (matches.length === 0) return { html, warnings };

  const replacements = new Map();

  for (const m of matches) {
    const rawSrc = m[2].replace(/&amp;/g, "&");
    if (replacements.has(m[2])) continue;
    if (/^(https?:|data:|blob:)/i.test(rawSrc)) continue;

    const cleanSrc = decodeURIComponent(rawSrc.split(/[?#]/)[0]);
    const normalized = normalizeRelPath(cleanSrc);
    const baseName = path.posix.basename(normalized);

    let resolvedDataUri = null;

    if (uploadedImages) {
      if (uploadedImages instanceof Map) {
        resolvedDataUri =
          uploadedImages.get(cleanSrc) ||
          uploadedImages.get(normalized) ||
          uploadedImages.get(baseName) ||
          null;
      } else if (typeof uploadedImages === "object") {
        resolvedDataUri =
          uploadedImages[cleanSrc] ||
          uploadedImages[normalized] ||
          uploadedImages[baseName] ||
          null;
      }
    }

    if (!resolvedDataUri && baseDir) {
      const candidatePath = path.resolve(baseDir, cleanSrc);
      try {
        const buf = await fs.readFile(candidatePath);
        const mime = mimeTypeForPath(candidatePath);
        resolvedDataUri = `data:${mime};base64,${buf.toString("base64")}`;
      } catch {
        try {
          const fallbackPath = path.resolve(baseDir, baseName);
          const buf = await fs.readFile(fallbackPath);
          const mime = mimeTypeForPath(fallbackPath);
          resolvedDataUri = `data:${mime};base64,${buf.toString("base64")}`;
        } catch {
          warnings.push(`Could not resolve local image: ${rawSrc}`);
        }
      }
    } else if (!resolvedDataUri) {
      warnings.push(`Missing uploaded image asset: ${rawSrc}`);
    }

    if (resolvedDataUri) {
      replacements.set(m[2], resolvedDataUri);
    }
  }

  let updatedHtml = html;
  for (const [originalSrc, dataUri] of replacements.entries()) {
    updatedHtml = updatedHtml.replaceAll(`src="${originalSrc}"`, `src="${dataUri}"`);
  }

  return { html: updatedHtml, warnings };
}

/**
 * Curated black-and-red nocturnal spot-ink palette for per-author differentiation.
 * High-contrast against #000000 pitch black with zero yellow/warm tones.
 */
export const AUTHOR_INK_PALETTE = [
  "#E11D2E", // Crimson Red
  "#FF3B4E", // Laser Scarlet
  "#9F1239", // Deep Carmine
  "#F43F5E", // Ember Rose
  "#E4E4E7", // Silver Steel
  "#94A3B8"  // Cold Ash
];

export function normalizeHandle(handle) {
  const h = String(handle || "").trim();
  if (!h) return "";
  return h.startsWith("@") ? h : `@${h}`;
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function deriveInitialSeal(name) {
  const cleaned = String(name || "").trim();
  if (!cleaned) return "影";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function pickAuthorAccent(seedText) {
  const idx = hashString(String(seedText || "author")) % AUTHOR_INK_PALETTE.length;
  return AUTHOR_INK_PALETTE[idx];
}

export function slugifyAuthor(name) {
  return (
    String(name || "author")
      .toLowerCase()
      .replace(/^@/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "author"
  );
}

/**
 * Resolve a writeup's author identity by combining frontmatter, team roster, and fallback profile.
 */
export function resolveAuthor(meta = {}, roster = [], fallbackAuthor = null) {
  const rawName = String(meta.author || "").trim();
  const rawHandle = normalizeHandle(meta.author_handle || meta.handle || "");
  const lookup = (rawHandle || rawName).toLowerCase().replace(/^@/, "");

  const matched = Array.isArray(roster)
    ? roster.find((entry) => {
        if (!entry) return false;
        const id = String(entry.id || "").toLowerCase();
        const name = String(entry.name || "").toLowerCase();
        const handle = String(entry.handle || "").toLowerCase().replace(/^@/, "");
        return Boolean(lookup && (id === lookup || name === lookup || handle === lookup));
      })
    : null;

  const base = matched || (!rawName && !rawHandle && fallbackAuthor ? fallbackAuthor : {});
  const name = rawName || base.name || (rawHandle ? rawHandle.slice(1) : "Staff Writer");
  const handle = rawHandle || normalizeHandle(base.handle || "");
  const role = String(meta.author_role || meta.desk || base.role || "DISPATCH").trim();
  const seal = String(meta.seal || meta.kanji || base.seal || deriveInitialSeal(name)).trim();
  const accent = String(meta.accent || base.accent || pickAuthorAccent(handle || name)).trim();
  const id = slugifyAuthor(base.id || handle || name);

  return {
    id,
    name,
    handle,
    role,
    seal,
    accent
  };
}

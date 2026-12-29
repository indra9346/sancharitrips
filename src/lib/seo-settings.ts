/**
 * The owner's own search titles and descriptions (Admin → SEO & Google tag), saved as the `seo`
 * setting: page address → words. A page without an entry keeps its built-in title and description,
 * which already follow the trip's live price and dates.
 */
export interface SeoPageText {
  title: string;
  description: string;
}
export interface SeoSettings {
  pages: Record<string, SeoPageText>;
}

export const DEFAULT_SEO: SeoSettings = { pages: {} };
export const SEO_TITLE_MAX = 70;
export const SEO_DESCRIPTION_MAX = 200;
export const SEO_PAGES_MAX = 200;
/** "/", "/trips", "/trips/udupi-slow-coast": lower case, no query and no trailing slash. */
export const SEO_PATH = /^\/(?:[a-z0-9-]+(?:\/[a-z0-9-]+)*)?$/;

const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function mergeSeo(raw: unknown): SeoSettings {
  const saved = raw && typeof raw === "object" ? (raw as { pages?: unknown }).pages : null;
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return { pages: {} };
  const pages: Record<string, SeoPageText> = {};
  for (const [path, value] of Object.entries(saved as Record<string, unknown>).slice(0, SEO_PAGES_MAX)) {
    if (!SEO_PATH.test(path) || !value || typeof value !== "object") continue;
    const v = value as Record<string, unknown>;
    const entry = { title: line(v.title, SEO_TITLE_MAX), description: line(v.description, SEO_DESCRIPTION_MAX) };
    if (entry.title || entry.description) pages[path] = entry;
  }
  return { pages };
}

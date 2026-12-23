/**
 * Photos and videos uploaded in Admin live in Supabase Storage. Visitors get them through
 * /media-cdn/… on our own site instead (next.config.ts rewrites it to Supabase), where Vercel's
 * CDN keeps a copy: Supabase then sends each file about once, not on every visit. That keeps the
 * Supabase plan's data-out ("egress") allowance for the database itself.
 *
 * Uploaded files get a new, unique name on every upload, so a cached copy never goes stale.
 * Only visitor-facing data is rewritten (Admin keeps the real Storage links).
 */
export const MEDIA_CDN_PREFIX = "/media-cdn/";

const storagePublic = (): string | null => {
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
  return base.startsWith("https://") ? `${base}/storage/v1/object/public/` : null;
};

/** One link: a Supabase Storage file becomes /media-cdn/…; anything else stays as it is. */
export function cdnUrl(url: string): string {
  const pub = storagePublic();
  return pub && url.startsWith(pub) ? `${MEDIA_CDN_PREFIX}${url.slice(pub.length)}` : url;
}

/** Every Storage link anywhere inside a value (settings, trips, offers), for visitors. */
export function cdnDeep<T>(value: T): T {
  const pub = storagePublic();
  if (!pub) return value;
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return v.startsWith(pub) ? `${MEDIA_CDN_PREFIX}${v.slice(pub.length)}` : v.includes(pub) ? v.split(pub).join(MEDIA_CDN_PREFIX) : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) out[k] = walk(x);
      return out;
    }
    return v;
  };
  return walk(value) as T;
}

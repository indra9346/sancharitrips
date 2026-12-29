import type { NextConfig } from "next";

// Photos uploaded in Admin → Media live in the project's public Supabase Storage bucket.
const supabaseHost = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : null;
  } catch {
    return null;
  }
})();

const nextConfig: NextConfig = {
  // Styles come as one normal CSS file, not pasted into the page. Pasted ("inlineCss") put the whole
  // stylesheet into every page TWICE (the <style> tag and the page data) and again into every
  // in-site click: ~340 KB of each page's ~580-830 KB (3 Dec 2026). As a file it downloads once,
  // is cached for a year (immutable name) and every later page and click reuses it.
  images: {
    unoptimized: false,
    // AVIF where the phone supports it (usually 20-30% smaller than WebP), else WebP.
    formats: ["image/avif", "image/webp"],
    // Optimised pictures stay cached for 31 days (they only change when a new file is uploaded,
    // which gets a new address).
    minimumCacheTTL: 2678400,
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
  // Local profiling only (dev, or a local build with JS_PROFILING=1): allows the browser's
  // JS Self-Profiling API and ships source maps, to find slow code. Never set on Vercel.
  ...(process.env.JS_PROFILING === "1" ? { productionBrowserSourceMaps: true } : {}),
  // /media-cdn/… → the public Supabase Storage file (see headers() and lib/media-cdn.ts).
  async rewrites() {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return [];
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/+$/, "");
    return [{ source: "/media-cdn/:path*", destination: `${base}/storage/v1/object/public/:path*` }];
  },
  async headers() {
    // Pictures, videos and logos in /public: phones keep them for 7 days (and may use a copy up
    // to 30 days old while quietly checking for a new one), instead of re-asking on every page.
    const longCache = [
      { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" },
    ];
    // Browser safety on every page: no other site may show ours inside a frame (click-jacking),
    // files are never guessed as another type, other sites only see our domain as the referrer,
    // and camera/microphone/location stay off (the site never uses them; YouTube embeds and
    // copy-to-clipboard are untouched).
    const security = [
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ];
    const rules = [
      { source: "/:path*", headers: security },
      { source: "/media/:path*", headers: longCache },
      { source: "/brand/:path*", headers: longCache },
      // Decorative films (festival strips, banner and background loops) are not videos to search
      // for. Google was listing them in Search Console as "Video isn't on a watch page". The real
      // videos have their own pages (/videos/…).
      { source: "/media/:dir(festival|journey|motion|my-trips)/:file(.*\\.mp4)", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      // Uploaded photos and videos (lib/media-cdn.ts): Vercel's CDN keeps each file for 30 days and
      // phones for 7, so Supabase sends a file about once instead of on every visit. Files get a
      // new name on every upload, so a kept copy is never out of date.
      {
        source: "/media-cdn/:path*",
        headers: [
          { key: "x-vercel-enable-rewrite-caching", value: "1" },
          { key: "CDN-Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400, stale-if-error=2592000" },
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" },
        ],
      },
      { source: "/icon.png", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/apple-icon.png", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/favicon.ico", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
    if (process.env.NODE_ENV !== "production" || process.env.JS_PROFILING === "1") {
      rules.push({ source: "/:path*", headers: [{ key: "Document-Policy", value: "js-profiling" }] });
    }
    return rules;
  },
};

export default nextConfig;

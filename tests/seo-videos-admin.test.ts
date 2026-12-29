import { existsSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { analyticsSettingsSchema, contentActionSchema } from "@/lib/admin/content-schemas";
import { cleanAdsId, cleanMeasurementId } from "@/lib/analytics";
import { DEFAULT_BLOG_POSTS } from "@/lib/blog";
import { getDemoState } from "@/lib/data/demo-store";
import { recoveredTrips } from "@/lib/data/recovered";
import { mergeSeo } from "@/lib/seo-settings";
import { buildSitemap, sitemapXml } from "@/lib/sitemap-entries";
import { siteVideos, videoJsonLd } from "@/lib/site-videos";

describe("one watch page per video", () => {
  const videos = siteVideos(DEFAULT_BLOG_POSTS);
  it("covers every reel and story film, with real files and unique words", () => {
    expect(videos).toHaveLength(4);
    for (const key of ["slug", "title", "description", "src", "poster"] as const) expect(new Set(videos.map((v) => v[key])).size).toBe(4);
    for (const v of videos) expect([existsSync(`public${v.src}`), existsSync(`public${v.poster}`)]).toEqual([true, true]);
  });
  it("carries what Google requires: name, thumbnail, upload date with time zone, file, length", () => {
    for (const v of videos) {
      const j = videoJsonLd(v);
      expect(j.uploadDate).toMatch(/T12:00:00\+05:30$/);
      expect(j.thumbnailUrl[0]).toMatch(/^https?:\/\//);
      expect(j.contentUrl).toMatch(/\.mp4$/);
      expect(j.duration).toMatch(/^PT\d+S$/);
    }
  });
});

describe("sitemap with pictures and videos", () => {
  const xml = sitemapXml(buildSitemap({ baseUrl: "https://www.sancharitrips.com", trips: recoveredTrips().data, isDemoFallback: false, posts: DEFAULT_BLOG_POSTS }));
  it("lists each trip's photos and each watch page's video, never a decorative film", () => {
    expect(xml).toContain('xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"');
    expect(xml.match(/<image:image>/g)!.length).toBeGreaterThan(40);
    expect(xml.match(/<video:video>/g)).toHaveLength(4);
    expect(xml).toContain("<loc>https://www.sancharitrips.com/videos/kumara-parvatha-trek</loc>");
    expect(xml).not.toContain("/media/festival/");
    expect(xml).not.toMatch(/<(image|video):[a-z_]*loc>(?!https?:\/\/)/);
  });
});

describe("Google tag pasted in Admin", () => {
  const snippet = `<!-- Google tag (gtag.js) --> <script async src="https://www.googletagmanager.com/gtag/js?id=G-AB12CD34EF"></script> <script> gtag('js', new Date()); gtag('config', 'G-AB12CD34EF'); </script>`;
  it("keeps only the ID of a pasted tag, and never anything else", () => {
    expect(cleanMeasurementId(snippet)).toBe("G-AB12CD34EF");
    expect(cleanMeasurementId("g-ab12cd34ef")).toBe("G-AB12CD34EF");
    expect(cleanAdsId(snippet.replaceAll("G-AB12CD34EF", "AW-123456789"))).toBe("AW-123456789");
    for (const bad of ["GTM-ABC1234", "hello G-AB12CD34EF", "<script>alert(1)</script>", "gtag", ""]) expect(cleanMeasurementId(bad)).toBe("");
    expect(analyticsSettingsSchema.parse({ gaMeasurementId: snippet }).gaMeasurementId).toBe("G-AB12CD34EF");
    expect(analyticsSettingsSchema.safeParse({ gaMeasurementId: "GTM-ABC1234" }).success).toBe(false);
  });
});

describe("the owner's own titles and descriptions", () => {
  it("drops bad addresses and empty entries", () => {
    expect(mergeSeo({ pages: { "/trips": { title: "  My   title ", description: "" }, "//evil": { title: "x" }, "/faqs": { title: " " }, "/a?b=1": { title: "x" } } })).toEqual({ pages: { "/trips": { title: "My title", description: "" } } });
    expect(mergeSeo(null)).toEqual({ pages: {} });
  });
  it("saves from Admin", () => {
    const save = (pages: unknown) => contentActionSchema.safeParse({ action: "settings.save", data: { key: "seo", value: { pages } } }).success;
    expect(save({ "/": { title: "Home", description: "" } })).toBe(true);
    expect(save({ "http://x": { title: "Home", description: "" } })).toBe(false);
  });
  it("replaces the words but never the canonical address", async () => {
    const state = getDemoState();
    state.settings.seo = { pages: { "/faqs": { title: "Own title", description: "Own description" } } };
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const { seoMetadata } = await import("@/lib/page-seo");
    const own = await seoMetadata({ title: "FAQs", description: "Built in", path: "/faqs" });
    expect(own).toMatchObject({ title: { absolute: "Own title" }, description: "Own description", alternates: { canonical: "/faqs" }, openGraph: { title: "Own title" } });
    expect(await seoMetadata({ title: "About", description: "Built in", path: "/about" })).toMatchObject({ title: "About", description: "Built in" });
    state.settings.seo = { pages: {} };
    vi.unstubAllEnvs();
  });
});

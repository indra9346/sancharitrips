import { afterEach, describe, expect, it, vi } from "vitest";

describe("uploaded photos and videos come through our own cached path", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("rewrites Storage links anywhere in visitor data, and leaves every other link alone", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    const { cdnDeep, cdnUrl } = await import("@/lib/media-cdn");
    const file = "https://abc.supabase.co/storage/v1/object/public/media/uploads/20261212-img-1-x.jpg";
    expect(cdnUrl(file)).toBe("/media-cdn/media/uploads/20261212-img-1-x.jpg");
    expect(cdnUrl("https://www.youtube.com/watch?v=1")).toBe("https://www.youtube.com/watch?v=1");
    expect(cdnUrl("/media/hero.jpg")).toBe("/media/hero.jpg");
    const out = cdnDeep({ trip: { hero: file, gallery: [file, "/x.jpg"], n: 3, ok: true, at: null }, note: `see ${file}` });
    expect(out).toEqual({ trip: { hero: "/media-cdn/media/uploads/20261212-img-1-x.jpg", gallery: ["/media-cdn/media/uploads/20261212-img-1-x.jpg", "/x.jpg"], n: 3, ok: true, at: null }, note: "see /media-cdn/media/uploads/20261212-img-1-x.jpg" });
  });
  it("without a Supabase address nothing changes", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const { cdnDeep } = await import("@/lib/media-cdn");
    const v = { a: "https://abc.supabase.co/storage/v1/object/public/media/x.jpg" };
    expect(cdnDeep(v)).toBe(v);
  });
});

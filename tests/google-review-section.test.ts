import { describe, expect, it } from "vitest";
import { homePageSchema } from "@/lib/admin/content-schemas";
import { DEFAULT_HOME_CONTENT, GOOGLE_READ_REVIEWS_URL, GOOGLE_REVIEW_URL, cleanGoogleReviewUrl, mergeHomeContent } from "@/lib/home-content";

describe("Review us on Google", () => {
  it("the button opens only Google links", () => {
    expect(cleanGoogleReviewUrl(GOOGLE_REVIEW_URL)).toBe(GOOGLE_REVIEW_URL);
    expect(cleanGoogleReviewUrl("https://share.google/EBF8lNbu2wmrP22cE")).toBe("https://share.google/EBF8lNbu2wmrP22cE");
    expect(cleanGoogleReviewUrl("https://search.google.com/local/writereview?placeid=abc")).toContain("search.google.com");
    for (const bad of ["", "http://g.page/r/x/review", "https://evil.com/g.page", "https://google.com.evil.com/x", "javascript:alert(1)", "https://g.page/r/x\"onmouseover=1", null, 3]) {
      expect(cleanGoogleReviewUrl(bad)).toBe("");
    }
  });

  it("is on by default with the Business Profile link, and old saved pages get it too", () => {
    const merged = mergeHomeContent({ reviewsSection: { show: false, eyebrow: "", title: "", body: "" } });
    expect(merged.googleReviewSection.show).toBe(true);
    expect(merged.googleReviewSection.reviewUrl).toBe(GOOGLE_REVIEW_URL);
    expect(merged.googleReviewSection.showOnTripPages).toBe(true);
    expect(merged.googleReviewSection.reviewUrl).toBe("https://g.page/r/CQk1xeCVqa3qEAE/review");
    expect(merged.googleReviewSection.readReviewsUrl).toBe(GOOGLE_READ_REVIEWS_URL);
    expect(merged.reelsSection.show).toBe(true);
  });

  it("the owner's switches and wording are kept; a non-Google link hides the box", () => {
    const merged = mergeHomeContent({
      reelsSection: { show: false, eyebrow: "", title: "Our reels", body: "" },
      googleReviewSection: { ...DEFAULT_HOME_CONTENT.googleReviewSection, show: true, showOnTripPages: false, reviewUrl: "https://example.com/review", title: "Rate us" },
    });
    expect(merged.reelsSection.show).toBe(false);
    expect(merged.reelsSection.title).toBe("Our reels");
    expect(merged.googleReviewSection.showOnTripPages).toBe(false);
    expect(merged.googleReviewSection.title).toBe("Rate us");
    expect(merged.googleReviewSection.reviewUrl).toBe("");
  });

  it("Admin can save the sections, and cannot save a non-Google link", () => {
    const ok = homePageSchema.safeParse(DEFAULT_HOME_CONTENT);
    expect(ok.success).toBe(true);
    const bad = homePageSchema.safeParse({ ...DEFAULT_HOME_CONTENT, googleReviewSection: { ...DEFAULT_HOME_CONTENT.googleReviewSection, reviewUrl: "https://evil.com/x" } });
    expect(bad.success).toBe(false);
    const badRead = homePageSchema.safeParse({ ...DEFAULT_HOME_CONTENT, googleReviewSection: { ...DEFAULT_HOME_CONTENT.googleReviewSection, readReviewsUrl: "https://evil.com/x" } });
    expect(badRead.success).toBe(false);
    const noSecond = homePageSchema.safeParse({ ...DEFAULT_HOME_CONTENT, googleReviewSection: { ...DEFAULT_HOME_CONTENT.googleReviewSection, readReviewsUrl: "" } });
    expect(noSecond.success).toBe(true);
    // a form saved before these sections existed still saves
    const { reelsSection: _r, googleReviewSection: _g, ...old } = DEFAULT_HOME_CONTENT;
    expect(homePageSchema.safeParse(old).success).toBe(true);
  });
});

import { describe, expect, it } from "vitest";
import { DEFAULT_HOSTING, mergeHosting, nextRenewal, usageShare } from "@/lib/hosting";

describe("database & hosting card", () => {
  it("nothing saved: free plan, the Supabase organisation link, no renewal", () => {
    expect(mergeHosting(undefined)).toEqual(DEFAULT_HOSTING);
  });
  it("3.02 of 5 GB egress on the free plan is 60%; on Pro it is about 1%", () => {
    expect(Math.round(usageShare({ ...DEFAULT_HOSTING, egressGb: 3.02 }).egress * 100)).toBe(60);
    expect(usageShare({ ...DEFAULT_HOSTING, plan: "pro", egressGb: 3.02 }).egress).toBeLessThan(0.02);
  });
  it("next renewal: this month if the day has not passed, else next month (also over the new year)", () => {
    expect(nextRenewal(25, "2026-12-22")).toBe("2026-12-25");
    expect(nextRenewal(5, "2026-12-22")).toBe("2027-01-05");
    expect(nextRenewal(0, "2026-12-22")).toBeNull();
  });
  it("a link that is not a Supabase organisation page is never kept", () => {
    expect(mergeHosting({ orgUrl: "https://evil.example/pay" }).orgUrl).toBe(DEFAULT_HOSTING.orgUrl);
  });
});

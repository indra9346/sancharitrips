import { describe, expect, it } from "vitest";
import { DEFAULT_HOSTING, DEFAULT_SERVER, daysUntil, mergeHosting, nextRenewal, rupeesWithGst, urgency, usageShare } from "@/lib/hosting";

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

describe("AWS server payments", () => {
  it("defaults: free plan ends 1 Jul 2027, $12 a month, not yet paid", () => {
    expect(mergeHosting(undefined).server).toEqual(DEFAULT_SERVER);
  });
  it("$12 with 18% GST is about ₹1,200", () => {
    expect(rupeesWithGst(12)).toBe(1200);
  });
  it("urgency: red within 14 days or passed, amber within 60", () => {
    expect(urgency(daysUntil("2027-07-01", "2027-01-01"))).toBe("ok");
    expect(urgency(daysUntil("2027-07-01", "2027-05-15"))).toBe("soon");
    expect(urgency(daysUntil("2027-07-01", "2027-06-25"))).toBe("now");
    expect(urgency(daysUntil("", "2027-06-25"))).toBe("ok");
  });
  it("bad saved values fall back to safe ones", () => {
    const s = mergeHosting({ server: { freePlanEnds: "soon", monthlyUsd: -3, paidPlan: "yes" } }).server;
    expect(s.freePlanEnds).toBe("2027-07-01");
    expect(s.monthlyUsd).toBe(12);
    expect(s.paidPlan).toBe(false);
  });
});

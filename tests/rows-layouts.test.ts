import { describe, expect, it } from "vitest";
import { cardLooksSchema } from "@/lib/admin/content-schemas";
import { LAYOUT_SETS, LAYOUT_SECTION_KEYS, bannerCss, defaultCardLooks, mergeBannerLook, mergeCardLooks, mergeLayouts } from "@/lib/card-looks";
import { splitByDate } from "@/lib/trip-facts";
import { ownerOpsActionSchema } from "@/lib/validation";

const NOW = Date.parse("2026-12-22T06:00:00Z");
const dep = (startDate: string, seatsRemaining = 4) => ({ status: "open" as const, bookingCutoffAt: null, startDate, seatsRemaining });

describe("trips with and without dates", () => {
  it("open trips nearest first; trips with only past dates go to Re-opening soon", () => {
    const trips = [
      { id: "late", departures: [dep("2027-02-01")] },
      { id: "past", departures: [dep("2026-11-01")] },
      { id: "soon", departures: [dep("2026-12-27"), dep("2027-03-01")] },
      { id: "none", departures: [] },
    ];
    const { open, later } = splitByDate(trips as never[], NOW) as unknown as { open: { id: string }[]; later: { id: string }[] };
    expect(open.map((t) => t.id)).toEqual(["soon", "late"]);
    expect(later.map((t) => t.id)).toEqual(["past", "none"]);
  });
});

describe("layouts per section", () => {
  it("nothing saved: every section has a layout, the trips page a 4-column grid", () => {
    const l = mergeLayouts(undefined);
    expect(Object.keys(l).sort()).toEqual([...LAYOUT_SECTION_KEYS].sort());
    expect(l.tripsPage).toMatchObject({ format: "grid", desktopCols: 4 });
  });
  it("every ready-made layout set and banner choice can be saved", () => {
    for (const set of Object.values(LAYOUT_SETS)) expect(cardLooksSchema.safeParse({ ...defaultCardLooks(), layouts: set.make() }).success).toBe(true);
  });
  it("broken values fall back safely", () => {
    const l = mergeLayouts({ homeTrips: { format: "</style>", desktopCols: 9, phoneCols: 5 } });
    expect(l.homeTrips).toMatchObject({ format: "row", desktopCols: 3, phoneCols: 1 });
    expect(mergeBannerLook({ dim: 500 }).dim).toBe(70);
    expect(mergeCardLooks({ rows: { speed: "warp" } }).rows.speed).toBe("normal");
  });
  it("banners keep their look until the owner changes something", () => {
    expect(bannerCss(mergeBannerLook(undefined))).toBe("");
    expect(bannerCss({ fit: "whole", focus: "top", motion: false, dim: 30 })).toContain("object-fit:contain");
  });
});

describe("owner-only test bookings", () => {
  it("needs the word DELETE", () => {
    const id = "6f1c2b9e-1d1a-4c55-9a4b-0a7b8f2d3e4f";
    expect(ownerOpsActionSchema.safeParse({ kind: "delete_test_bookings", ids: [id], confirm: "delete" }).success).toBe(false);
    expect(ownerOpsActionSchema.safeParse({ kind: "delete_test_bookings", ids: [id], confirm: "DELETE" }).success).toBe(true);
  });
});

describe("moving row timing", () => {
  it("whole-site pause and slide, a section can have its own pause, rows off = no timing", async () => {
    const { rowTiming, defaultCardLooks: d, mergeCardLooks: m } = await import("@/lib/card-looks");
    const s = d();
    expect(rowTiming(s)).toEqual({ pause: 2500, glide: 700 });
    s.layouts.homeDates.pause = 1.5;
    expect(rowTiming(s, "homeDates")).toEqual({ pause: 1500, glide: 700 });
    expect(rowTiming({ ...s, rows: { ...s.rows, auto: false } })).toBeNull();
    // Saved before this setting existed (the old "slow"): the quicker default applies.
    expect(m({ rows: { auto: true, speed: "slow" } }).rows).toMatchObject({ pause: 2.5, glide: "smooth" });
    expect(m({ rows: { pause: 99 } }).rows.pause).toBe(2.5);
  });
});

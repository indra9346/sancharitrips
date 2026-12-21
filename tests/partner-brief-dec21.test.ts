import { describe, expect, it } from "vitest";
import { contentActionSchema } from "@/lib/admin/content-schemas";
import { blogCoverLink } from "@/lib/blog-link";
import { getDemoState, reserveSeatsDemo, resetDemoStateForTests } from "@/lib/data/demo-store";
import { translateText } from "@/lib/i18n/dom-translator";
import kn from "@/lib/i18n/kn.json";
import { isPageLink } from "@/lib/page-link";
import { scheduleWarnings } from "@/lib/schedule-guard";
import { reservedSeatTravelers } from "@/lib/traveler-details";
import { NO_EXTRAS, difficultyFromDb, difficultyToDb, mergeExtras, tripTags } from "@/lib/trip-extras";
import { dateStatuses, seatSummary } from "@/lib/trip-facts";
import { QUICK_FILTERS, applyQuickFilter, sortTrips, touchesWeekend } from "@/lib/trip-filters";
import type { TripWithDetails } from "@/lib/types";

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

describe("dates may overlap", () => {
  const date = (tripId: string, startDate: string, endDate: string) => ({
    departureId: `${tripId}-1`, tripId, tripTitle: tripId, departureCode: tripId, startDate, endDate, isPublished: true, status: "open",
    maxCapacity: 6, seatsTaken: 0, minOccupancy: 3, priceOverridePaise: null,
  });

  it("gives no warning at all for another trip on the same days, or the day after", () => {
    const others = [date("kodagu", "2027-01-09", "2027-01-10"), date("gokarna", "2027-01-08", "2027-01-10")];
    for (const start of ["2027-01-09", "2027-01-11"]) {
      expect(scheduleWarnings({ ...date("hampi", start, "2027-01-12"), departureId: undefined }, others, 500_000)).toEqual([]);
    }
  });

  it("two trips on the same weekend can both be booked", async () => {
    resetDemoStateForTests();
    const state = getDemoState();
    const start = iso(Date.now() + 40 * DAY);
    const end = iso(Date.now() + 41 * DAY);
    const picked = [state.departures[0], state.departures.find((d) => d.tripId !== state.departures[0].tripId)!];
    for (const d of picked) {
      Object.assign(d, { startDate: start, endDate: end, isPublished: true, status: "open", departureType: "open_batch", bookingCutoffAt: new Date(Date.now() + 30 * DAY).toISOString() });
    }
    const refs = [];
    for (const [i, d] of picked.entries()) {
      const hold = await reserveSeatsDemo({
        departureId: d.id, userId: null, customerName: "Asha Rao", customerEmail: `asha${i}@example.com`, customerPhone: `+91980000000${i + 1}`,
        bookingMode: "batch_seats", seatsRequested: 1, pickupPointId: null, payDepositOnly: false, paymentProvider: "upi",
        travelers: reservedSeatTravelers("Asha Rao", "+919800000001", 1), coTravelerPreference: "open_mixed", preferenceNotes: "", whatsappOptIn: false,
      });
      refs.push(hold.booking.bookingReference);
    }
    expect(new Set(refs).size).toBe(2);
  });
});

describe("status and seats left", () => {
  const keys = (seatsRemaining: number, isConfirmed = false) => dateStatuses({ seatsRemaining, isConfirmed }).map((s) => s.key);
  it("follows the seats, with Confirmed set by hand", () => {
    expect(keys(6)).toEqual(["available"]);
    expect(keys(3)).toEqual(["available"]);
    expect(keys(2)).toEqual(["filling_fast"]);
    expect(keys(4, true)).toEqual(["confirmed"]);
    expect(keys(1, true)).toEqual(["confirmed", "filling_fast"]);
    expect(keys(0, true)).toEqual(["sold_out"]);
  });
  it("never says 6 of 6", () => {
    expect([6, 4, 2, 1, 0].map((n) => seatSummary({ seatsRemaining: n, maxCapacity: 6 }).label)).toEqual([
      "6 seats open", "4 of 6 seats open", "Only 2 seats left", "Only 1 seat left", "Sold out",
    ]);
  });
  it("is in Kannada too", () => {
    const dict = new Map(Object.entries(kn as Record<string, string>));
    for (const t of ["6 seats open", "4 of 6 seats open", "Only 1 seat left", "Confirmed departure", "Filling fast", "Sold out", "Available", "Show 5 more dates", "12.5 km trek", "1,925 m high", "Difficult", "Sort by", "Cancellation policy", ...QUICK_FILTERS.map((f) => f.label)]) {
      expect(translateText(t, dict), t).toMatch(/[\u0C80-\u0CFF]/);
    }
  });
});

describe("filters and sorting", () => {
  const trip = (id: string, over: Record<string, unknown>, dates: [string, string][], price = 500_000): TripWithDetails =>
    ({
      trip: { id, slug: id, title: id, destination: "", tagline: "", vibe: "", durationDays: 2, durationNights: 1, basePricePaise: price, offerPricePaise: null, extras: NO_EXTRAS, ...over },
      itinerary: [], pickupPoints: [],
      departures: dates.map(([startDate, endDate], i) => ({ departureId: `${id}-${i}`, tripId: id, startDate, endDate, status: "open", seatsRemaining: 5, seatsTaken: 1, maxCapacity: 6, priceOverridePaise: null, departureType: "open_batch", bookingCutoffAt: "2027-01-01T00:00:00+05:30", isPublished: true })),
    }) as unknown as TripWithDetails;
  const now = Date.parse("2026-12-21T10:00:00+05:30");
  // 9 Jan 2027 is a Saturday, 12 Jan a Tuesday.
  const a = trip("a", { title: "Kumara Parvatha Trek", durationDays: 3, durationNights: 2 }, [["2027-01-12", "2027-01-14"], ["2027-01-15", "2027-01-17"]], 700_000);
  const b = trip("b", { title: "Gokarna Beach", durationDays: 1, durationNights: 0 }, [["2027-01-09", "2027-01-09"]], 300_000);

  it("knows weekends", () => {
    expect(touchesWeekend("2027-01-08", "2027-01-10")).toBe(true);
    expect(touchesWeekend("2027-01-12", "2027-01-14")).toBe(false);
  });
  it("filters by length, days and kind", () => {
    const ids = (f: (typeof QUICK_FILTERS)[number]["id"]) => [a, b].filter((t) => applyQuickFilter(t, f, now)).map((t) => t.trip.id);
    expect(ids("one-day")).toEqual(["b"]);
    expect(ids("3d2n")).toEqual(["a"]);
    expect(ids("trek")).toEqual(["a"]);
    expect(ids("beach")).toEqual(["b"]);
    expect(ids("weekday")).toEqual(["a"]);
    // Weekend shows the weekend date of a trip that also runs midweek.
    expect(applyQuickFilter(a, "weekend", now)?.departures.map((d) => d.startDate)).toEqual(["2027-01-15"]);
  });
  it("sorts by date and price", () => {
    const order = (s: Parameters<typeof sortTrips>[1]) => sortTrips([a, b], s, now).map((t) => t.trip.id);
    expect(order("date")).toEqual(["b", "a"]);
    expect(order("price-low")).toEqual(["b", "a"]);
    expect(order("price-high")).toEqual(["a", "b"]);
    expect(order("recommended")).toEqual(["a", "b"]);
  });
  it("the owner's ticked types win over the words", () => {
    expect(tripTags({ ...a.trip, extras: { ...NO_EXTRAS, tags: ["heritage"] } })).toEqual(["heritage"]);
  });
});

describe("trip facts and links from Admin", () => {
  it("keeps only complete questions and sensible numbers", () => {
    const e = mergeExtras({ trekKm: 12.5, altitudeM: -4, tags: ["trek", "nope"], faqs: [{ question: "Tents?", answer: "Yes" }, { question: "", answer: "x" }], cancellation: "bad" });
    expect(e).toEqual({ trekKm: 12.5, altitudeM: null, tags: ["trek"], faqs: [{ question: "Tents?", answer: "Yes" }], cancellation: [] });
    expect(mergeExtras(undefined)).toEqual(NO_EXTRAS);
  });
  it("stores Difficult the way the database allows", () => {
    expect(difficultyToDb("Difficult")).toBe("Active");
    expect(difficultyFromDb("Active")).toBe("Difficult");
    expect(difficultyFromDb(difficultyToDb("Moderate"))).toBe("Moderate");
  });
  it("accepts showing many dates at once and confirming one", () => {
    const id = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
    expect(contentActionSchema.safeParse({ action: "departure.publish", data: { ids: [id], isPublished: true } }).success).toBe(true);
    expect(contentActionSchema.safeParse({ action: "departure.confirm", data: { id, isConfirmed: true } }).success).toBe(true);
  });
  it("banner links are pages of the site or https links", () => {
    for (const ok of ["/trips/hampi#book", "/trips?type=trek", "https://example.com/a"]) expect(isPageLink(ok), ok).toBe(true);
    for (const bad of ["javascript:alert(1)", "//evil.example", "http://example.com", "/a b", ""]) expect(isPageLink(bad), bad).toBe(false);
  });
  it("a story's picture opens its live trip, or the owner's link", () => {
    expect(blogCoverLink({ tripSlug: "hampi" }, ["hampi"])).toBe("/trips/hampi#book");
    expect(blogCoverLink({ tripSlug: "gone" }, ["hampi"])).toBeNull();
    expect(blogCoverLink({ tripSlug: "hampi", bannerLink: "/contact" }, ["hampi"])).toBe("/contact");
  });
});

describe("cards open wherever they are tapped", () => {
  it("each tap-anywhere card has exactly one main link to stretch", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["src/components/TripCard.tsx", "src/components/home/NextTripTicket.tsx", "src/app/(store)/offers/page.tsx", "src/app/(store)/karnataka/page.tsx", "src/app/(store)/private-car-trips/page.tsx", "src/app/(store)/karnataka-tour-packages/page.tsx"]) {
      const src = readFileSync(f, "utf8");
      expect(src.match(/card-tap(?!-)/g)?.length, f).toBe(1);
      expect(src.match(/card-tap-link/g)?.length, f).toBe(1);
    }
  });
});

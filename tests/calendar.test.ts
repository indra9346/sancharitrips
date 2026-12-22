import { describe, expect, it } from "vitest";
import { calendarDays, calendarDepartures, calendarMonths, monthWeeks, shortPrice } from "@/lib/calendar";
import type { TripWithDetails } from "@/lib/types";

const NOW = Date.parse("2026-12-22T06:00:00Z");
const dep = (id: string, start: string, end: string, extra: Record<string, unknown> = {}) => ({
  departureId: id, tripId: "t", departureCode: "", startDate: start, endDate: end, maxCapacity: 6, minOccupancy: 1,
  departureType: "open_batch", status: "open", bookingCutoffAt: "2027-12-31T00:00:00Z", preferenceDeadlineAt: "", priceOverridePaise: null,
  seatsTaken: 0, seatsRemaining: 6, ...extra,
});
const trip = (slug: string, deps: unknown[], extra: Record<string, unknown> = {}) =>
  ({
    trip: { id: slug, slug, title: slug, destination: "Hampi, Karnataka", durationDays: 3, durationNights: 2, basePricePaise: 759900, isSampleDemo: false, ...extra },
    itinerary: [], pickupPoints: [{ id: "p", tripId: slug, name: "Majestic", area: "", pickupTimeLabel: "10:00 PM", mapsUrl: null, isConfirmed: true, sortOrder: 1 }],
    departures: deps,
  }) as unknown as TripWithDetails;

describe("departure calendar", () => {
  const trips = [
    trip("hampi", [dep("a", "2027-01-08", "2027-01-10"), dep("b", "2027-01-15", "2027-01-17", { seatsRemaining: 2, seatsTaken: 4 }), dep("c", "2027-01-22", "2027-01-24", { seatsRemaining: 0 })]),
    trip("private", [dep("p", "2027-01-08", "2027-01-08", { departureType: "private_charter" })]),
    trip("free", [dep("f", "2027-01-09", "2027-01-09", { priceOverridePaise: 0 })]),
    trip("sample", [dep("s", "2027-01-09", "2027-01-09")], { isSampleDemo: true }),
    trip("past", [dep("old", "2026-12-01", "2026-12-02")]),
  ];
  it("leaves out private charters, free dates, sample trips and past dates", () => {
    expect(calendarDepartures(trips, NOW).map((d) => d.departureId)).toEqual(["a", "b", "c"]);
  });
  it("marks open, filling fast (2 or fewer) and sold out, and spans multi-day trips", () => {
    const days = calendarDays(calendarDepartures(trips, NOW), ["2027-01"]);
    expect(days.get("2027-01-08")).toMatchObject({ tone: "open", fromPaise: 759900 });
    expect(days.get("2027-01-15")?.tone).toBe("few");
    expect(days.get("2027-01-22")).toMatchObject({ tone: "full", fromPaise: null });
    expect(days.get("2027-01-09")?.ongoing.map((d) => d.departureId)).toEqual(["a"]);
    expect(days.get("2027-01-10")?.ongoing.map((d) => d.departureId)).toEqual(["a"]);
    expect(days.get("2027-01-11")).toBeUndefined();
  });
  it("months start on Monday and cover this month and the next two", () => {
    expect(calendarMonths(NOW)).toEqual(["2026-12", "2027-01", "2027-02"]);
    const w = monthWeeks("2027-01"); // 1 Jan 2027 is a Friday
    expect(w[0]).toEqual([null, null, null, null, "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(w.every((r) => r.length === 7)).toBe(true);
  });
  it("short prices for the small squares", () => {
    expect(shortPrice(149900)).toBe("₹1.5k");
    expect(shortPrice(500000)).toBe("₹5k");
    expect(shortPrice(99900)).toBe("₹999");
  });
});

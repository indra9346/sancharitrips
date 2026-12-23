import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getDemoState } from "@/lib/data/demo-store";
import { recoveredSettings, recoveredTrips } from "@/lib/data/recovered";
import { contentActionSchema } from "@/lib/admin/content-schemas";
import { DEFAULT_HOSTING, mergeHosting } from "@/lib/hosting";
import { translatePattern } from "@/lib/i18n/patterns";
import { whatsappBookingText, whatsappWithText } from "@/lib/whatsapp-booking";
import { DEFAULT_MAINTENANCE, backLine, maintenanceState, mergeMaintenance } from "@/lib/maintenance";

const at = (iso: string) => Date.parse(iso);

describe("maintenance notice", () => {
  it("automatic: shows and pauses booking only while the database is not answering", () => {
    expect(maintenanceState(DEFAULT_MAINTENANCE, true)).toEqual({ show: true, paused: true });
    expect(maintenanceState(DEFAULT_MAINTENANCE, false)).toEqual({ show: false, paused: false });
  });
  it("by hand: shows any time; booking stays open if the team wants", () => {
    expect(maintenanceState({ ...DEFAULT_MAINTENANCE, mode: "on" }, false)).toEqual({ show: true, paused: true });
    expect(maintenanceState({ ...DEFAULT_MAINTENANCE, mode: "on", pauseBooking: false }, false)).toEqual({ show: true, paused: false });
  });
  it("off: no notice, but booking still cannot run without the database", () => {
    expect(maintenanceState({ ...DEFAULT_MAINTENANCE, mode: "off" }, true)).toEqual({ show: false, paused: true });
  });
  it("counts the days in India time and never shows a day that has passed", () => {
    expect(backLine("2026-12-30", at("2026-12-23T10:00:00Z"))).toBe("Back in about 7 days");
    expect(backLine("2026-12-30", at("2026-12-28T18:29:00Z"))).toBe("Back in about 2 days");
    expect(backLine("2026-12-30", at("2026-12-28T18:31:00Z"))).toBe("Back in about 1 day");
    expect(backLine("2026-12-30", at("2027-01-05T00:00:00Z"))).toBe("Back very soon");
    expect(backLine("", at("2026-12-23T10:00:00Z"))).toBe("");
    expect(translatePattern("Back in about 7 days", (x) => x)).toContain("7 ದಿನಗಳಲ್ಲಿ");
  });
  it("damaged or older saved settings fall back safely", () => {
    expect(mergeMaintenance({ mode: "x", title: " ", backBy: "soon" })).toEqual(DEFAULT_MAINTENANCE);
    expect(mergeHosting({ plan: "pro" }).maintenance).toEqual(DEFAULT_MAINTENANCE);
  });
  it("Admin can save it, and a card from before it existed still saves", () => {
    const ok = (value: unknown) => contentActionSchema.safeParse({ action: "settings.save", data: { key: "hosting", value } }).success;
    const { maintenance, ...older } = DEFAULT_HOSTING;
    expect(ok({ ...older, maintenance: { ...maintenance, mode: "on" } })).toBe(true);
    expect(ok(older)).toBe(true);
    expect(ok({ ...older, maintenance: { ...maintenance, title: "" } })).toBe(false);
  });
});

describe("booking over WhatsApp while booking is paused", () => {
  it("writes the trip, date, seats, pickup and price into the message", () => {
    const text = whatsappBookingText({ trip: { title: "Udupi & Coast", slug: "udupi-slow-coast" }, departure: { startDate: "2027-01-09", endDate: "2027-01-10", departureType: "private_charter" }, seats: 2, wholeCar: false, pickup: "Majestic", totalPaise: 1319800 });
    for (const part of ["Udupi & Coast", "9", "Jan", "Seats: 2", "(private whole-car date)", "Pickup: Majestic", "13,198", "/trips/udupi-slow-coast"]) expect(text).toContain(part);
    const url = new URL(whatsappWithText("https://wa.me/911234567890?text=old", text));
    expect(url.pathname).toBe("/911234567890");
    expect(url.searchParams.get("text")).toBe(text);
  });
});

describe("last-resort copy of the real trips", () => {
  const trips = recoveredTrips().data;
  it("holds the 31 real trips, whole, with no sample trip among them", () => {
    expect(trips).toHaveLength(31);
    expect(new Set(trips.map((t) => t.trip.slug)).size).toBe(31);
    expect(trips.some((t) => ["chikmagalur-coffee-trails", "gokarna-coastal-headlands", "hampi-boulders-and-ruins"].includes(t.trip.slug))).toBe(false);
    for (const t of trips) {
      expect(t.trip.isPublished).toBe(true);
      expect(t.trip.basePricePaise).toBeGreaterThan(0);
      expect(t.pickupPoints.length).toBeGreaterThan(0);
      expect(t.itinerary.length).toBeGreaterThan(0);
      expect(t.itinerary.every((d) => d.tripId === t.trip.id && d.title && d.description)).toBe(true);
      expect(t.departures.every((d) => d.tripId === t.trip.id && d.seatsTaken + d.seatsRemaining === d.maxCapacity)).toBe(true);
    }
  });
  it("needs nothing from Supabase: every photo is in public/", () => {
    const text = JSON.stringify([trips, recoveredSettings(getDemoState().settings).data]);
    expect(text).not.toMatch(/[a-z0-9]+\.supabase\.co\//);
    const photos = new Set(text.match(/\/recovered\/[^"\\]+/g));
    expect(photos.size).toBeGreaterThan(40);
    expect([...photos].filter((p) => !existsSync(`public${p}`))).toEqual([]);
  });
  it("keeps the real WhatsApp number and shows no owner-only placeholder contact", () => {
    const s = recoveredSettings(getDemoState().settings).data;
    expect(s.socialLinks.whatsappNumber).toMatch(/^91\d{10}$/);
    expect(s.brandIdentity.supportEmail).toContain("@");
    expect(JSON.stringify([s.legalDrafts, s.faqs, s.brandIdentity.registeredAddress, s.brandIdentity.supportHours])).not.toMatch(/DRAFT|\[Owner|Sample/);
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import { advanceAmountPaise, advanceTerms, assertAdvanceAvailable, calculateBookingPricing } from "@/lib/currency";
import { getDemoState, resetDemoStateForTests, reserveSeatsDemo } from "@/lib/data/demo-store";
import { reservedSeatTravelers } from "@/lib/traveler-details";

const POLICY = { allowDepositCheckout: false, depositPercent: 30, balanceDueDaysBefore: 7, taxRatePercent: 0 };
/** 26 Nov 2026, 5 pm in India. */
const NOW = Date.parse("2026-11-26T17:00:00+05:30");

describe("full payment only: one rule everywhere", () => {
  it("30% of ₹4,999 is ₹1,500 now and ₹3,499 later (the audit's own example)", () => {
    const pricing = calculateBookingPricing({
      trip: { basePricePaise: 419_900, privateGroupPricePaise: 2_299_900, privateDiscountPercent: 10, depositPercent: 30, balanceDueDaysBefore: 7 },
      priceOverridePaise: 499_900,
      bookingMode: "batch_seats",
      seatsRequested: 1,
      payDepositOnly: true,
      bookingPolicy: POLICY,
    });
    expect(pricing.totalPaise).toBe(499_900);
    expect(pricing.payNowPaise).toBe(150_000);
    expect(pricing.balanceLaterPaise).toBe(349_900);
    expect(pricing.payNowPaise + pricing.balanceLaterPaise).toBe(pricing.totalPaise);
    expect(pricing.depositApplied).toBe(true);
  });

  it("the advance is always whole rupees, never more than the total, and adds up with the balance", () => {
    for (const total of [100, 9_900, 224_900, 399_900, 499_900, 999_800, 2_159_460, 2_299_900, 6_510_000]) {
      for (const percent of [10, 25, 30, 50, 90]) {
        const now = advanceAmountPaise(total, percent);
        expect(now % 100).toBe(0);
        expect(now).toBeLessThanOrEqual(total);
        // Never less than the plain percentage (rounded up, not down).
        expect(now).toBeGreaterThanOrEqual(Math.min(total, Math.floor((total * percent) / 100)));
      }
    }
    expect(advanceAmountPaise(6_510_000, 30)).toBe(1_953_000); // already whole rupees: unchanged
    expect(advanceAmountPaise(0, 30)).toBe(0);
  });

  it("paying in full never changes: the whole total is due now", () => {
    const pricing = calculateBookingPricing({
      trip: { basePricePaise: 499_900, privateGroupPricePaise: null, privateDiscountPercent: 0, depositPercent: 30, balanceDueDaysBefore: 7 },
      priceOverridePaise: null,
      bookingMode: "batch_seats",
      seatsRequested: 2,
      payDepositOnly: false,
      bookingPolicy: POLICY,
    });
    expect(pricing.payNowPaise).toBe(999_800);
    expect(pricing.balanceLaterPaise).toBe(0);
    expect(pricing.depositApplied).toBe(false);
  });

  it("is never offered, whatever the trip or the site settings say", () => {
    for (const allowDepositCheckout of [true, false]) {
      for (const tripDepositPercent of [null, 30, 50]) {
        const terms = advanceTerms({ tripDepositPercent, tripBalanceDueDaysBefore: 3, bookingPolicy: { ...POLICY, allowDepositCheckout }, startDate: "2027-03-18", now: NOW });
        expect(terms).toMatchObject({ available: false, percent: null, balanceDueDate: null, reason: "full_only" });
        expect(() => assertAdvanceAvailable(true, terms)).toThrow(/^ADVANCE_CLOSED: This trip takes the full amount/);
        expect(() => assertAdvanceAvailable(false, terms)).not.toThrow();
      }
    }
  });
});

describe("seat hold (preview store) follows the advance rule", () => {
  beforeEach(() => resetDemoStateForTests());

  const hold = (departureId: string, payDepositOnly: boolean) =>
    reserveSeatsDemo({
      departureId,
      userId: null,
      customerName: "Asha Rao",
      customerEmail: "asha@example.com",
      customerPhone: "+919800000001",
      bookingMode: "batch_seats",
      seatsRequested: 1,
      pickupPointId: null,
      payDepositOnly,
      paymentProvider: "upi",
      travelers: reservedSeatTravelers("Asha Rao", "+919800000001", 1),
      coTravelerPreference: "open_mixed",
      preferenceNotes: "",
      whatsappOptIn: false,
    });

  /** A date that takes bookings today, starting `days` from now. */
  function futureDeparture(days: number): string {
    const state = getDemoState();
    const dep = state.departures.find((d) => d.departureCode === "SAN-HMP-JAN08")!;
    const start = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
    dep.startDate = start;
    dep.endDate = start;
    dep.bookingCutoffAt = new Date(Date.now() + 3_600_000).toISOString();
    dep.status = "open";
    return dep.id;
  }

  it("a trip with no advance refuses a hold that asks for one, and holds the seat at full price", () => {
    const id = futureDeparture(40);
    expect(() => hold(id, true)).toThrow(/^ADVANCE_CLOSED/);
    const { booking } = hold(id, false);
    expect(booking.amountDuePaise).toBe(booking.totalPaise);
    expect(booking.balanceDueAt).toBeNull();
  });

  it("a trip that still has an old 30% advance saved takes the full amount too", () => {
    const id = futureDeparture(40);
    const state = getDemoState();
    const dep = state.departures.find((d) => d.id === id)!;
    state.trips.find((t) => t.id === dep.tripId)!.depositPercent = 30;
    state.settings.bookingPolicy.allowDepositCheckout = true;
    expect(() => hold(id, true)).toThrow(/^ADVANCE_CLOSED/);
    const { booking } = hold(id, false);
    expect(booking.amountDuePaise).toBe(booking.totalPaise);
  });
});

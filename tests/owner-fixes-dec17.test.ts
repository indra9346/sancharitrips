import { describe, expect, it } from "vitest";
import { shortenAtWord } from "@/lib/ad-ticker";
import { calculateBookingPricing } from "@/lib/currency";
import { couponCustomerMessage, paymentErrorMessage } from "@/lib/payments/upi";
import { clockMinutes, duplicatePickupPlaces, formatPickupTime, pickupTimeConflicts } from "@/lib/pickup";
import { clearDaysBetween, scheduleWarnings, summarizeDates, type ScheduleDate } from "@/lib/schedule-guard";
import { percentOff, seatPricePaise, strikePricePaise, tripPriceInfo } from "@/lib/trip-price";
import { departureSaveSchema, tripSaveSchema } from "@/lib/admin/content-schemas";
import type { PickupPoint, SiteSettings } from "@/lib/types";

const FUTURE = "2099-01-28";
const dep = (over: Partial<Parameters<typeof tripPriceInfo>[1][number]> = {}) => ({
  status: "open" as const,
  bookingCutoffAt: "2099-01-25T12:30:00Z",
  startDate: FUTURE,
  seatsRemaining: 6,
  priceOverridePaise: null,
  ...over,
});

describe("1. offer (crossed-out) price", () => {
  const udupi = { basePricePaise: 659900, offerPricePaise: 809900 };

  it("Udupi: ₹8,099 crossed out, ₹6,599 current, 18% off", () => {
    const info = tripPriceInfo(udupi, [dep()]);
    expect(info.fromPaise).toBe(659900);
    expect(info.strikePaise).toBe(809900);
    expect(percentOff(info.strikePaise, info.fromPaise)).toBe(18);
  });

  it("no badge and no strike when the offer price is blank", () => {
    const info = tripPriceInfo({ basePricePaise: 659900, offerPricePaise: null }, [dep()]);
    expect(info.strikePaise).toBeNull();
    expect(percentOff(info.strikePaise, info.fromPaise)).toBeNull();
  });

  it("never shows a strike price that is not above what is charged", () => {
    expect(strikePricePaise({ basePricePaise: 500000, offerPricePaise: 450000 }, null, 500000)).toBeNull();
    // A date priced above the trip's offer price shows no fake discount.
    expect(strikePricePaise({ basePricePaise: 500000, offerPricePaise: 600000 }, { priceOverridePaise: 650000 }, 650000)).toBeNull();
    // A date's own offer price wins over the trip's.
    expect(strikePricePaise({ basePricePaise: 500000, offerPricePaise: 600000 }, { priceOverridePaise: null, offerPricePaise: 700000 }, 500000)).toBe(700000);
  });

  it("booking always charges the seat price, never the offer price", () => {
    const policy = { allowDepositCheckout: false, depositPercent: 30, balanceDueDaysBefore: 7, privateGroupDiscountPercent: 10, taxRatePercent: 0 } as unknown as SiteSettings["bookingPolicy"];
    const pricing = calculateBookingPricing({
      trip: { ...udupi, privateGroupPricePaise: null, privateDiscountPercent: 0, depositPercent: null, balanceDueDaysBefore: 7 },
      priceOverridePaise: null,
      bookingMode: "batch_seats",
      seatsRequested: 1,
      payDepositOnly: false,
      bookingPolicy: policy,
    });
    expect(pricing.totalPaise).toBe(659900);
    expect(seatPricePaise(udupi, { priceOverridePaise: null })).toBe(659900);
  });

  it("admin refuses an offer price that is not higher than the seat price", () => {
    const base = {
      title: "Udupi Slow Coast",
      slug: "udupi-slow-coast",
      destination: "Udupi, Karnataka",
      region: "Coast",
      tagline: "Slow coast weekend",
      summary: "A slow coastal weekend from Bengaluru.",
      durationDays: 2,
      durationNights: 1,
      difficulty: "Easy",
      vibe: "Coast",
      basePricePaise: 659900,
      privateGroupPricePaise: null,
      privateDiscountPercent: 10,
      depositPercent: null,
      balanceDueDaysBefore: 7,
      pickupCity: "Bengaluru",
      heroImageUrl: "/media/hero.jpg",
      galleryUrls: [],
      videoLinks: [],
      inclusions: [],
      exclusions: [],
      accommodationNotes: "",
      packingList: [],
      safetyNotes: "",
      accessibilityNotes: "",
      isSampleDemo: false,
      isPublished: true,
      sortOrder: 1,
    };
    expect(tripSaveSchema.safeParse({ ...base, offerPricePaise: 600000 }).success).toBe(false);
    expect(tripSaveSchema.safeParse({ ...base, offerPricePaise: 809900 }).success).toBe(true);
    expect(tripSaveSchema.safeParse({ ...base, offerPricePaise: null }).success).toBe(true);
    const d = {
      tripId: "11111111-1111-4111-8111-111111111111",
      departureCode: "SAN-UDU-JAN28",
      startDate: FUTURE,
      endDate: "2099-01-29",
      maxCapacity: 6,
      minOccupancy: 4,
      departureType: "open_batch",
      bookingCutoffAt: "2099-01-26T12:30:00Z",
      preferenceDeadlineAt: "2099-01-25T12:30:00Z",
      priceOverridePaise: 700000,
      isPublished: true,
    };
    expect(departureSaveSchema.safeParse({ ...d, offerPricePaise: 650000 }).success).toBe(false);
    expect(departureSaveSchema.safeParse({ ...d, offerPricePaise: 900000 }).success).toBe(true);
  });
});

describe("3 & 7. Dates & seats summary and schedule warnings", () => {
  const d = (over: Partial<ScheduleDate>): ScheduleDate & { tripPublished: boolean } => ({
    tripId: "t1",
    startDate: "2099-01-10",
    endDate: "2099-01-11",
    isPublished: true,
    status: "open",
    maxCapacity: 6,
    seatsTaken: 0,
    minOccupancy: 4,
    priceOverridePaise: null,
    tripPublished: true,
    ...over,
  });

  it("summary counts exactly the rows", () => {
    const rows = [
      d({ departureId: "a" }),
      d({ departureId: "b", seatsTaken: 6, status: "sold_out" }),
      d({ departureId: "c", isPublished: false }),
      d({ departureId: "d", seatsTaken: 2 }),
    ];
    expect(summarizeDates(rows, "2099-01-01")).toEqual({ total: 4, shown: 3, hidden: 1, full: 1, seatsOpen: 6 + 0 + 4 });
  });

  it("warns on overlap and on fewer than 3 clear days, not on a good gap", () => {
    const others = [d({ departureId: "x", tripTitle: "Hampi", startDate: "2099-01-10", endDate: "2099-01-12" })];
    const overlap = scheduleWarnings(d({ startDate: "2099-01-12", endDate: "2099-01-13" }), others, null);
    expect(overlap.map((w) => w.kind)).toContain("overlap");
    const tight = scheduleWarnings(d({ startDate: "2099-01-14", endDate: "2099-01-15" }), others, null);
    expect(tight.map((w) => w.kind)).toEqual(["gap"]);
    expect(clearDaysBetween("2099-01-12", "2099-01-14")).toBe(1);
    expect(scheduleWarnings(d({ startDate: "2099-01-16", endDate: "2099-01-17" }), others, null)).toEqual([]);
    // Hidden or cancelled dates don't block the car.
    expect(scheduleWarnings(d({ startDate: "2099-01-11", endDate: "2099-01-11" }), [{ ...others[0], status: "cancelled" }], null)).toEqual([]);
  });

  it("warns when a date's price differs from the trip price and when minimums differ", () => {
    const w = scheduleWarnings(d({ tripId: "t2", priceOverridePaise: 549900, minOccupancy: 5 }), [d({ departureId: "y", tripId: "t2", startDate: "2099-03-01", endDate: "2099-03-02", minOccupancy: 3 })], 509900);
    expect(w.map((x) => x.kind).sort()).toEqual(["min_travellers", "price"]);
  });
});

describe("4. offers: no mid-word cut", () => {
  it("shortens at a word boundary with …", () => {
    const out = shortenAtWord("Fasten your seatbelt your next journey just got a whole lot cheaper with Sanchari", 40);
    expect(out.length).toBeLessThanOrEqual(40);
    expect(out.endsWith("…")).toBe(true);
    expect("Fasten your seatbelt your next journey just got a whole lot cheaper with Sanchari".startsWith(out.slice(0, -1))).toBe(true);
    expect(out.slice(0, -1).split(" ").every((w) => "Fasten your seatbelt your next journey just got".split(" ").includes(w))).toBe(true);
    expect(shortenAtWord("Short line", 40)).toBe("Short line");
  });
});

describe("5. coupon messages at checkout", () => {
  it("words the database refusals plainly", () => {
    expect(paymentErrorMessage("COUPON_EXPIRED: This coupon has expired.", "x")).toBe("This code has ended.");
    expect(paymentErrorMessage("COUPON_MIN_ORDER: This coupon needs a booking of at least ₹5999.", "x")).toBe(
      "Minimum booking ₹5,999 for this code. Add seats or remove the code."
    );
    expect(couponCustomerMessage("COUPON_OTHER_TRIP: This coupon is for a different trip.")).toBe("This code can't be used on this trip.");
    expect(couponCustomerMessage("SEAT_TAKEN: x")).toBeNull();
  });
});

describe("6. pick-up times", () => {
  const p = (name: string, time: string): PickupPoint => ({ id: name, tripId: "t", name, area: "Bengaluru", pickupTimeLabel: time, mapsUrl: null, isConfirmed: false, sortOrder: 1 });

  it("formats times consistently", () => {
    expect(formatPickupTime("5:10Am")).toBe("5:10 AM");
    expect(formatPickupTime("05:45 AM (Draft)")).toBe("5:45 AM (Draft)");
    expect(formatPickupTime("12:00am")).toBe("12:00 AM (midnight)");
    expect(formatPickupTime("11:00pm")).toBe("11:00 PM");
    expect(clockMinutes("Shared on WhatsApp")).toBeNull();
  });

  it("finds day text that names a different departure time, and duplicate stops", () => {
    const pickups = [p("Indiranagar", "05:00AM"), p("MG Road", "05:15 AM")];
    const c = pickupTimeConflicts(
      [{ dayNumber: 1, title: "Day 1", description: "Depart Bengaluru early (05:30 AM) via Hassan. Lunch at 1:00 PM.", travelBufferNotes: "" }],
      pickups
    );
    expect(c).toHaveLength(1);
    expect(c[0].time).toBe("5:30 AM");
    expect(duplicatePickupPlaces([p("Yashwanthpur Metro station", "12:00am"), p("Yeshwanthpur Metro / Goraguntepalya", "06:30 AM")])).toHaveLength(1);
  });
});

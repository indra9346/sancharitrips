import { isBookable } from "@/lib/departure-rules";
import type { PublicDepartureAvailability, Trip } from "@/lib/types";

/** The prices a visitor can actually book for a trip right now (SEO plan §4.4, owner fact F2). */
export interface TripPriceInfo {
  /** The "From" price shown on the page, the cards, the search snippet and the structured data. */
  fromPaise: number;
  lowPaise: number;
  highPaise: number;
  /** Bookable dates with a seat open. */
  offerCount: number;
  /** At least one date can be booked now with a seat open. */
  bookable: boolean;
  /**
   * The crossed-out price that goes with `fromPaise` (Admin → Trips → Prices, or that date's own
   * offer price). Null when none is set or it is not above the current price. Display only.
   */
  strikePaise: number | null;
}

type PriceTrip = Pick<Trip, "basePricePaise"> & Partial<Pick<Trip, "offerPricePaise">>;
type PriceDeparture = Pick<PublicDepartureAvailability, "priceOverridePaise"> & Partial<Pick<PublicDepartureAvailability, "offerPricePaise">>;

/** What one seat on this date costs. The ONLY price ever charged (the offer price never is). */
export function seatPricePaise(trip: Pick<Trip, "basePricePaise">, dep: Pick<PublicDepartureAvailability, "priceOverridePaise"> | null | undefined): number {
  return dep?.priceOverridePaise ?? trip.basePricePaise;
}

/**
 * The crossed-out price to show beside `currentPaise`: the date's own offer price, else the trip's.
 * Shown only when it is really higher than what the visitor pays, so a date priced above the
 * trip's offer price never shows a fake "discount".
 */
export function strikePricePaise(trip: PriceTrip, dep: PriceDeparture | null | undefined, currentPaise: number): number | null {
  const offer = dep?.offerPricePaise ?? trip.offerPricePaise ?? null;
  if (offer === null || !Number.isFinite(offer) || !Number.isFinite(currentPaise) || currentPaise <= 0) return null;
  return offer > currentPaise ? offer : null;
}

/** "18" for ₹8,099 → ₹6,599: rounded down, so the badge never promises more than the real saving. */
export function percentOff(strikePaise: number | null, currentPaise: number): number | null {
  if (strikePaise === null || !(strikePaise > currentPaise) || currentPaise <= 0) return null;
  const pct = Math.floor(((strikePaise - currentPaise) / strikePaise) * 100);
  return pct >= 1 ? pct : null;
}

/**
 * "From" = the lowest price of a date that can be booked now with a seat open (a date's own
 * price when set, else the trip price). Only when no such date exists is the trip's base price
 * shown, so the page never says "From ₹4,199" while the only open date costs ₹4,999.
 */
export function tripPriceInfo(
  trip: PriceTrip,
  departures: readonly (Pick<PublicDepartureAvailability, "status" | "bookingCutoffAt" | "startDate" | "seatsRemaining" | "priceOverridePaise"> &
    Partial<Pick<PublicDepartureAvailability, "offerPricePaise">>)[],
  now: number = Date.now()
): TripPriceInfo {
  const open = departures
    .filter((d) => isBookable(d, now) && d.seatsRemaining > 0)
    .map((d) => ({ d, price: seatPricePaise(trip, d) }))
    .filter((x) => Number.isFinite(x.price) && x.price > 0);
  if (open.length === 0) {
    const base = trip.basePricePaise;
    return { fromPaise: base, lowPaise: base, highPaise: base, offerCount: 0, bookable: false, strikePaise: strikePricePaise(trip, null, base) };
  }
  const prices = open.map((x) => x.price);
  const low = Math.min(...prices);
  // The cheapest date's own offer price goes with the "From" price (the trip's when it has none).
  const cheapest = open.find((x) => x.price === low)!;
  return {
    fromPaise: low,
    lowPaise: low,
    highPaise: Math.max(...prices),
    offerCount: prices.length,
    bookable: true,
    strikePaise: strikePricePaise(trip, cheapest.d, low),
  };
}

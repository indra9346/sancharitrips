import { calculateBookingPricing } from "@/lib/currency";
import { isBookable } from "@/lib/departure-rules";
import type { PublicDepartureAvailability, SiteSettings, Trip } from "@/lib/types";

/**
 * The facts every page shows about a trip's dates and seats, worked out in one place: the home
 * page, the trip cards, the trip page, the booking box and the phone booking bar all read these,
 * so a visitor never sees "6 seats" on one screen and "4 seats" on the next.
 */

type DateFacts = Pick<PublicDepartureAvailability, "status" | "bookingCutoffAt" | "startDate" | "seatsRemaining">;

const byStart = <T extends { startDate: string }>(a: T, b: T) => a.startDate.localeCompare(b.startDate);

/** The earliest date a visitor can book right now with a seat still free. */
export function nextOpenDeparture<T extends DateFacts>(departures: readonly T[], now: number = Date.now()): T | null {
  return [...departures].filter((d) => isBookable(d, now) && d.seatsRemaining > 0).sort(byStart)[0] ?? null;
}

/** The earliest date still taking bookings, even when it is full (then only the waitlist is open). */
export function nextListedDeparture<T extends DateFacts>(departures: readonly T[], now: number = Date.now()): T | null {
  return nextOpenDeparture(departures, now) ?? [...departures].filter((d) => isBookable(d, now)).sort(byStart)[0] ?? null;
}

/**
 * Trips with a date still taking bookings (nearest date first), and trips whose dates have all
 * passed or that have none yet ("Re-opening soon"). Nothing is deleted: a trip moves back by
 * itself as soon as the owner adds a new date.
 */
export function splitByDate<T extends { departures: readonly DateFacts[] }>(trips: readonly T[], now: number = Date.now()): { open: T[]; later: T[] } {
  const dated = trips.map((t) => ({ t, d: nextListedDeparture(t.departures, now) }));
  return {
    open: dated.filter((x) => x.d).sort((a, b) => byStart(a.d!, b.d!)).map((x) => x.t),
    later: dated.filter((x) => !x.d).map((x) => x.t),
  };
}

export type SeatTone = "open" | "few" | "full";

/** Two seats or fewer left on a date = "Filling fast". */
export const FILLING_FAST_AT = 2;

/**
 * Seats left in plain words, the same wording on every page. A date nobody has booked yet reads
 * "6 seats open" (never "6 of 6"); after that "4 of 6 seats open", then "Only 2 seats left".
 */
export function seatSummary(d: Pick<PublicDepartureAvailability, "seatsRemaining" | "maxCapacity">): { tone: SeatTone; label: string } {
  const left = Math.max(0, d.seatsRemaining);
  if (left === 0) return { tone: "full", label: "Sold out" };
  if (left <= FILLING_FAST_AT) return { tone: "few", label: `Only ${left} ${left === 1 ? "seat" : "seats"} left` };
  return { tone: "open", label: left >= d.maxCapacity ? `${left} seats open` : `${left} of ${d.maxCapacity} seats open` };
}

export type DateStatusKey = "available" | "confirmed" | "filling_fast" | "sold_out";
export const DATE_STATUS_LABEL: Record<DateStatusKey, string> = {
  available: "Available",
  confirmed: "Confirmed departure",
  filling_fast: "Filling fast",
  sold_out: "Sold out",
};

/**
 * The status of a date. Sold out and Filling fast come from the seats by themselves; Confirmed is
 * set by the owner. A confirmed date that is filling fast says both.
 */
export function dateStatuses(d: Pick<PublicDepartureAvailability, "seatsRemaining" | "isConfirmed">): { key: DateStatusKey; label: string }[] {
  const keys: DateStatusKey[] =
    d.seatsRemaining <= 0
      ? ["sold_out"]
      : [...(d.isConfirmed ? (["confirmed"] as const) : []), ...(d.seatsRemaining <= FILLING_FAST_AT ? (["filling_fast"] as const) : d.isConfirmed ? [] : (["available"] as const))];
  return keys.map((key) => ({ key, label: DATE_STATUS_LABEL[key] }));
}

const MONTH_INDEX: Record<string, number> = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, SEPT: 9, OCT: 10, NOV: 11, DEC: 12,
};

/**
 * Does a date code such as "SAN-CKM-DEC04" agree with the day the trip leaves?
 * true / false when the code carries a month and day, null when it carries none (nothing to check).
 */
export function departureCodeAgrees(code: string, startDate: string): boolean | null {
  const match = /(?:^|[^A-Za-z])(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEPT?|OCT|NOV|DEC)[-_ ]?(\d{1,2})(?!\d)/i.exec(code ?? "");
  const date = /^(\d{4})-(\d{2})-(\d{2})/.exec(startDate ?? "");
  if (!match || !date) return null;
  return MONTH_INDEX[match[1].toUpperCase()] === Number(date[2]) && Number(match[2]) === Number(date[3]);
}

/** The code with its month and day replaced by the real ones: what staff should rename it to. */
export function suggestedDepartureCode(code: string, startDate: string): string | null {
  if (departureCodeAgrees(code, startDate) !== false) return null;
  const date = /^(\d{4})-(\d{2})-(\d{2})/.exec(startDate);
  if (!date) return null;
  const month = Object.keys(MONTH_INDEX).find((k) => MONTH_INDEX[k] === Number(date[2]) && k.length === 3);
  if (!month) return null;
  return code.replace(/(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEPT?|OCT|NOV|DEC)([-_ ]?)(\d{1,2})(?!\d)/i, (_m, _mon, sep: string) => `${month}${sep}${date[3]}`);
}

/**
 * The code visitors may see. A code that names another day than the trip's own date is left out
 * (the date itself is always shown), so nobody reads "NOV27" beside "4–6 Dec".
 */
export function visibleDepartureCode(d: Pick<PublicDepartureAvailability, "departureCode" | "startDate">): string | null {
  return departureCodeAgrees(d.departureCode, d.startDate) === false ? null : d.departureCode;
}

/** Can the whole car still be booked on this date (nobody has a seat yet)? */
export function wholeCarOpen(d: Pick<PublicDepartureAvailability, "seatsTaken" | "maxCapacity" | "status" | "bookingCutoffAt" | "startDate">, now: number = Date.now()): boolean {
  return d.seatsTaken === 0 && d.maxCapacity === 6 && isBookable(d, now);
}

/** What the whole car costs on a date: the same sum the booking box and the server work out. */
export function wholeCarPricePaise(
  trip: Pick<Trip, "basePricePaise" | "privateGroupPricePaise" | "privateDiscountPercent" | "depositPercent" | "balanceDueDaysBefore">,
  d: Pick<PublicDepartureAvailability, "priceOverridePaise">,
  bookingPolicy: Pick<SiteSettings["bookingPolicy"], "taxRatePercent" | "allowDepositCheckout" | "depositPercent" | "balanceDueDaysBefore">
): number {
  return calculateBookingPricing({
    trip,
    priceOverridePaise: d.priceOverridePaise,
    bookingMode: "private_vehicle",
    seatsRequested: 6,
    payDepositOnly: false,
    bookingPolicy,
  }).totalPaise;
}

/**
 * The first lines of the owner's own "Included" list for a trip card, in their words.
 * Nothing is reworded or summarised; a bracketed aside is dropped only to keep a line short.
 */
export function inclusionHighlights(inclusions: readonly string[], max = 2): { shown: string[]; more: number } {
  const items = inclusions
    .map((s) => s.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim().replace(/[.;,]+$/, ""))
    .filter((s) => s.length > 1);
  const shown = items.slice(0, Math.max(0, max));
  return { shown, more: items.length - shown.length };
}

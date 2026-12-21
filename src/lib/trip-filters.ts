import { isBookable } from "@/lib/departure-rules";
import { nextOpenDeparture } from "@/lib/trip-facts";
import { TRIP_TAG_LABELS, TRIP_TAGS, tripTags, type TripTag } from "@/lib/trip-extras";
import { tripPriceInfo } from "@/lib/trip-price";
import type { TripWithDetails } from "@/lib/types";

/** Quick filters above the trip list: length, weekend / weekday dates, and the kind of trip. */
export const QUICK_FILTERS = [
  { id: "one-day", label: "1 Day" },
  { id: "weekend", label: "Weekend" },
  { id: "weekday", label: "Weekday" },
  { id: "2d1n", label: "2D/1N" },
  { id: "3d2n", label: "3D/2N" },
  ...TRIP_TAGS.map((t) => ({ id: t, label: TRIP_TAG_LABELS[t] })),
] as const;
export type QuickFilter = (typeof QUICK_FILTERS)[number]["id"];

const DAY = 86_400_000;
/** Does the date range touch a Saturday or a Sunday? */
export function touchesWeekend(startDate: string, endDate: string): boolean {
  const from = Date.parse(`${startDate.slice(0, 10)}T00:00:00Z`);
  const to = Date.parse(`${endDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return false;
  for (let t = from; t <= to && t < from + 7 * DAY; t += DAY) if ([0, 6].includes(new Date(t).getUTCDay())) return true;
  return false;
}

/**
 * The trip as this filter should show it, or null when it does not fit. Weekend / Weekday keep only
 * the dates that fit, so the card shows a date the visitor asked for, not simply the next one.
 */
export function applyQuickFilter(item: TripWithDetails, filter: QuickFilter, now: number = Date.now()): TripWithDetails | null {
  const { durationDays: d, durationNights: n } = item.trip;
  switch (filter) {
    case "one-day":
      return d === 1 ? item : null;
    case "2d1n":
      return d === 2 && n === 1 ? item : null;
    case "3d2n":
      return d === 3 && n === 2 ? item : null;
    case "weekend":
    case "weekday": {
      const departures = item.departures.filter((x) => isBookable(x, now) && touchesWeekend(x.startDate, x.endDate) === (filter === "weekend"));
      return departures.length > 0 ? { ...item, departures } : null;
    }
    default:
      return tripTags(item.trip).includes(filter as TripTag) ? item : null;
  }
}

export const TRIP_SORTS = [
  { value: "recommended", label: "Recommended" },
  { value: "date", label: "Nearest date" },
  { value: "price-low", label: "Price: low to high" },
  { value: "price-high", label: "Price: high to low" },
] as const;
export type TripSort = (typeof TRIP_SORTS)[number]["value"];

export function sortTrips(items: TripWithDetails[], sort: TripSort, now: number = Date.now()): TripWithDetails[] {
  if (sort === "recommended") return items;
  const key = (t: TripWithDetails) => (sort === "date" ? (nextOpenDeparture(t.departures, now)?.startDate ?? "9999") : tripPriceInfo(t.trip, t.departures).fromPaise);
  return items
    .map((item, i) => ({ item, i, k: key(item) }))
    .sort((a, b) => {
      const c = a.k < b.k ? -1 : a.k > b.k ? 1 : 0;
      return (sort === "price-high" ? -c : c) || a.i - b.i;
    })
    .map((x) => x.item);
}

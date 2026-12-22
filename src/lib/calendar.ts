import { isBookable, istTodayISO } from "@/lib/departure-rules";
import { FILLING_FAST_AT } from "@/lib/trip-facts";
import type { TripWithDetails } from "@/lib/types";

/**
 * The departure calendar (/calendar and the Calendar view on /trips). Built from exactly the
 * same trips and dates as the trip list, so prices, seats and status always agree with it.
 * Dates the website hides never reach here (they are left out before any page gets them); private
 * whole-car charters, free ₹0 dates (creator specials) and sample trips are left out as well.
 */
export type DayTone = "open" | "few" | "full" | "closed";

export interface CalendarDeparture {
  departureId: string;
  tripSlug: string;
  tripTitle: string;
  place: string;
  days: number;
  nights: number;
  startDate: string;
  endDate: string;
  pricePaise: number;
  seatsRemaining: number;
  maxCapacity: number;
  tone: DayTone;
  womenOnly: boolean;
  pickups: { name: string; time: string }[];
}

export interface CalendarDay {
  date: string;
  /** Departures that leave this day. */
  starting: CalendarDeparture[];
  /** Multi-day trips under way this day (left earlier). */
  ongoing: CalendarDeparture[];
  /** Lowest price among the open departures leaving this day. */
  fromPaise: number | null;
  /** Best status among the departures leaving this day. */
  tone: DayTone | null;
}

const RANK: Record<DayTone, number> = { open: 0, few: 1, full: 2, closed: 3 };

export function calendarDepartures(trips: readonly TripWithDetails[], now: number = Date.now()): CalendarDeparture[] {
  const today = istTodayISO(now);
  return trips
    .filter((t) => !t.trip.isSampleDemo)
    .flatMap((t) =>
      t.departures
        .filter((d) => d.departureType !== "private_charter" && d.status !== "cancelled" && d.status !== "completed" && d.startDate.slice(0, 10) >= today)
        .map((d): CalendarDeparture => {
          const pricePaise = d.priceOverridePaise ?? t.trip.basePricePaise;
          const tone: DayTone = !isBookable(d, now) ? "closed" : d.seatsRemaining <= 0 ? "full" : d.seatsRemaining <= FILLING_FAST_AT ? "few" : "open";
          return {
            departureId: d.departureId,
            tripSlug: t.trip.slug,
            tripTitle: t.trip.title,
            place: t.trip.destination.split(",")[0].trim(),
            days: t.trip.durationDays,
            nights: t.trip.durationNights,
            startDate: d.startDate.slice(0, 10),
            endDate: (d.endDate || d.startDate).slice(0, 10),
            pricePaise,
            seatsRemaining: Math.max(0, d.seatsRemaining),
            maxCapacity: d.maxCapacity,
            tone,
            womenOnly: d.departureType === "women_only",
            pickups: [...t.pickupPoints].sort((a, b) => a.sortOrder - b.sortOrder).map((p) => ({ name: p.name, time: p.pickupTimeLabel })),
          };
        })
        .filter((d) => d.pricePaise > 0)
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.pricePaise - b.pricePaise);
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};

/** "2027-01" → the weeks of that month, Monday first; days of other months are null. */
export function monthWeeks(month: string): (string | null)[][] {
  const first = new Date(`${month}-01T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7; // Monday = 0
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** The months the calendar offers: this one and the next two. */
export function calendarMonths(now: number = Date.now()): string[] {
  const [y, m] = istTodayISO(now).split("-").map(Number);
  return [0, 1, 2].map((k) => {
    const d = new Date(Date.UTC(y, m - 1 + k, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

/** Every day of the given months with what leaves and what is under way. */
export function calendarDays(deps: readonly CalendarDeparture[], months: readonly string[]): Map<string, CalendarDay> {
  const map = new Map<string, CalendarDay>();
  const day = (date: string) => {
    let d = map.get(date);
    if (!d) map.set(date, (d = { date, starting: [], ongoing: [], fromPaise: null, tone: null }));
    return d;
  };
  const inRange = (date: string) => months.includes(date.slice(0, 7));
  for (const dep of deps) {
    if (inRange(dep.startDate)) {
      const d = day(dep.startDate);
      d.starting.push(dep);
      if (dep.tone !== "closed" && dep.tone !== "full") d.fromPaise = d.fromPaise === null ? dep.pricePaise : Math.min(d.fromPaise, dep.pricePaise);
      if (d.tone === null || RANK[dep.tone] < RANK[d.tone]) d.tone = dep.tone;
    }
    for (let date = addDays(dep.startDate, 1), n = 0; date <= dep.endDate && n < 14; date = addDays(date, 1), n++) {
      if (inRange(date)) day(date).ongoing.push(dep);
    }
  }
  return map;
}

/** ₹1,499 → "₹1.5k" for the small calendar squares. */
export function shortPrice(paise: number): string {
  const r = Math.round(paise / 100);
  return r >= 1000 ? `₹${(r / 1000).toFixed(r % 1000 === 0 ? 0 : 1)}k` : `₹${r}`;
}

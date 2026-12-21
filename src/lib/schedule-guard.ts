/**
 * Admin → Dates & seats: a summary computed from the very rows on screen, and small notes about a
 * date's price and minimum. Notes only: they never stop a save. There are several cars, so dates may
 * overlap freely and need no days in between (owner's rule, December 2026).
 */

export interface ScheduleDate {
  departureId?: string;
  tripId: string;
  tripTitle?: string;
  departureCode?: string;
  startDate: string;
  endDate: string;
  isPublished: boolean;
  status: string;
  maxCapacity: number;
  seatsTaken: number;
  minOccupancy: number;
  priceOverridePaise: number | null;
}

/** On the website and still running: shown, not cancelled/completed. */
export function isLiveDate(d: Pick<ScheduleDate, "isPublished" | "status">, tripPublished = true): boolean {
  return tripPublished && d.isPublished && d.status !== "cancelled" && d.status !== "completed";
}

export interface DatesSummary {
  total: number;
  shown: number;
  hidden: number;
  full: number;
  /** Seats still open on live dates that have not started yet. */
  seatsOpen: number;
}

/** The summary line above the table, from exactly the rows listed below it. */
export function summarizeDates(
  rows: readonly (ScheduleDate & { tripPublished?: boolean })[],
  todayISO: string
): DatesSummary {
  let shown = 0;
  let hidden = 0;
  let full = 0;
  let seatsOpen = 0;
  for (const r of rows) {
    const live = isLiveDate(r, r.tripPublished ?? true);
    if (live) shown += 1;
    if (!r.isPublished || r.tripPublished === false) hidden += 1;
    const left = Math.max(0, r.maxCapacity - r.seatsTaken);
    if (r.status !== "cancelled" && left === 0) full += 1;
    if (live && r.startDate > todayISO) seatsOpen += left;
  }
  return { total: rows.length, shown, hidden, full, seatsOpen };
}

export interface ScheduleWarning {
  kind: "price" | "min_travellers";
  text: string;
}

/**
 * Notes for a date being added or edited.
 * - price: its own price differs from the trip price.
 * - min_travellers: other dates of the same trip need a different number to run.
 */
export function scheduleWarnings(
  draft: ScheduleDate,
  others: readonly (ScheduleDate & { tripPublished?: boolean })[],
  tripBasePricePaise: number | null
): ScheduleWarning[] {
  const out: ScheduleWarning[] = [];
  const rest = others.filter((o) => !draft.departureId || o.departureId !== draft.departureId);
  if (draft.priceOverridePaise !== null && tripBasePricePaise !== null && draft.priceOverridePaise !== tripBasePricePaise) {
    out.push({
      kind: "price",
      text: `This date's price (₹${(draft.priceOverridePaise / 100).toLocaleString("en-IN")}) differs from the trip price (₹${(tripBasePricePaise / 100).toLocaleString("en-IN")}).`,
    });
  }
  const sameTrip = rest.filter((o) => o.tripId === draft.tripId && o.status !== "cancelled" && o.status !== "completed");
  const mins = Array.from(new Set(sameTrip.map((o) => o.minOccupancy))).filter((m) => m !== draft.minOccupancy).sort((a, b) => a - b);
  if (mins.length > 0) {
    out.push({
      kind: "min_travellers",
      text: `Minimum to run is ${draft.minOccupancy} here, but other dates of this trip use ${mins.join(" / ")}.`,
    });
  }
  return out;
}

import { addDaysISO } from "@/lib/dates";

/**
 * Admin → Dates & seats: a summary computed from the very rows on screen, and warnings that help
 * the owner avoid double-booking the car. Warnings only: the owner can always save anyway.
 */

export const MIN_CLEAR_DAYS = 3;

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

/** Whole days strictly between the end of one trip and the start of the next ("clear days"). */
export function clearDaysBetween(endISO: string, nextStartISO: string): number {
  const a = Date.parse(`${endISO}T00:00:00Z`);
  const b = Date.parse(`${nextStartISO}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000) - 1;
}

export interface ScheduleWarning {
  kind: "overlap" | "gap" | "price" | "min_travellers";
  text: string;
}

function label(d: ScheduleDate): string {
  const name = d.tripTitle ? `${d.tripTitle} ` : "";
  return `${name}${d.departureCode ? `(${d.departureCode}) ` : ""}${d.startDate} – ${d.endDate}`.trim();
}

/**
 * Warnings for a date being added or edited, checked against the other dates.
 * - overlap: another live date shares any day with it (one car, one driver).
 * - gap: fewer than 3 clear days after the previous live trip ends (or before the next one starts).
 * - price: its own price differs from the trip price.
 * - min_travellers: other dates of the same trip need a different number to run.
 * Overlap and gap are checked only when this date itself will be live.
 */
export function scheduleWarnings(
  draft: ScheduleDate,
  others: readonly (ScheduleDate & { tripPublished?: boolean })[],
  tripBasePricePaise: number | null
): ScheduleWarning[] {
  const out: ScheduleWarning[] = [];
  const rest = others.filter((o) => !draft.departureId || o.departureId !== draft.departureId);
  if (isLiveDate(draft) && /^\d{4}-\d{2}-\d{2}$/.test(draft.startDate) && /^\d{4}-\d{2}-\d{2}$/.test(draft.endDate)) {
    const live = rest.filter((o) => isLiveDate(o, o.tripPublished ?? true));
    for (const o of live) {
      if (draft.startDate <= o.endDate && draft.endDate >= o.startDate) {
        out.push({ kind: "overlap", text: `Overlaps another live date: ${label(o)}.` });
      }
    }
    const before = live
      .filter((o) => o.endDate < draft.startDate)
      .sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
    if (before) {
      const gap = clearDaysBetween(before.endDate, draft.startDate);
      if (gap < MIN_CLEAR_DAYS) {
        out.push({
          kind: "gap",
          text: `Only ${gap} clear day${gap === 1 ? "" : "s"} after the previous live trip ends (${label(before)}). Keep at least ${MIN_CLEAR_DAYS} (start on ${addDaysISO(before.endDate, MIN_CLEAR_DAYS + 1)} or later).`,
        });
      }
    }
    const after = live
      .filter((o) => o.startDate > draft.endDate)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))[0];
    if (after) {
      const gap = clearDaysBetween(draft.endDate, after.startDate);
      if (gap < MIN_CLEAR_DAYS) {
        out.push({
          kind: "gap",
          text: `Only ${gap} clear day${gap === 1 ? "" : "s"} before the next live trip starts (${label(after)}). Keep at least ${MIN_CLEAR_DAYS}.`,
        });
      }
    }
  }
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

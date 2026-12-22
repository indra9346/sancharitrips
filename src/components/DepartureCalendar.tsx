"use client";

import { ArrowRight, ChevronLeft, ChevronRight, MapPin } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { calendarDays, calendarDepartures, calendarMonths, monthWeeks, shortPrice, type CalendarDeparture, type DayTone } from "@/lib/calendar";
import { formatINR } from "@/lib/currency";
import { formatTripDates, formatTripLength } from "@/lib/trip-dates";
import type { TripWithDetails } from "@/lib/types";

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TONE: Record<DayTone, { cell: string; dot: string; label: string }> = {
  open: { cell: "border-[#9fd8b4] bg-[#e7f7ec]", dot: "bg-[#1f8a5b]", label: "Available" },
  few: { cell: "border-[#f6c27a] bg-[#fff3df]", dot: "bg-[#e8600f]", label: "Filling fast" },
  full: { cell: "border-stone-200 bg-stone-100 text-stone-500", dot: "bg-stone-400", label: "Sold out" },
  closed: { cell: "border-stone-200 bg-stone-100 text-stone-500", dot: "bg-stone-400", label: "Booking closed" },
};
const seatsText = (d: CalendarDeparture) =>
  d.tone === "closed" ? "Booking closed" : d.seatsRemaining <= 0 ? "Sold out" : d.seatsRemaining === d.maxCapacity ? `${d.seatsRemaining} seats open` : d.seatsRemaining <= 2 ? `Only ${d.seatsRemaining} ${d.seatsRemaining === 1 ? "seat" : "seats"} left` : `${d.seatsRemaining} of ${d.maxCapacity} seats open`;

/**
 * Departure calendar: this month and the next two, weeks starting on Monday. Each day shows how
 * many trips leave, the lowest price and a colour for the best status (available, filling fast,
 * sold out or closed in grey). Multi-day trips carry a line across the days they run. Tapping a
 * day lists its trips with days/nights, price, seats, pickup points and a Book button that opens
 * the trip with that date chosen. Uses the same trips (and filters) as the list.
 */
export function DepartureCalendar({ trips }: { trips: TripWithDetails[] }) {
  const months = useMemo(() => calendarMonths(), []);
  const deps = useMemo(() => calendarDepartures(trips), [trips]);
  const days = useMemo(() => calendarDays(deps, months), [deps, months]);
  // Open on the first month that has a date, and on its first open day.
  const firstOpen = deps.find((d) => d.tone === "open" || d.tone === "few");
  const [monthIdx, setMonthIdx] = useState(() => Math.max(0, months.indexOf(firstOpen?.startDate.slice(0, 7) ?? months[0])));
  const [picked, setPicked] = useState<string | null>(firstOpen?.startDate ?? null);
  const month = months[monthIdx];
  const weeks = monthWeeks(month);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const selected = picked ? days.get(picked) : undefined;
  const monthName = new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <div className="space-y-4">
      <div className="rounded-3xl border border-stone-200 bg-white/90 px-1.5 py-3 shadow-[var(--shadow-soft)] sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2 px-1.5 sm:px-0">
          <button type="button" aria-label="Previous month" disabled={monthIdx === 0} onClick={() => setMonthIdx((i) => i - 1)} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-stone-300 text-forest-900 disabled:opacity-30">
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <h3 className="font-display text-xl font-semibold text-forest-900" aria-live="polite">
            {monthName}
          </h3>
          <button type="button" aria-label="Next month" disabled={monthIdx === months.length - 1} onClick={() => setMonthIdx((i) => i + 1)} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-stone-300 text-forest-900 disabled:opacity-30">
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div role="grid" aria-label={`Departures in ${monthName}`} className="cal-grid">
          <div role="row" className="grid grid-cols-7 gap-0.5 sm:gap-1.5">
            {WEEK.map((w) => (
              <span key={w} role="columnheader" className="pb-1 text-center text-[11px] font-bold tracking-wide text-stone-600 uppercase">
                {w}
              </span>
            ))}
          </div>
          {weeks.map((week, wi) => (
            <div role="row" key={wi} className="grid grid-cols-7 gap-0.5 sm:gap-1.5">
              {week.map((date, di) => {
                if (!date) return <span key={di} role="gridcell" aria-hidden="true" />;
                const d = days.get(date);
                const has = Boolean(d?.starting.length);
                const past = date < today;
                const tone = d?.tone ? TONE[d.tone] : null;
                return (
                  <button
                    key={date}
                    role="gridcell"
                    type="button"
                    disabled={!has && !d?.ongoing.length}
                    aria-pressed={picked === date}
                    aria-label={`${new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "UTC" })}: ${has ? `${d!.starting.length} ${d!.starting.length === 1 ? "trip leaves" : "trips leave"}${d!.fromPaise ? `, from ${formatINR(d!.fromPaise)}` : ""}${tone ? `, ${tone.label}` : ""}` : d?.ongoing.length ? "trips under way" : "no trips"}`}
                    onClick={() => setPicked(date)}
                    className={`cal-day relative flex min-h-[3.3rem] min-w-0 flex-col items-center justify-start rounded-xl border px-0.5 pt-1 pb-1.5 text-center transition sm:min-h-[4.6rem] ${
                      has ? `${tone?.cell} hover:-translate-y-0.5 hover:shadow-md` : "border-transparent"
                    } ${picked === date ? "ring-2 ring-forest-900 ring-offset-1" : ""} ${past && !has ? "opacity-40" : ""} disabled:cursor-default`}
                  >
                    <span className={`text-sm leading-none font-semibold ${date === today ? "rounded-full bg-forest-900 px-1.5 py-0.5 text-white" : "text-ink-900"}`}>{Number(date.slice(8))}</span>
                    {has && (
                      <>
                        <span className="mt-1 text-[10px] leading-none font-bold text-forest-900 sm:text-xs">{d!.fromPaise ? shortPrice(d!.fromPaise) : tone?.label === "Sold out" ? "Full" : "—"}</span>
                        <span className="mt-1 hidden text-[10px] leading-none text-stone-600 sm:block">{d!.starting.length === 1 ? "1 trip" : `${d!.starting.length} trips`}</span>
                        <span aria-hidden="true" className={`absolute top-1 right-1 h-1.5 w-1.5 rounded-full ${tone?.dot}`} />
                      </>
                    )}
                    {d?.ongoing.length ? <span aria-hidden="true" className="cal-span absolute inset-x-0 bottom-0.5 mx-1 h-1 rounded-full bg-lagoon-500/45" /> : null}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 px-1.5 text-xs text-stone-600 sm:px-0">
          {(["open", "few", "full"] as const).map((t) => (
            <li key={t} className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${TONE[t].dot}`} /> {TONE[t].label}
            </li>
          ))}
          <li className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1 w-4 rounded-full bg-lagoon-500/45" /> Trip under way
          </li>
        </ul>
      </div>

      {selected && (
        <section aria-live="polite" aria-label="Trips on the chosen day" className="cal-list space-y-3">
          <h3 className="font-display text-lg font-semibold text-forest-900">
            {new Date(`${selected.date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}
          </h3>
          {selected.starting.length === 0 && <p className="text-sm text-stone-600">No trip leaves this day. Trips under way are listed below.</p>}
          {[...selected.starting, ...selected.ongoing].map((d) => {
            const leaving = d.startDate === selected.date;
            const book = d.tone === "open" || d.tone === "few";
            return (
              <article key={`${d.departureId}-${leaving}`} className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-[var(--shadow-soft)] sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-bold text-copper-700">{leaving ? d.place : `${d.place} · under way (left ${formatTripDates(d.startDate, d.startDate)})`}</p>
                  <h4 className="font-display text-lg leading-snug font-semibold text-forest-900">
                    <Link href={`/trips/${d.tripSlug}?date=${d.departureId}#book`} className="hover:text-copper-700">
                      {d.tripTitle}
                    </Link>
                  </h4>
                  <p className="text-sm text-ink-900/80">
                    {formatTripDates(d.startDate, d.endDate)} · {formatTripLength(d.days, d.nights)}
                    {d.womenOnly ? " · Women only" : ""}
                  </p>
                  <p className={`text-sm font-semibold ${d.tone === "few" ? "text-copper-700" : d.tone === "open" ? "text-[#12603e]" : "text-stone-500"}`}>{seatsText(d)}</p>
                  {d.pickups.length > 0 && (
                    <p className="flex items-start gap-1.5 text-xs text-stone-600">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{d.pickups.map((p) => (p.time ? `${p.name} (${p.time})` : p.name)).join(" · ")}</span>
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end">
                  <p className="font-display text-xl font-semibold text-forest-900">
                    {formatINR(d.pricePaise)} <span className="font-sans text-xs font-normal text-stone-600">per person</span>
                  </p>
                  {book ? (
                    <Link href={`/trips/${d.tripSlug}?date=${d.departureId}#book`} className="btn-sunset min-h-11 px-5 text-sm">
                      Book <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  ) : (
                    <Link href={`/trips/${d.tripSlug}`} className="btn-ocean min-h-11 px-5 text-sm">
                      See the trip
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}

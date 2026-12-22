"use client";

import { BellRing, MessageCircle } from "lucide-react";
import { useMemo } from "react";
import type { Enquiry } from "@/lib/data/owner-ops";
import { isNotifyRequest } from "@/lib/date-alerts";
import { isBookable } from "@/lib/departure-rules";
import { formatTripDates } from "@/lib/trip-dates";
import type { PublicDepartureAvailability, Trip } from "@/lib/types";

/**
 * Admin → Enquiries: everyone waiting for dates (Notify me), by trip. Where a trip has a date open
 * now, each person gets a ready WhatsApp message with the date and the booking link, to send in
 * one tap. Their alert in My Trips has already turned green by itself.
 */
export function DateAlertsPanel({ enquiries, trips, departures, siteUrl }: { enquiries: Enquiry[]; trips: Trip[]; departures: PublicDepartureAvailability[]; siteUrl: string }) {
  const groups = useMemo(() => {
    const asks = enquiries.filter((e) => isNotifyRequest(e.message) && e.status !== "closed" && e.tripId);
    const byTrip = new Map<string, Enquiry[]>();
    for (const e of asks) {
      const list = byTrip.get(e.tripId!) ?? [];
      // One line per person per trip.
      if (!list.some((x) => x.phone === e.phone)) list.push(e);
      byTrip.set(e.tripId!, list);
    }
    return [...byTrip.entries()]
      .map(([tripId, people]) => {
        const trip = trips.find((t) => t.id === tripId);
        const next = departures.filter((d) => d.tripId === tripId && isBookable(d) && d.seatsRemaining > 0).sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ?? null;
        return { trip, people, next };
      })
      .filter((g) => g.trip)
      .sort((a, b) => Number(Boolean(b.next)) - Number(Boolean(a.next)) || b.people.length - a.people.length);
  }, [enquiries, trips, departures]);

  if (groups.length === 0) return null;
  const base = siteUrl.replace(/\/$/, "");
  return (
    <section aria-labelledby="date-alerts-admin" className="space-y-3 rounded-2xl border border-[#b9e3c6] bg-[#f2fbf5] p-4">
      <h2 id="date-alerts-admin" className="inline-flex items-center gap-2 font-display text-lg font-semibold text-ink-900">
        <BellRing className="h-5 w-5 text-copper-600" aria-hidden="true" /> Date alerts: who is waiting
      </h2>
      <p className="text-xs text-stone-600">
        Their alerts in My Trips turn green by themselves as soon as a trip has a date open. To tell them on WhatsApp too, tap each name: the message is ready with the date and the booking link.
      </p>
      <ul className="space-y-3">
        {groups.map(({ trip, people, next }) => (
          <li key={trip!.id} className="rounded-xl border border-stone-200 bg-white p-3">
            <p className="text-sm font-semibold text-ink-900">
              {trip!.title} · {people.length} {people.length === 1 ? "person" : "people"} waiting
            </p>
            <p className={`text-xs font-semibold ${next ? "text-[#12603e]" : "text-stone-600"}`}>
              {next ? `Date open now: ${formatTripDates(next.startDate, next.endDate)}` : "No date open yet. Add one in Dates & seats."}
            </p>
            {next && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {people.map((p) => {
                  const link = `${base}/trips/${trip!.slug}?date=${next.departureId}#book`;
                  const text = `Hi ${p.fullName.split(" ")[0]}, good news! New dates are open for ${trip!.title}: ${formatTripDates(next.startDate, next.endDate)}. Book your seat here: ${link}`;
                  return (
                    <li key={p.id}>
                      <a href={`https://wa.me/91${p.phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#25d366] bg-white px-3 text-xs font-semibold text-[#12603e] hover:bg-[#eafbf0]">
                        <MessageCircle className="h-4 w-4" aria-hidden="true" /> {p.fullName}
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

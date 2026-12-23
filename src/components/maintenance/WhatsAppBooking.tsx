"use client";

import { MessageCircle } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { calculateBookingPricing, formatINR } from "@/lib/currency";
import { isBookable } from "@/lib/departure-rules";
import { formatTripDates } from "@/lib/trip-dates";
import { wholeCarOpen, wholeCarPricePaise } from "@/lib/trip-facts";
import type { PickupPoint, PublicDepartureAvailability, SiteSettings, Trip } from "@/lib/types";
import { whatsappBookingText, whatsappWithText } from "@/lib/whatsapp-booking";

const FIELD = "mt-1.5 block min-h-12 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-base text-ink-900 focus:border-forest-800";

/**
 * Stands in for the booking form while online booking is paused (lib/maintenance.ts): choose the
 * date, seats and pick-up, and WhatsApp opens with the whole request written. Saves nothing.
 */
export function WhatsAppBooking({ trip, departures, pickupPoints, bookingPolicy, whatsappUrl }: { trip: Trip; departures: PublicDepartureAvailability[]; pickupPoints: PickupPoint[]; bookingPolicy: SiteSettings["bookingPolicy"]; whatsappUrl: string | null }) {
  const id = useId();
  const open = departures.filter((d) => isBookable(d) && d.seatsRemaining > 0);
  const [dateId, setDateId] = useState(open[0]?.departureId ?? "");
  const [seats, setSeats] = useState("1");
  const [pickup, setPickup] = useState(pickupPoints[0]?.name ?? "");

  // Date cards link here with ?date=<departureId>#book: that date is chosen already.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("date");
    if (!wanted || !departures.some((d) => d.departureId === wanted && isBookable(d) && d.seatsRemaining > 0)) return;
    const t = window.setTimeout(() => setDateId(wanted), 0);
    return () => window.clearTimeout(t);
  }, [departures]);

  const dep = open.find((d) => d.departureId === dateId) ?? open[0] ?? null;
  const most = dep ? dep.seatsRemaining : 6;
  const carPaise = dep && wholeCarOpen(dep) ? wholeCarPricePaise(trip, dep, bookingPolicy) : null;
  const wholeCar = seats === "car" && carPaise !== null;
  const count = Math.min(most, Number(seats) || 1);
  const totalPaise = !dep ? null : calculateBookingPricing({ trip, priceOverridePaise: dep.priceOverridePaise, bookingMode: wholeCar ? "private_vehicle" : "batch_seats", seatsRequested: wholeCar ? 6 : count, payDepositOnly: false, bookingPolicy }).totalPaise;
  const text = whatsappBookingText({ trip, departure: dep, seats: count, wholeCar, pickup, totalPaise });

  return (
    <div data-paused-card="booking" className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-[var(--shadow-soft)] sm:p-6">
      <div>
        <h2 className="font-display text-xl font-semibold text-forest-900">Book on WhatsApp</h2>
        <p className="mt-1 text-sm leading-relaxed text-stone-600">Choose below and send. Our team confirms your seats in the chat.</p>
      </div>
      {open.length > 0 ? (
        <div>
          <label htmlFor={`${id}d`} className="text-sm font-semibold text-ink-900">Travel date</label>
          <select id={`${id}d`} value={dep?.departureId} onChange={(e) => setDateId(e.target.value)} className={FIELD}>
            {open.map((d) => (
              <option key={d.departureId} value={d.departureId}>{`${formatTripDates(d.startDate, d.endDate, { weekday: true })}${d.departureType === "women_only" ? " (women only)" : ""}`}</option>
            ))}
          </select>
        </div>
      ) : (
        <p className="text-sm text-stone-600">No date is open right now. Ask us for the next one.</p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}s`} className="text-sm font-semibold text-ink-900">Seats</label>
          <select id={`${id}s`} value={wholeCar ? "car" : String(count)} onChange={(e) => setSeats(e.target.value)} className={FIELD}>
            {Array.from({ length: most }, (_, i) => (
              <option key={i} value={i + 1}>{i + 1}</option>
            ))}
            {carPaise !== null && <option value="car">Whole car</option>}
          </select>
        </div>
        {pickupPoints.length > 0 && (
          <div>
            <label htmlFor={`${id}p`} className="text-sm font-semibold text-ink-900">Pick-up</label>
            <select id={`${id}p`} value={pickup} onChange={(e) => setPickup(e.target.value)} className={FIELD}>
              {pickupPoints.map((p) => (
                <option key={p.id} value={p.name}>{p.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>
      {totalPaise !== null && (
        <p className="flex items-baseline justify-between border-t border-stone-200 pt-3">
          <span className="text-sm font-semibold text-ink-900">Total</span>
          <span className="font-display text-2xl font-semibold text-forest-900">{formatINR(totalPaise)}</span>
        </p>
      )}
      {whatsappUrl && (
        <a
          href={whatsappWithText(whatsappUrl, text)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[#167a3c] px-5 py-3 text-base font-semibold text-white transition hover:bg-[#11632f]"
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" /> <span>Send booking on WhatsApp</span>
        </a>
      )}
      <p className="text-center text-xs text-stone-600">No payment now. Seats are confirmed only after our reply.</p>
    </div>
  );
}

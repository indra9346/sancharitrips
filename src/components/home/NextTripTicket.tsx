import { ArrowRight, CalendarDays } from "lucide-react";
import Link from "next/link";
import { formatINR } from "@/lib/currency";
import { DateStatus } from "@/components/DateStatus";
import { OfferPrice } from "@/components/OfferPrice";
import { formatTripDates, formatTripLength } from "@/lib/trip-dates";
import { seatSummary } from "@/lib/trip-facts";

export interface NextTripTicketProps {
  from: string;
  destination: string;
  tripTitle: string;
  tripSlug: string;
  departureId: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  durationNights: number;
  seatsRemaining: number;
  maxCapacity: number;
  pricePaise: number;
  /** Crossed-out offer price for this date (display only), or null. */
  strikePaise?: number | null;
  isConfirmed?: boolean;
  womenOnly: boolean;
}

/**
 * The next trip a visitor can book, as one "liquid glass" ticket over the hero film: frosted glass
 * with a bright top edge and a slow light sweep (globals.css, .glass-ticket). Where, when, how long,
 * seats, then a tear line, the price and Book now. The whole ticket opens the dates and seats; the
 * itinerary link sits inside it, so no floating button can cover it.
 */
export function NextTripTicket(p: NextTripTicketProps) {
  const seats = seatSummary(p);
  const bookHref = `/trips/${p.tripSlug}?date=${p.departureId}#book`;
  return (
    <aside aria-label="Next trip you can book" className="glass-ticket card-tap w-full max-w-[26rem]">
      <div className="relative z-[1] px-5 pt-4 pb-4 sm:px-6 sm:pt-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-bold tracking-[0.12em] text-white/90 uppercase">{`Next trip from ${p.from}`}</p>
          <DateStatus dep={p} className="justify-end" />
        </div>
        <p className="mt-2 font-display text-[2rem] leading-[1.05] font-semibold text-white sm:text-[2.3rem]">
          <Link href={bookHref} className="card-tap-link">
            {p.destination}
          </Link>
        </p>
        <p className="mt-2 flex items-center gap-2 text-[0.95rem] font-semibold text-white">
          <CalendarDays className="h-4 w-4 shrink-0 text-saffron-500" aria-hidden="true" />
          {formatTripDates(p.startDate, p.endDate, { weekday: true })}
        </p>
        <ul className="mt-3 flex flex-wrap gap-1.5 text-xs font-semibold">
          <li className="glass-chip">{formatTripLength(p.durationDays, p.durationNights)}</li>
          <li className={`glass-chip ${seats.tone === "few" ? "glass-chip-hot" : ""}`}>{seats.label}</li>
          {p.womenOnly && <li className="glass-chip">Women only</li>}
        </ul>
      </div>

      <div className="glass-tear" aria-hidden="true" />

      <div className="relative z-[1] flex items-center justify-between gap-3 px-5 pt-3.5 pb-3 sm:px-6">
        <div className="min-w-0 leading-tight">
          <p className="font-display text-[1.85rem] font-semibold text-white">
            <OfferPrice currentPaise={p.pricePaise} strikePaise={p.strikePaise} strikeClassName="font-sans text-sm text-white/75" badgeClassName="font-sans">
              <span>{formatINR(p.pricePaise)}</span>
            </OfferPrice>
          </p>
          <p className="text-xs text-white/85">per person</p>
        </div>
        <Link href={bookHref} className="btn-sunset relative z-[2] min-h-12 shrink-0 px-5 text-sm [text-shadow:none]">
          Book now
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <Link href={`/trips/${p.tripSlug}`} className="relative z-[2] flex items-center justify-center gap-1 border-t border-white/15 py-2.5 text-xs font-semibold text-white/95 hover:text-white">
        See the full itinerary<span className="sr-only"> of {p.tripTitle}</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </aside>
  );
}

/** No date is open anywhere: the ticket invites the visitor to be told about the next one. */
export function NoTripTicket({ notifyHref }: { notifyHref: string }) {
  return (
    <aside aria-label="New dates" className="glass-ticket w-full max-w-[26rem]">
      <div className="relative z-[1] px-5 pt-4 pb-5">
        <p className="text-xs font-semibold text-white/85">Next trip</p>
        <p className="mt-2 font-display text-2xl leading-tight font-semibold text-white">New dates are being planned</p>
        <p className="mt-1.5 text-sm leading-relaxed text-white/90">Every seat on the listed dates is taken or booking has closed. Tell us where you want to go and we message you the next date first.</p>
      </div>
      <div className="glass-tear" aria-hidden="true" />
      <div className="relative z-[1] flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-4">
        <Link href="/trips" className="text-sm font-semibold text-white underline underline-offset-4">
          See all trips
        </Link>
        <Link href={notifyHref} className="btn-sunset min-h-12 px-5 text-sm [text-shadow:none]">
          Notify me
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}

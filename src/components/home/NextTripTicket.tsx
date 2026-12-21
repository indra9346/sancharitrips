import { ArrowRight } from "lucide-react";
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

/** The next trip a visitor can book, as a frosted-glass seat ticket over the hero film: where, when, price, book. */
export function NextTripTicket(p: NextTripTicketProps) {
  const seats = seatSummary(p);
  const bookHref = `/trips/${p.tripSlug}?date=${p.departureId}#book`;
  return (
    <aside aria-label="Next trip you can book" className="w-full max-w-[26rem]">
      {/* Both halves of the ticket open the dates and seats. */}
      <Link href={bookHref} className="ticket-main block px-5 pt-4 pb-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold text-white/85">{`Next trip from ${p.from}`}</p>
          <DateStatus dep={p} className="justify-end" />
        </div>

        <div className="mt-3 flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="font-display text-[1.7rem] leading-[1.1] font-semibold text-white sm:text-3xl">{p.destination}</p>
            <p className="mt-2 text-base font-semibold text-white">
              {formatTripDates(p.startDate, p.endDate, { weekday: true })}
              {p.womenOnly && <span className="ml-2 rounded-full bg-[#fde3e6] px-2 py-0.5 align-middle text-[11px] font-semibold text-[#a3263a] [text-shadow:none]">Women only</span>}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-white/85">
              <span>{formatTripLength(p.durationDays, p.durationNights)}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-bold ${seats.tone === "few" ? "text-saffron-500" : "text-white"}`}>{seats.label}</span>
            </p>
          </div>
        </div>
      </Link>

      <div className="ticket-stub card-tap flex items-center justify-between gap-3 px-5 pt-4 pb-4">
        <div className="min-w-0 leading-tight">
          <p className="font-display text-[1.75rem] font-semibold text-white">
            <OfferPrice currentPaise={p.pricePaise} strikePaise={p.strikePaise} strikeClassName="font-sans text-sm text-white/70" badgeClassName="font-sans">
              <span>{formatINR(p.pricePaise)}</span>
            </OfferPrice>
          </p>
          <p className="text-xs text-white/80">per person</p>
        </div>
        <Link href={bookHref} className="card-tap-link btn-sunset min-h-12 shrink-0 px-5 text-sm [text-shadow:none]">
          Book now
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
      <Link
        href={`/trips/${p.tripSlug}`}
        className="mt-2.5 block text-center text-xs font-semibold text-white underline decoration-white/50 underline-offset-4 [text-shadow:0_1px_3px_rgb(10_40_30/0.6)] hover:decoration-white"
      >
        See the full itinerary<span className="sr-only"> of {p.tripTitle}</span>
      </Link>
    </aside>
  );
}

/** No date is open anywhere: the ticket invites the visitor to be told about the next one. */
export function NoTripTicket({ notifyHref }: { notifyHref: string }) {
  return (
    <aside aria-label="New dates" className="w-full max-w-[26rem]">
      <div className="ticket-main px-5 pt-4 pb-5">
        <p className="text-xs font-semibold text-white/85">Next trip</p>
        <p className="mt-2 font-display text-2xl leading-tight font-semibold text-white">New dates are being planned</p>
        <p className="mt-1.5 text-sm leading-relaxed text-white/90">Every seat on the listed dates is taken or booking has closed. Tell us where you want to go and we message you the next date first.</p>
      </div>
      <div className="ticket-stub flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-4">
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

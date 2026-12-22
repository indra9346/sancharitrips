import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { DateStatus } from "@/components/DateStatus";
import { altitudeLabel, trekDistanceLabel } from "@/lib/trip-extras";
import { LivingPhoto } from "@/components/living/LivingPhoto";
import type { LiveWeather } from "@/components/living/weather";
import { NotifyMe } from "@/components/NotifyMe";
import { CardSlides } from "@/components/CardSlides";
import { HangTag } from "@/components/HangTag";
import { TripCardVideo } from "@/components/TripCardVideo";
import { formatINR } from "@/lib/currency";
import { OfferPrice } from "@/components/OfferPrice";
import { themeClass } from "@/lib/destination-theme";
import { classifyVideoLink } from "@/lib/media";
import { formatTripDates, formatTripLength } from "@/lib/trip-dates";
import { inclusionHighlights, nextListedDeparture, seatSummary, wholeCarOpen } from "@/lib/trip-facts";
import { tripPriceInfo } from "@/lib/trip-price";
import type { TripWithDetails } from "@/lib/types";

/**
 * One trip, the same way on every page: where, how long, how hard, the next date, if seats are available,
 * the starting price, what the price includes, and one button. A trip with no date open offers
 * "Notify me" instead of a booking button that would lead nowhere.
 */
export function TripCard({ item, weather = null, compact = false }: { item: TripWithDetails; weather?: LiveWeather | null; compact?: boolean }) {
  const { trip, departures } = item;
  // The same date the trip page, the booking box and the home page pick (lib/trip-facts).
  const next = nextListedDeparture(departures);
  const seats = next ? seatSummary(next) : null;
  // The same "From" price as the trip page, its search snippet and its structured data.
  const { fromPaise, strikePaise } = tripPriceInfo(trip, departures);
  const wholeCar = next ? wholeCarOpen(next) : false;
  const included = inclusionHighlights(trip.inclusions, 2);
  const place = trip.destination.split(",")[0].trim();
  // Scheduled seats and the whole car are two different bookings: say which this date offers.
  const joinLine = !next
    ? ""
    : next.seatsRemaining === 0
      ? "This date is full. Join the waitlist, or ask us for another date."
      : next.seatsRemaining === 1
        ? "Scheduled trip. One seat left to join."
        : wholeCar
          ? "Scheduled trip. Join with 1 to 5 seats, or book the whole car for your group."
          : `Scheduled trip. Join with 1 to ${Math.min(5, next.seatsRemaining)} seats.`;
  const tripHref = `/trips/${trip.slug}`;
  const bookHref = next ? `${tripHref}?date=${next.departureId}#book` : tripHref;

  // The trip's first uploaded film (Admin → Trips → Photos & videos) plays silently in the card.
  const cardVideo = trip.videoLinks.find((v) => classifyVideoLink(v.url).kind === "file")?.url ?? null;

  return (
    <article data-card="trip" data-soon={next ? undefined : ""} className={`card-theme ${themeClass(trip.slug, trip.destination, trip.region)} ${compact ? "trip-compact" : ""} card-tap group flex flex-col transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]`}>
      {/* 16:9, the shape of the trip banners, so their words are never cut. Tapping it opens the dates. */}
      <Link href={bookHref} aria-label={`${trip.title}: see dates and seats`} className="relative block aspect-[16/9] w-full overflow-hidden bg-stone-200">
        <LivingPhoto
          variant="card"
          slug={trip.slug}
          region={trip.region}
          src={trip.heroImageUrl}
          initialWeather={weather}
          alt={`${trip.destination}: ${trip.title}`}
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className="object-cover object-center"
        />
        <CardSlides urls={trip.galleryUrls.filter((u) => u && u !== trip.heroImageUrl).slice(0, 6)} alt={`${trip.destination}: ${trip.title}`} sizes="(max-width: 768px) 90vw, 33vw" seed={trip.slug.length} />
        {cardVideo && next && <TripCardVideo src={cardVideo} />}
        {!next && (
          <span className="soon-ribbon" aria-hidden="true">
            Re-opening soon
          </span>
        )}
      </Link>

      <div className={`flex flex-1 flex-col ${compact ? "p-3.5 sm:p-4" : "p-4 sm:p-5"}`}>
        {/* The place name on a kraft tag hanging from a gold eyelet at the photo's edge. */}
        <HangTag text={place.split("/")[0].trim()} />
        {/* Status and seats of the next date: under the picture, so they never cover its words. */}
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {next && seats ? (
            <>
              <DateStatus dep={next} />
              {seats.tone !== "full" && <span className={`text-xs font-bold ${seats.tone === "few" ? "text-copper-700" : "text-[#12603e]"}`}>{seats.label}</span>}
              {seats.tone === "full" && <span className="text-xs font-semibold text-stone-600">Waitlist open</span>}
            </>
          ) : (
            <span className="rounded-full bg-stone-200 px-2.5 py-1 text-[11px] font-bold text-stone-600">Dates coming soon</span>
          )}
          {next?.departureType === "women_only" && <span className="rounded-full bg-[#fde3e6] px-2.5 py-1 text-[11px] font-semibold text-[#a3263a]">Women only</span>}
          {trip.isSampleDemo && <span className="rounded-full bg-forest-950/80 px-2.5 py-1 text-[11px] font-medium text-cream-100">Sample itinerary</span>}
        </div>
        <p className="tag-off-only th-accent text-xs font-bold tracking-wide">{place}</p>
        <h3 className={`th-text mt-1 font-display leading-snug font-semibold ${compact ? "line-clamp-2 text-lg" : "text-xl"}`}>
          <Link href={tripHref} className="card-tap-link hover:text-copper-700">
            {trip.title}
          </Link>
        </h3>
        <ul className="mt-2.5 flex flex-wrap gap-1.5 text-xs font-semibold">
          <li className="th-chip rounded-full px-2.5 py-1">{formatTripLength(trip.durationDays, trip.durationNights)}</li>
          <li className="th-chip rounded-full px-2.5 py-1">{trip.difficulty}</li>
          {trip.extras?.trekKm != null && <li className="th-chip rounded-full px-2.5 py-1">{trekDistanceLabel(trip.extras.trekKm)}</li>}
          {trip.extras?.altitudeM != null && <li className="th-chip rounded-full px-2.5 py-1">{altitudeLabel(trip.extras.altitudeM)}</li>}
          {!compact && <li className="th-chip rounded-full px-2.5 py-1">Max 6 people</li>}
        </ul>

        {/* The two facts people decide on, always in the same place. */}
        <dl className="mt-4 grid grid-cols-2 overflow-hidden rounded-2xl border border-black/5 bg-white/80">
          <div className="p-3">
            <dt className="text-[11px] font-semibold text-stone-600">Next departure</dt>
            <dd className="mt-0.5 font-display text-lg leading-tight font-semibold text-ink-900">{next ? formatTripDates(next.startDate, next.endDate) : "Coming soon"}</dd>
          </div>
          <div className="border-l border-dashed border-stone-300 p-3">
            <dt className="text-[11px] font-semibold text-stone-600">Starting price</dt>
            <dd className="mt-0.5 font-display text-lg leading-tight font-semibold text-forest-900 card-price">
              <OfferPrice currentPaise={fromPaise} strikePaise={strikePaise} strikeClassName="font-sans text-xs text-stone-500" badgeClassName="font-sans">
                <span>{formatINR(fromPaise)}</span>
              </OfferPrice>
              <span className="font-sans text-xs font-normal text-stone-600"> per person</span>
            </dd>
          </div>
        </dl>

        {!compact && included.shown.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs leading-relaxed text-ink-900/80">
            {included.shown.map((line) => (
              <li key={line} className="flex items-start gap-2">
                <Check className="th-accent mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="line-clamp-2">{line}</span>
              </li>
            ))}
            {included.more > 0 && (
              <li className="pl-[1.375rem] text-stone-600">{`+${included.more} more included`}</li>
            )}
          </ul>
        )}

        <div className="mt-auto pt-4">
          {next ? (
            <>
              {!compact && <p className="mb-2.5 text-xs leading-relaxed text-stone-600">{joinLine}</p>}
              <Link href={bookHref} className={`${seats?.tone === "full" ? "btn-ocean" : "btn-sunset"} min-h-12 w-full px-4 text-sm`}>
                {seats?.tone === "full" ? "View itinerary & join waitlist" : "View itinerary & book"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </>
          ) : (
            <>
              <NotifyMe tripId={trip.id} tripTitle={trip.title} tripSlug={trip.slug} />
              <Link href={tripHref} className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-1 text-sm font-semibold text-forest-900 hover:text-copper-700">
                View itinerary <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </>
          )}
        </div>
      </div>
    </article>
  );
}

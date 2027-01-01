import { ArrowRight, CalendarDays, Car, Check, Mountain } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { TripQuickView } from "@/components/TripQuickView";
import { isOptimizableImage } from "@/lib/media";
import { DateStatus } from "@/components/DateStatus";
import { altitudeLabel, trekDistanceLabel } from "@/lib/trip-extras";
import { LivingPhoto } from "@/components/living/LivingPhoto";
import type { LiveWeather } from "@/components/living/weather";
import { NotifyMe } from "@/components/NotifyMe";
import { CardSlides } from "@/components/CardSlides";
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
 * One trip, the same way on every page, as a short glassy card: photo, name, next date, starting
 * price and "View details". Tapping it opens the full view over the page (TripQuickView) with seats, what
 * is included and the booking button; without JavaScript it opens the trip page. A trip with no
 * date open offers "Notify me" there instead of a booking button that would lead nowhere.
 */
export function TripCard({ item, weather = null, compact = false }: { item: TripWithDetails; weather?: LiveWeather | null; compact?: boolean }) {
  const { trip, departures } = item;
  // The same date the trip page, the booking box and the home page pick (lib/trip-facts).
  const next = nextListedDeparture(departures);
  const seats = next ? seatSummary(next) : null;
  // The same "From" price as the trip page, its search snippet and its structured data.
  const { fromPaise, strikePaise } = tripPriceInfo(trip, departures);
  const wholeCar = next ? wholeCarOpen(next) : false;
  const included = inclusionHighlights(trip.inclusions, 4);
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

  // Only trips with a date open are shown; a trip whose dates have all passed stays off the site
  // until the owner adds a new date.
  if (!next) return null;

  const when = next ? formatTripDates(next.startDate, next.endDate) : "Dates coming soon";
  const length = formatTripLength(trip.durationDays, trip.durationNights);

  return (
    <article data-card="trip" data-soon={next ? undefined : ""} className={`gcard ${compact ? "trip-compact" : ""} card-tap group`}>
      {/* 16:9, the shape of the trip banners, so their words are never cut. */}
      <div className="gcard-photo">
        <LivingPhoto
          variant="card"
          slug={trip.slug}
          region={trip.region}
          src={trip.heroImageUrl}
          initialWeather={weather}
          alt={`${trip.destination}: ${trip.title}`}
          sizes="(max-width: 640px) 80vw, (max-width: 1024px) 45vw, (max-width: 1280px) 31vw, 24vw"
          className="object-cover object-center"
        />
        <CardSlides urls={trip.galleryUrls.filter((u) => u && u !== trip.heroImageUrl).slice(0, 6)} alt={`${trip.destination}: ${trip.title}`} sizes="(max-width: 768px) 80vw, 30vw" seed={trip.slug.length} />
        {cardVideo && next && <TripCardVideo src={cardVideo} />}
        {!next ? (
          <span className="soon-ribbon" aria-hidden="true">
            Re-opening soon
          </span>
        ) : null}
        {strikePaise != null && strikePaise > fromPaise && <span className="pin-off">{`${Math.round((1 - fromPaise / strikePaise) * 100)}% off`}</span>}
      </div>

      <div className="gcard-body">
        <p className="gcard-kicker">
          <span className="truncate">{place}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{`${trip.durationDays}D/${trip.durationNights}N`}</span>
        </p>
        <h3 className="gcard-title">
          <Link href={tripHref} className="card-tap-link">
            {trip.title}
          </Link>
        </h3>
        <ul className="gcard-facts">
          <li>
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            {when}
          </li>
          <li>
            <Mountain className="h-3.5 w-3.5" aria-hidden="true" />
            {trip.difficulty}
          </li>
          {wholeCar && (
            <li>
              <Car className="h-3.5 w-3.5" aria-hidden="true" />
              Whole car
            </li>
          )}
        </ul>
        <div className="gcard-foot">
          <p className="gcard-price-box">
            <span className="gcard-from">from</span>
            <span className="gcard-price">{formatINR(fromPaise)}</span>
            {strikePaise != null && strikePaise > fromPaise && <s className="gcard-strike">{formatINR(strikePaise)}</s>}
          </p>
          <Link href={bookHref} className="gcard-book">
            {seats?.tone === "full" ? "Join waitlist" : "Book now"}
          </Link>
        </div>
      </div>

      <TripQuickView slug={trip.slug} title={trip.title}>
        <div className={`qs-hero ${themeClass(trip.slug, trip.destination, trip.region)}`}>
          {trip.heroImageUrl && (
            <Image src={trip.heroImageUrl} alt={`${trip.destination}: ${trip.title}`} fill sizes="(max-width: 640px) 100vw, 560px" unoptimized={!isOptimizableImage(trip.heroImageUrl)} className="object-cover" />
          )}
        </div>
        <div className="space-y-4 p-5 sm:p-6">
          <div>
            <p className="th-accent text-xs font-bold tracking-wide">{place}</p>
            <h2 className="th-text mt-1 font-display text-2xl leading-snug font-semibold">{trip.title}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {next && seats ? (
              <>
                <DateStatus dep={next} />
                {seats.tone === "full" && <span className="text-xs font-semibold text-stone-600">Waitlist open</span>}
              </>
            ) : (
              <span className="rounded-full bg-stone-200 px-2.5 py-1 text-[11px] font-bold text-stone-600">Dates coming soon</span>
            )}
            {next?.departureType === "women_only" && <span className="rounded-full bg-[#fde3e6] px-2.5 py-1 text-[11px] font-semibold text-[#a3263a]">Women only</span>}
          </div>
          <ul className={`${themeClass(trip.slug, trip.destination, trip.region)} flex flex-wrap gap-1.5 text-xs font-semibold`}>
            <li className="th-chip rounded-full px-2.5 py-1">{length}</li>
            <li className="th-chip rounded-full px-2.5 py-1">{trip.difficulty}</li>
            {trip.extras?.trekKm != null && <li className="th-chip rounded-full px-2.5 py-1">{trekDistanceLabel(trip.extras.trekKm)}</li>}
            {trip.extras?.altitudeM != null && <li className="th-chip rounded-full px-2.5 py-1">{altitudeLabel(trip.extras.altitudeM)}</li>}
            <li className="th-chip rounded-full px-2.5 py-1">Max 6 people</li>
          </ul>
          <dl className="grid grid-cols-2 overflow-hidden rounded-2xl border border-black/5 bg-white">
            <div className="p-3">
              <dt className="text-[11px] font-semibold text-stone-600">Next departure</dt>
              <dd className="mt-0.5 font-display text-lg leading-tight font-semibold text-ink-900">{next ? formatTripDates(next.startDate, next.endDate) : "Coming soon"}</dd>
            </div>
            <div className="border-l border-dashed border-stone-300 p-3">
              <dt className="text-[11px] font-semibold text-stone-600">Starting price</dt>
              <dd className="mt-0.5 font-display text-lg leading-tight font-semibold text-forest-900">
                <OfferPrice currentPaise={fromPaise} strikePaise={strikePaise} strikeClassName="font-sans text-xs text-stone-500" badgeClassName="font-sans">
                  <span>{formatINR(fromPaise)}</span>
                </OfferPrice>
                <span className="font-sans text-xs font-normal text-stone-600"> per person</span>
              </dd>
            </div>
          </dl>
          {included.shown.length > 0 && (
            <ul className="space-y-1.5 text-sm leading-relaxed text-ink-900/85">
              {included.shown.map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1f8a5b]" aria-hidden="true" />
                  <span>{line}</span>
                </li>
              ))}
              {included.more > 0 && <li className="pl-6 text-stone-600">{`+${included.more} more included`}</li>}
            </ul>
          )}
          {next ? (
            <div className="space-y-2.5">
              <p className="text-xs leading-relaxed text-stone-600">{joinLine}</p>
              <Link href={bookHref} className={`${seats?.tone === "full" ? "btn-ocean" : "btn-sunset"} min-h-12 w-full px-4 text-sm`}>
                {seats?.tone === "full" ? "View itinerary & join waitlist" : "View itinerary & book"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <div>
              <NotifyMe tripId={trip.id} tripTitle={trip.title} tripSlug={trip.slug} />
              <Link href={tripHref} className="mt-2 inline-flex min-h-10 w-full items-center justify-center gap-1 text-sm font-semibold text-forest-900 hover:text-copper-700">
                View itinerary <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      </TripQuickView>
    </article>
  );
}

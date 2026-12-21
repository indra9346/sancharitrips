import { durationAgrees, rupees, searchName, tripPriceInfo } from "@/lib/seo";
import { isBookable } from "@/lib/departure-rules";
import { formatTripDates, formatTripLength } from "@/lib/trip-dates";
import { nextOpenDeparture, wholeCarOpen, wholeCarPricePaise } from "@/lib/trip-facts";
import type { SiteSettings, TripWithDetails } from "@/lib/types";

/**
 * Short, direct answers to what people ask about one trip (price, dates, what is included, pickup,
 * going solo, cancelling). Shown on the trip page, in its FAQPage data and in /llms.txt, always
 * from the same live data as the rest of the page, so the three can never disagree.
 *
 * `answer` is a list of sentences: each is its own text on the page, so the Kannada rules
 * (lib/i18n/patterns.ts) can translate it whole.
 */
export interface TripAnswer {
  id: "price" | "dates" | "included" | "pickup" | "solo" | "cancel";
  question: string;
  answer: string[];
}

/** Things an owner can list by mistake under both "Included" and "Not included". */
const TOPICS = [/\bbreakfasts?\b/i, /\d?lunch(?:es)?\b/i, /\bdinners?\b/i, /\bentry (?:tickets?|fees?)\b/i, /\bguide charges?\b/i, /\btolls?\b/i, /\bparking\b/i];
/** "Highway lunches", "Return journey dinner": a meal on the road, not the meal the stay includes. */
const ON_THE_ROAD = /\b(?:highway|en-route|return journey|transit)\b/i;

/** One entry per thing: a list typed as one line ("1 breakfast. 1 dinner. 1lunch .Trip manager") is split. */
const tidy = (list: readonly string[]) =>
  list
    .flatMap((s) => s.replace(/\s+/g, " ").split(/\s*\.\s*(?=[A-Z]|\d+[ -]?[a-z])/))
    .map((s) => s.trim().replace(/[\s.;,]+$/, ""))
    .filter(Boolean);

/** True when the two lists contradict each other: then no answer is given rather than a wrong one. */
export function inclusionsConflict(inclusions: readonly string[], exclusions: readonly string[]): boolean {
  const [inc, exc] = [tidy(inclusions), tidy(exclusions)];
  return TOPICS.some((topic) => inc.some((s) => topic.test(s)) && exc.some((s) => topic.test(s) && !ON_THE_ROAD.test(s)));
}

const words = (list: readonly string[]) => (list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`);

export function tripAnswers(
  item: TripWithDetails,
  settings: Pick<SiteSettings, "bookingPolicy" | "legalDrafts">,
  now: number = Date.now()
): TripAnswer[] {
  const { trip, departures, itinerary, pickupPoints } = item;
  const price = tripPriceInfo(trip, departures, now);
  // A free trip (the creator giveaway) is by application: none of the booking answers are true for it.
  if (price.fromPaise <= 0) return [];

  const place = searchName(trip.destination) || trip.title;
  const max = settings.bookingPolicy.maxGroupSize || 6;
  const city = trip.pickupCity || "Bengaluru";
  const out: TripAnswer[] = [];
  // With the year: an answer may be read long after the page was built ("30 Dec 2026 – 2 Jan 2027" has it already).
  const dates = (d: { startDate: string; endDate: string }) => {
    const label = formatTripDates(d.startDate, d.endDate);
    return /\d{4}/.test(label) ? label : `${label} ${d.startDate.slice(0, 4)}`;
  };

  const next = nextOpenDeparture(departures, now);
  const length = durationAgrees(trip, itinerary.length) ? ` for ${formatTripLength(trip.durationDays, trip.durationNights)}` : "";
  const priceAnswer = [`From ${rupees(price.fromPaise)} per seat${length}, by road from ${city}.`, `At most ${max} travellers share one car.`];
  if (next && wholeCarOpen(next, now)) {
    priceAnswer.push(`The whole car for your group on ${dates(next)} costs ${rupees(wholeCarPricePaise(trip, next, settings.bookingPolicy))}.`);
  }
  out.push({ id: "price", question: `How much does the ${place} trip from Bangalore cost?`, answer: priceAnswer });

  const later = departures
    .filter((d) => d !== next && isBookable(d, now) && d.seatsRemaining > 0)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .slice(0, 4);
  out.push({
    id: "dates",
    question: `When is the next ${place} trip?`,
    answer: next
      ? [
          `The next open date is ${dates(next)}.`,
          ...(later.length ? [`Other open dates: ${later.map(dates).join(", ")}.`] : []),
        ]
      : ["No date is open right now.", "Leave your WhatsApp number to hear about the next date, or ask for a private car on your own dates."],
  });

  const inc = tidy(trip.inclusions);
  const exc = tidy(trip.exclusions);
  if (inc.length > 0 && !inclusionsConflict(inc, exc)) {
    out.push({
      id: "included",
      question: "What is included in the price?",
      answer: [`Included: ${inc.join("; ")}.`, ...(exc.length ? [`Not included: ${exc.join("; ")}.`] : [])],
    });
  }

  const points = [...new Set(tidy(pickupPoints.map((p) => p.name)))];
  out.push({
    id: "pickup",
    question: "Where is the pickup in Bengaluru?",
    answer: points.length
      ? [`Pickup points in Bengaluru: ${words(points)}.`, "The exact pin and time are shared before departure."]
      : ["The exact Bengaluru pick-up point and time for this trip are sent to you on WhatsApp after booking."],
  });

  out.push({
    id: "solo",
    question: "Can I join alone, or book the whole car?",
    answer: [
      `Both. One person can book a single seat on a listed date and travel with at most ${max - 1} others.`,
      `A group can book the whole car on a date when all ${max} seats are open, or ask for its own dates.`,
    ],
  });

  // Only rules the owner has finalised; a draft policy is never presented as an answer.
  const own = trip.extras?.cancellation ?? [];
  const slabs = (own.length > 0 ? own : settings.bookingPolicy.cancellationSlabs).filter((s) => s.label.trim() && s.refundNote.trim());
  if (slabs.length > 0 && !settings.legalDrafts.ownerReviewRequired) {
    out.push({
      id: "cancel",
      question: "What is the refund if I cancel?",
      answer: slabs.map((s) => `${s.label.trim()}: ${s.refundNote.trim().replace(/\.$/, "")}.`),
    });
  }
  return out;
}

/** The same answers as plain question/answer pairs, for FAQPage data and /llms.txt. */
export const plainAnswers = (answers: readonly TripAnswer[]) => answers.map((a) => ({ question: a.question, answer: a.answer.join(" ") }));

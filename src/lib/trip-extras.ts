import type { Trip } from "@/lib/types";

/**
 * Facts the owner adds to a trip in Admin → Trips, kept in the `trip_extras` site setting
 * (trip id → facts), and the dates the owner marked as confirmed (`confirmed_departures`).
 * site_settings is key → JSON, so none of this needs a database change.
 */

export const TRIP_TAGS = ["trek", "beach", "waterfall", "heritage"] as const;
export type TripTag = (typeof TRIP_TAGS)[number];
export const TRIP_TAG_LABELS: Record<TripTag, string> = { trek: "Trek", beach: "Beach", waterfall: "Waterfall", heritage: "Heritage" };

export interface TripExtras {
  /** Walking distance of the trek in km (null = not shown). */
  trekKm: number | null;
  /** Highest point in metres (null = not shown). */
  altitudeM: number | null;
  /** Filter groups the owner ticked. null = worked out from the trip's own words. */
  tags: TripTag[] | null;
  /** Questions only for this trip. */
  faqs: { question: string; answer: string }[];
  /** Cancellation rules only for this trip. Empty = the site's rules. */
  cancellation: { label: string; refundNote: string }[];
}

export const NO_EXTRAS: TripExtras = { trekKm: null, altitudeM: null, tags: null, faqs: [], cancellation: [] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const num = (v: unknown, min: number, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function mergeExtras(saved: unknown): TripExtras {
  if (!isObj(saved)) return NO_EXTRAS;
  return {
    trekKm: num(saved.trekKm, 0.1, 200),
    altitudeM: num(saved.altitudeM, 1, 9000),
    tags: Array.isArray(saved.tags) ? TRIP_TAGS.filter((t) => (saved.tags as unknown[]).includes(t)) : null,
    faqs: (Array.isArray(saved.faqs) ? saved.faqs : [])
      .filter(isObj)
      .map((f) => ({ question: text(f.question, 200), answer: text(f.answer, 1500) }))
      .filter((f) => f.question && f.answer)
      .slice(0, 20),
    cancellation: (Array.isArray(saved.cancellation) ? saved.cancellation : [])
      .filter(isObj)
      .map((c) => ({ label: text(c.label, 120), refundNote: text(c.refundNote, 300) }))
      .filter((c) => c.label && c.refundNote)
      .slice(0, 10),
  };
}

export function mergeTripExtras(saved: unknown): Record<string, TripExtras> {
  if (!isObj(saved)) return {};
  return Object.fromEntries(Object.entries(saved).map(([id, v]) => [id, mergeExtras(v)]));
}

export function mergeConfirmedDates(saved: unknown): string[] {
  return Array.isArray(saved) ? [...new Set(saved.filter((v): v is string => typeof v === "string" && v.length > 0))] : [];
}

const WORDS: Record<TripTag, RegExp> = {
  trek: /\b(trek|trekking|hike|hiking|summit|peak)\b/i,
  beach: /\b(beach|beaches|coast|coastal|seaside)\b/i,
  waterfall: /\b(waterfalls?|falls)\b/i,
  heritage: /\b(heritage|ruins|fort|temples?|unesco|monuments?|caves?|chalukya|hoysala)\b/i,
};

/** The trip's filter groups: what the owner ticked, else what its title and short lines say. */
export function tripTags(trip: Pick<Trip, "title" | "destination" | "tagline" | "vibe" | "extras">): TripTag[] {
  if (trip.extras?.tags) return trip.extras.tags;
  const words = `${trip.title} ${trip.destination} ${trip.tagline} ${trip.vibe}`;
  return TRIP_TAGS.filter((t) => WORDS[t].test(words));
}

export const trekDistanceLabel = (km: number) => `${km} km trek`;
export const altitudeLabel = (m: number) => `${m.toLocaleString("en-IN")} m high`;

/** The database stores the hardest level as "Active"; everywhere else it is called "Difficult". */
export const difficultyFromDb = (v: unknown): Trip["difficulty"] => (v === "Active" || v === "Difficult" ? "Difficult" : v === "Moderate" ? "Moderate" : "Easy");
export const difficultyToDb = (v: Trip["difficulty"]): string => (v === "Difficult" ? "Active" : v);

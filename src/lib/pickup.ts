import type { ItineraryDay, PickupPoint } from "@/lib/types";

/**
 * Bengaluru pick-up points are the one place a trip's pick-up times live (Admin → Trips → Pickup
 * points: name, time, map link). The trip page and the booking confirmation show them from there;
 * these helpers keep the time readable and find day-plan text that names a different time.
 */

const CLOCK = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/i;
const CLOCK_ALL = new RegExp(CLOCK.source, "gi");

/** Minutes after midnight for "5:10Am", "05:45 AM (Draft)", "11pm"; null when there is no clock time. */
export function clockMinutes(text: string): number | null {
  const m = text.match(CLOCK);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h < 1 || h > 12 || min > 59) return null;
  const pm = m[3].toLowerCase().startsWith("p");
  if (h === 12) h = 0;
  return h * 60 + min + (pm ? 12 * 60 : 0);
}

function fmt(minutes: number): string {
  const h24 = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`;
}

/**
 * "5:10Am" → "5:10 AM", "12:00am" → "12:00 AM (midnight)". Any words the owner added (e.g. "(Draft)")
 * are kept. Text with no clock time is shown as written.
 */
export function formatPickupTime(label: string): string {
  const t = label.trim();
  const m = t.match(CLOCK);
  const minutes = clockMinutes(t);
  if (!m || minutes === null) return t;
  const rest = (t.slice(0, m.index) + " " + t.slice((m.index ?? 0) + m[0].length)).replace(/\s+/g, " ").trim();
  const main = minutes === 0 ? `${fmt(minutes)} (midnight)` : fmt(minutes);
  return rest ? `${main} ${rest}` : main;
}

const DEPART_WORDS = /(pick[\s-]?up|depart|leave|leaving|start from|starts from|reporting|report at|meet at|from bengaluru|from bangalore)/i;

export interface PickupConflict {
  dayNumber: number;
  time: string;
  text: string;
}

/**
 * Clock times in the day plan that are said next to a pick-up / departure word but match none of
 * the pick-up points' times, e.g. "Depart Bengaluru early (05:30 AM)" while the pick-ups say
 * 5:00 / 5:15 / 5:35 AM. Shown to staff so the trip page never tells customers two different times.
 */
export function pickupTimeConflicts(itinerary: readonly Pick<ItineraryDay, "dayNumber" | "description" | "travelBufferNotes" | "title">[], points: readonly PickupPoint[]): PickupConflict[] {
  const known = new Set(points.map((p) => clockMinutes(p.pickupTimeLabel)).filter((m): m is number => m !== null));
  const out: PickupConflict[] = [];
  for (const day of itinerary) {
    const text = [day.title, day.description, day.travelBufferNotes].filter(Boolean).join("\n");
    for (const sentence of text.split(/(?<=[.!?\n])\s+/)) {
      if (!DEPART_WORDS.test(sentence)) continue;
      for (const m of sentence.matchAll(CLOCK_ALL)) {
        const minutes = clockMinutes(m[0]);
        if (minutes === null || known.has(minutes)) continue;
        out.push({ dayNumber: day.dayNumber, time: fmt(minutes), text: sentence.trim().slice(0, 160) });
      }
    }
  }
  return out;
}

/** The same place listed twice with different times (e.g. two "Yeshwanthpur metro" stops 6 hours apart). */
export function duplicatePickupPlaces(points: readonly PickupPoint[]): string[] {
  // The first two words of the place, spelling variants folded together ("Yashwanthpur Merto" = "Yeshwanthpur Metro").
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/\(.*?\)/g, " ")
      .replace(/ya?e?shwanth?pur|yashwantpur|yeshwantpur/g, "yeshwanthpur")
      .replace(/merto/g, "metro")
      .split(/[^a-z]+/)
      .filter(Boolean)
      .slice(0, 2)
      .join(" ");
  const seen = new Map<string, PickupPoint>();
  const dup: string[] = [];
  for (const p of points) {
    const k = norm(p.name);
    const prev = seen.get(k);
    if (prev && clockMinutes(prev.pickupTimeLabel) !== clockMinutes(p.pickupTimeLabel)) dup.push(`${prev.name} (${prev.pickupTimeLabel}) and ${p.name} (${p.pickupTimeLabel})`);
    else seen.set(k, p);
  }
  return dup;
}

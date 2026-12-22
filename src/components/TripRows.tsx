import { CardSection } from "@/components/CardSection";
import { SoonRow } from "@/components/SoonRow";
import { TripCard } from "@/components/TripCard";
import type { LiveWeather } from "@/components/living/weather";
import { ROW_SPEEDS, type LayoutSection } from "@/lib/card-looks";
import { getSiteSettings } from "@/lib/data/repository";
import { splitByDate } from "@/lib/trip-facts";
import type { TripWithDetails } from "@/lib/types";

/**
 * Trips as compact cards, laid out as Admin → Card designs → Layouts says for this section
 * (a moving row by default): first every trip with a date open, nearest date first; then, in their
 * own section, trips whose dates have all passed, as "Re-opening soon" with a button to be told
 * first. A trip leaves the first list by itself the day its last date closes.
 */
export async function TripRows({
  trips,
  section,
  label = "Trips",
  limit,
  weather,
  soon = true,
}: {
  trips: TripWithDetails[];
  section: LayoutSection;
  label?: string;
  limit?: number;
  weather?: Map<string, LiveWeather | null>;
  soon?: boolean;
}) {
  const { settings } = await getSiteSettings();
  const looks = settings.cardLooks;
  const speed = looks.rows.auto ? ROW_SPEEDS[looks.rows.speed] : 0;
  const { open, later } = splitByDate(trips);
  const shown = limit ? open.slice(0, limit) : open;
  return (
    <div className="space-y-8">
      {shown.length > 0 && (
        <CardSection layout={looks.layouts[section]} label={label} speed={speed}>
          {shown.map((item) => (
            <TripCard key={item.trip.id} item={item} weather={weather?.get(item.trip.slug) ?? null} compact />
          ))}
        </CardSection>
      )}
      {soon && later.length > 0 && <SoonRow trips={later} speed={speed} layout={looks.layouts.soon} />}
    </div>
  );
}

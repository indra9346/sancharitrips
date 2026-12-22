import { Sparkles } from "lucide-react";
import { TripCard } from "@/components/TripCard";
import { CardSection } from "@/components/CardSection";
import { layout as defaultLayout, type CardLayout } from "@/lib/card-looks";
import type { TripWithDetails } from "@/lib/types";

/** Trips with no date open right now, in their own moving row: "Re-opening soon". */
export function SoonRow({ trips, speed, layout = defaultLayout({ size: "small" }) }: { trips: TripWithDetails[]; speed: number; layout?: CardLayout }) {
  return (
    <section aria-label="Trips re-opening soon" className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="soon-title inline-flex items-center gap-2 font-display text-xl font-semibold text-forest-900">
          <Sparkles className="h-5 w-5 text-copper-600" aria-hidden="true" />
          Re-opening soon
        </h3>
        <p className="text-sm text-stone-600">New dates are being planned. Tap “Notify me” and we message you first on WhatsApp.</p>
      </div>
      <CardSection layout={layout} label="Trips re-opening soon" speed={speed}>
        {trips.map((item) => (
          <TripCard key={item.trip.id} item={item} compact />
        ))}
      </CardSection>
    </section>
  );
}

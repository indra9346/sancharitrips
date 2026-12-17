import { ArrowRight, MapPin } from "lucide-react";
import { formatPickupTime } from "@/lib/pickup";
import type { PickupPoint } from "@/lib/types";

/**
 * The trip's Bengaluru pick-up points and times, from Admin → Trips → Pickup points: the one place
 * these times are shown (trip page and booking confirmation), so no two sections disagree.
 */
export function PickupPointsList({ points, compact = false }: { points: readonly PickupPoint[]; compact?: boolean }) {
  if (points.length === 0) {
    return (
      <p className={compact ? "text-xs text-stone-600" : "rounded-2xl border border-white/70 bg-white/90 p-4 text-sm text-stone-700 shadow-[var(--shadow-soft)]"}>
        The exact Bengaluru pick-up point and time for this trip are sent to you on WhatsApp after booking.
      </p>
    );
  }
  if (compact) {
    return (
      <ul className="space-y-1 text-xs text-ink-900">
        {points.map((hub) => (
          <li key={hub.id} className="flex flex-wrap items-baseline gap-x-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 self-center text-copper-700" aria-hidden="true" />
            <strong>{formatPickupTime(hub.pickupTimeLabel)}</strong>
            <span>{hub.name}</span>
            {hub.mapsUrl && /^https:\/\//i.test(hub.mapsUrl) && (
              <a href={hub.mapsUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-copper-700 underline">
                Map
              </a>
            )}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {points.map((hub) => (
        <div key={hub.id} className="space-y-1.5 rounded-2xl border border-white/70 bg-white/90 p-4 text-sm shadow-[var(--shadow-soft)]">
          <p className="flex items-center gap-1.5 font-semibold text-forest-900">
            <MapPin className="h-4 w-4 shrink-0 text-copper-700" aria-hidden="true" />
            {hub.name}
          </p>
          <p className="text-xs text-stone-600">
            {hub.area} · <strong className="text-ink-900">{formatPickupTime(hub.pickupTimeLabel)}</strong>
          </p>
          <p className="text-[11px] font-medium text-forest-700">
            {hub.isConfirmed ? "Confirmed pickup point" : "Exact pin & time shared before departure"}
          </p>
          {hub.mapsUrl && /^https:\/\//i.test(hub.mapsUrl) && (
            <a href={hub.mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-copper-700 hover:underline">
              Open in Maps <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      ))}
    </div>
  );
}

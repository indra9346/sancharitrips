import { BadgeCheck, CircleCheck, Flame, Lock } from "lucide-react";
import { dateStatuses, type DateStatusKey } from "@/lib/trip-facts";
import type { PublicDepartureAvailability } from "@/lib/types";

const LOOK: Record<DateStatusKey, { cls: string; Icon: typeof Flame }> = {
  available: { cls: "bg-[#dcf3e3] text-[#12603e]", Icon: CircleCheck },
  confirmed: { cls: "bg-forest-900 text-white", Icon: BadgeCheck },
  filling_fast: { cls: "bg-copper-700 text-white", Icon: Flame },
  sold_out: { cls: "bg-stone-200 text-stone-600", Icon: Lock },
};

/** A date's status badges: Available, Confirmed departure, Filling fast or Sold out. */
export function DateStatus({ dep, className = "" }: { dep: Pick<PublicDepartureAvailability, "seatsRemaining" | "isConfirmed">; className?: string }) {
  return (
    <span className={`inline-flex flex-wrap gap-1.5 ${className}`}>
      {dateStatuses(dep).map(({ key, label }) => {
        const { cls, Icon } = LOOK[key];
        return (
          <span key={key} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] leading-none font-bold shadow-sm [text-shadow:none] ${cls}`}>
            <Icon className="h-3 w-3" aria-hidden="true" />
            <span>{label}</span>
          </span>
        );
      })}
    </span>
  );
}

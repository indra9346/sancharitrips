import { formatINR } from "@/lib/currency";
import { percentOff } from "@/lib/trip-price";

/**
 * A seat price with its optional crossed-out offer price and a "18% off" badge, in that order:
 * ₹8,099 (struck) · ₹6,599 · 18% off. Pass the price node exactly as each place already styles it,
 * so nothing changes visually where no offer price is set. Display only: the booking always charges
 * the current seat price (lib/currency calculateBookingPricing), never the struck price.
 */
export function OfferPrice({
  currentPaise,
  strikePaise,
  children,
  className = "",
  strikeClassName = "text-xs text-stone-500",
  badgeClassName = "",
  stacked = false,
}: {
  currentPaise: number;
  strikePaise: number | null | undefined;
  /** The current price, as that place shows it. Defaults to plain "₹6,599". */
  children?: React.ReactNode;
  className?: string;
  strikeClassName?: string;
  badgeClassName?: string;
  /** Put the struck price on its own line above (narrow right-aligned price columns). */
  stacked?: boolean;
}) {
  const pct = percentOff(strikePaise ?? null, currentPaise);
  const current = children ?? formatINR(currentPaise);
  if (pct === null || strikePaise == null) return <>{current}</>;
  const strike = (
    <s className={`${strikeClassName} font-medium decoration-1`} aria-label={`Was ${formatINR(strikePaise)}`}>
      {formatINR(strikePaise)}
    </s>
  );
  const badge = (
    <span
      className={`inline-block rounded-full bg-[#e5f4ea] px-1.5 py-0.5 align-middle text-[10px] leading-none font-bold whitespace-nowrap text-[#12603e] ${badgeClassName}`}
    >
      {pct}% off
    </span>
  );
  if (stacked) {
    return (
      <span className={className}>
        <span className="block">{strike}</span>
        {current}
        <span className="mt-0.5 block">{badge}</span>
      </span>
    );
  }
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 ${className}`}>
      {strike}
      {current}
      {badge}
    </span>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";

/**
 * Offers whose end time has not passed, re-checked every minute in the visitor's browser.
 * Pages are cached for a while, so the server's own "live offers" list can be minutes old: this makes
 * an offer disappear at its end time on screens that are already open or were served from the cache.
 * Before the first check in the browser everything is shown as the server sent it (no flicker).
 */
export function useStillLive<T extends { endsAt: string | null; startsAt?: string | null }>(offers: T[], preview = false): T[] {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (preview) return;
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [preview]);
  // Same array back until something really ends, so effects that depend on the list don't re-run.
  return useMemo(() => {
    if (now === null) return offers;
    const live = offers.filter((o) => (!o.endsAt || Date.parse(o.endsAt) > now) && (!o.startsAt || Date.parse(o.startsAt) <= now));
    return live.length === offers.length ? offers : live;
  }, [offers, now]);
}

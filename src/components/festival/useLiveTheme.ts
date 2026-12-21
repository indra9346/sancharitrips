"use client";

import { useEffect, useState } from "react";
import { liveTheme, type FestivalTheme } from "@/lib/festival-theme";

/**
 * The theme showing right now, by the visitor's own clock. Pages are cached, so a theme must start
 * and end on time on pages that were built earlier or have been open for a while. Until the first
 * check in the browser it is the theme that was live when the page was built (`builtAt`), so the
 * server's page and the browser's first drawing are the same.
 */
export function useLiveTheme(themes: FestivalTheme[], builtAt: number): FestivalTheme | null {
  const [now, setNow] = useState(builtAt);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);
  return liveTheme(themes, now);
}

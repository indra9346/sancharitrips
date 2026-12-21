"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { FestivalStageProps } from "./FestivalStage";

const FestivalStage = dynamic(() => import("./FestivalStage").then((m) => m.FestivalStage), { ssr: false });

/**
 * Decorations, watermark and pop-up. Their code is fetched only when a theme is on, and only after
 * the page has loaded and the phone is idle, so the page itself is never slower for them.
 */
export function LazyFestival(props: FestivalStageProps) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let idle = 0;
    let timer = 0;
    const start = () => {
      if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(() => setReady(true), { timeout: 2000 });
      else timer = window.setTimeout(() => setReady(true), 800); // Safari: no idle callback
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      if (idle && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, []);
  return ready ? <FestivalStage {...props} /> : null;
}

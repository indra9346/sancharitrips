"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { isOptimizableImage } from "@/lib/media";

/**
 * The trip's other photos (Admin → Trips → Photos) fading one into the next over the card photo.
 * Runs only while the card is on screen and the tab is open; a photo is fetched only just before it
 * shows; never moves for visitors who asked for less motion. Admin → Card designs → Layouts can
 * switch it off per section (CSS hides it, and a hidden slideshow never starts).
 */
export function CardSlides({ urls, alt, sizes, seed = 0 }: { urls: string[]; alt: string; sizes: string; seed?: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  // -1 = the card's own photo (underneath) is showing.
  const [at, setAt] = useState(-1);
  const [loaded, setLoaded] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || urls.length === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visible = false;
    let timer = 0;
    // Cards beside each other change at different moments, not all at once.
    const every = 3600 + (seed % 5) * 350;
    const tick = () => {
      timer = window.setTimeout(tick, every);
      if (!visible || document.hidden || el.offsetParent === null) return;
      setAt((i) => (i + 1 >= urls.length ? -1 : i + 1));
      setLoaded((n) => Math.max(n, 1));
    };
    const io = new IntersectionObserver(
      ([e]) => {
        visible = Boolean(e?.isIntersecting);
        if (visible && !timer) timer = window.setTimeout(tick, every);
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, [urls.length, seed]);

  if (urls.length === 0) return null;
  return (
    <div ref={ref} className="card-slides pointer-events-none absolute inset-0" aria-hidden="true">
      {urls.map((url, i) =>
        // Only the photo leaving, the one showing and the next one are in the page, so each change
        // is a soft cross-fade and nothing more is downloaded than needed.
        loaded && (i === at || i === (at + 1) % urls.length || i === (at === -1 ? urls.length - 1 : at - 1)) ? (
          <Image
            key={url}
            src={url}
            alt={alt}
            fill
            sizes={sizes}
            unoptimized={!isOptimizableImage(url)}
            className={`object-cover transition-opacity duration-1000 ease-in-out ${i === at ? "opacity-100" : "opacity-0"}`}
          />
        ) : null
      )}
    </div>
  );
}

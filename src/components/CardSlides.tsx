"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { isOptimizableImage } from "@/lib/media";

/**
 * The trip's other photos (Admin → Trips → Photos) fading one into the next over the card photo.
 * Runs only while the card is on screen and the tab is open; a photo is fetched only just before it
 * shows, and fades in only once it has fully loaded. A photo that fails to load is skipped, so no
 * broken picture or its text ever shows. Never moves for visitors who asked for less motion.
 * Admin → Card designs → Layouts can switch it off per section.
 */
export function CardSlides({ urls: all, sizes, seed = 0 }: { urls: string[]; alt?: string; sizes: string; seed?: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState<Set<string>>(new Set());
  const urls = all.filter((u) => !broken.has(u));
  // -1 = the card's own photo (underneath) is showing.
  const [at, setAt] = useState(-1);
  // The photo that was showing: it stays fully visible underneath until the new one has faded in
  // over it, so nothing pale ever shows between two photos.
  const [prev, setPrev] = useState(-1);
  const [started, setStarted] = useState(false);
  const count = urls.length;

  useEffect(() => {
    const el = ref.current;
    if (!el || count === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visible = false;
    let timer = 0;
    // Cards beside each other change at different moments, not all at once.
    const every = 3600 + (seed % 5) * 350;
    const tick = () => {
      timer = window.setTimeout(tick, every);
      if (!visible || document.hidden || el.offsetParent === null) return;
      setStarted(true);
      setAt((i) => {
        setPrev(i);
        return i + 1 >= count ? -1 : i + 1;
      });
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
  }, [count, seed]);

  if (count === 0) return null;
  const shown = at >= count ? -1 : at;
  const keep = new Set([shown, (shown + 1) % count, prev]);
  return (
    <div ref={ref} className="card-slides pointer-events-none absolute inset-0" aria-hidden="true">
      {started &&
        urls.map((url, i) =>
          // Only the photo leaving, the one showing and the next one are in the page.
          keep.has(i) ? (
            <Image
              key={url}
              src={url}
              alt=""
              fill
              sizes={sizes}
              unoptimized={!isOptimizableImage(url)}
              onLoad={() => setReady((r) => (r.has(url) ? r : new Set(r).add(url)))}
              onError={() => setBroken((b) => new Set(b).add(url))}
              className={`object-cover transition-opacity duration-1000 ease-in-out ${
                i === shown && ready.has(url) ? "z-[2] opacity-100" : i === prev && shown !== -1 ? "z-[1] opacity-100" : "z-0 opacity-0"
              }`}
            />
          ) : null
        )}
    </div>
  );
}

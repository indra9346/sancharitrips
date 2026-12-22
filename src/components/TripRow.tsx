"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";

/**
 * A row of cards that scrolls sideways. On phones it is swiped (cards snap, the next one peeks in);
 * on computers it has arrows. With `speed` it also moves by itself: one card at a time, an eased
 * slide and a pause (faster speed = shorter pause). It waits while a visitor touches it, points at
 * it, scrolls it or tabs into it, while it is off screen or the tab is hidden, and never moves for
 * visitors who asked their device for less motion. At the end it glides back to the first card.
 *
 * The cards are the row's own children (no wrapper), so each card keeps its place for the
 * colours of Admin → Card designs.
 */
export function TripRow({ children, label, speed = 0 }: { children: React.ReactNode; label: string; speed?: number }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || speed <= 0) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    // One card at a time: an eased slide to the next card, then a pause (like a shop carousel).
    // The browser animates the scroll itself, so it stays smooth even on slow phones.
    const pause = Math.min(6000, Math.max(1800, 76000 / speed));
    let timer = 0;
    let visible = false;
    let pointing = false;
    let waitUntil = 0;
    const step = () => {
      timer = window.setTimeout(step, pause);
      if (!visible || pointing || reduce.matches || document.hidden || performance.now() < waitUntil || el.contains(document.activeElement)) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max < 8) return;
      // The next card's own snap point, so the slide ends exactly where the row would snap.
      const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
      const box = el.getBoundingClientRect().left;
      const stops = [...el.children].map((c) => c.getBoundingClientRect().left - box + el.scrollLeft - pad);
      const next = stops.find((x) => x > el.scrollLeft + 4);
      // At the end it glides back to the first card.
      const to = el.scrollLeft >= max - 4 || next === undefined ? 0 : Math.min(max, next);
      el.scrollTo({ left: to, behavior: "smooth" });
    };
    const seen = new IntersectionObserver(
      ([e]) => {
        visible = Boolean(e?.isIntersecting);
        if (visible && !timer) timer = window.setTimeout(step, pause);
      },
      { threshold: 0.35 }
    );
    seen.observe(el);
    const enter = (e: PointerEvent) => {
      if (e.pointerType === "mouse") pointing = true;
    };
    const leave = () => {
      pointing = false;
      waitUntil = performance.now() + 1500;
    };
    const touched = () => {
      waitUntil = performance.now() + 6000;
    };
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointerdown", touched, { passive: true });
    el.addEventListener("touchstart", touched, { passive: true });
    el.addEventListener("wheel", touched, { passive: true });
    return () => {
      window.clearTimeout(timer);
      seen.disconnect();
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("pointerdown", touched);
      el.removeEventListener("touchstart", touched);
      el.removeEventListener("wheel", touched);
    };
  }, [speed]);

  const move = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    el.dispatchEvent(new Event("wheel"));
    const max = el.scrollWidth - el.clientWidth;
    const to = el.scrollLeft + dir * el.clientWidth * 0.85;
    el.scrollTo({ left: dir > 0 && el.scrollLeft >= max - 4 ? 0 : Math.max(0, to), behavior: "smooth" });
  };

  return (
    <div className="trip-row-wrap relative">
      <div ref={ref} role="region" aria-label={label} tabIndex={0} className="trip-row">
        {children}
      </div>
      <button type="button" aria-label="Previous cards" onClick={() => move(-1)} className="trip-row-arrow left-0 -translate-x-1/2">
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </button>
      <button type="button" aria-label="More cards" onClick={() => move(1)} className="trip-row-arrow right-0 translate-x-1/2">
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
}

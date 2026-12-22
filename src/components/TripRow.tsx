"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef } from "react";

/**
 * A row of cards that scrolls sideways. On phones it is swiped (cards snap, the next one peeks in);
 * on computers it has arrows. With `speed` (pixels a second) it also glides by itself, slowly,
 * and stops the moment a visitor touches it, points at it, scrolls it or tabs into it, while it is
 * off screen or the tab is hidden, and for visitors who asked their device for less motion.
 * At the end it glides back to the first card after a short pause.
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
    let raf = 0;
    let last = 0;
    let pos = el.scrollLeft;
    let waitUntil = performance.now() + 1800;
    let pointing = false;
    const wait = (ms: number) => {
      waitUntil = Math.max(waitUntil, performance.now() + ms);
    };
    const step = (t: number) => {
      raf = requestAnimationFrame(step);
      const dt = last ? Math.min(t - last, 50) : 0;
      last = t;
      if (pointing || reduce.matches || document.hidden || t < waitUntil || el.contains(document.activeElement)) {
        delete el.dataset.gliding;
        pos = el.scrollLeft;
        return;
      }
      const max = el.scrollWidth - el.clientWidth;
      if (max < 8) return;
      if (pos >= max - 1) {
        wait(2600);
        delete el.dataset.gliding;
        el.scrollTo({ left: 0, behavior: "smooth" });
        return;
      }
      el.dataset.gliding = "";
      pos = Math.min(max, pos + (speed * dt) / 1000);
      el.scrollLeft = Math.round(pos);
    };
    const start = () => {
      if (!raf) {
        last = 0;
        raf = requestAnimationFrame(step);
      }
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      delete el.dataset.gliding;
    };
    const seen = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()), { threshold: 0.35 });
    seen.observe(el);
    const enter = (e: PointerEvent) => {
      if (e.pointerType === "mouse") pointing = true;
    };
    const leave = () => {
      pointing = false;
      wait(1200);
    };
    const touched = () => wait(5000);
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointerdown", touched, { passive: true });
    el.addEventListener("touchstart", touched, { passive: true });
    el.addEventListener("wheel", touched, { passive: true });
    return () => {
      stop();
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

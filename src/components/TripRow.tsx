"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RowTiming } from "@/lib/card-looks";

/**
 * A row of cards that slides sideways, like the product carousel on cultshare.in: on phones one
 * card sits in the middle with the next ones peeking at the sides (smaller and softer); on computers
 * several show at once. Under it: previous, "4 of 6", next, and pause. With `timing` it moves by
 * itself, one card at a time with a quick eased slide; it waits while a visitor points at it,
 * touches it, scrolls it or tabs into it, while it is off screen or the tab is hidden, and never
 * moves for visitors who asked for less motion. It can always be swiped, dragged or stepped.
 *
 * The cards are the row's own children (no wrapper), so each card keeps its place for the
 * colours of Admin → Card designs.
 */
export function TripRow({ children, label, timing = null }: { children: React.ReactNode; label: string; timing?: RowTiming | null }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [at, setAt] = useState(0);
  const atRef = useRef(0);
  atRef.current = at;
  const [count, setCount] = useState(0);
  const [fits, setFits] = useState(true);
  const [paused, setPaused] = useState(false);
  const anim = useRef(0);
  const waitUntil = useRef(0);

  /** Where the row must scroll to put card `i` in its place (centre on phones, left edge on computers). */
  const stopOf = useCallback((el: HTMLDivElement, i: number) => {
    const c = el.children[i] as HTMLElement | undefined;
    if (!c) return 0;
    const box = el.getBoundingClientRect();
    const r = c.getBoundingClientRect();
    const centre = getComputedStyle(c).scrollSnapAlign.includes("center");
    const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
    const x = el.scrollLeft + (r.left - box.left) - (centre ? (box.width - r.width) / 2 : pad);
    return Math.max(0, Math.min(el.scrollWidth - el.clientWidth, x));
  }, []);

  const slideTo = useCallback(
    (i: number) => {
      const el = ref.current;
      if (!el) return;
      const to = stopOf(el, i);
      const from = el.scrollLeft;
      const glide = timing?.glide ?? 480;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        el.scrollLeft = to;
        return;
      }
      const start = performance.now();
      el.dataset.gliding = "";
      cancelAnimationFrame(anim.current);
      const frame = (t: number) => {
        const p = Math.min(1, (t - start) / glide);
        // Ease out: moves at once, then settles softly.
        el.scrollLeft = from + (to - from) * (1 - (1 - p) ** 4);
        if (p < 1) anim.current = requestAnimationFrame(frame);
        else delete el.dataset.gliding;
      };
      anim.current = requestAnimationFrame(frame);
    },
    [stopOf, timing?.glide]
  );

  // Which card is in place, and how far each card is from it (smaller and softer at the sides).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const measure = () => {
      raf = 0;
      const kids = [...el.children] as HTMLElement[];
      setCount(kids.length);
      setFits(el.scrollWidth - el.clientWidth < 8);
      const box = el.getBoundingClientRect();
      const centre = box.left + box.width / 2;
      let best = 0;
      let bestD = Infinity;
      kids.forEach((k, i) => {
        const r = k.getBoundingClientRect();
        const d = Math.abs(r.left + r.width / 2 - centre) / Math.max(1, r.width);
        k.style.setProperty("--near", String(Math.min(1.2, d).toFixed(3)));
        const edge = getComputedStyle(k).scrollSnapAlign.includes("center") ? d : Math.abs(r.left - box.left - (parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0));
        if (edge < bestD) {
          bestD = edge;
          best = i;
        }
      });
      if (el.scrollLeft >= el.scrollWidth - el.clientWidth - 4 && !getComputedStyle(kids[0] ?? el).scrollSnapAlign.includes("center")) best = kids.length - 1;
      setAt(best);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
    };
    measure();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [children]);

  // Moves by itself, one card at a time.
  useEffect(() => {
    const el = ref.current;
    if (!el || !timing || timing.pause <= 0 || paused) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let pointing = false;
    const seen = new IntersectionObserver(([e]) => (visible = Boolean(e?.isIntersecting)), { threshold: 0.35 });
    seen.observe(el);
    const timer = window.setInterval(() => {
      if (!visible || pointing || reduce.matches || document.hidden || performance.now() < waitUntil.current || el.contains(document.activeElement)) return;
      if (el.scrollWidth - el.clientWidth < 8) return;
      const kids = el.children.length;
      const atEnd = el.scrollLeft >= el.scrollWidth - el.clientWidth - 4;
      const next = atEnd || atRef.current + 1 >= kids ? 0 : atRef.current + 1;
      atRef.current = next;
      setAt(next);
      slideTo(next);
    }, timing.pause);
    const enter = (e: PointerEvent) => {
      if (e.pointerType === "mouse") pointing = true;
    };
    const leave = () => {
      pointing = false;
      waitUntil.current = performance.now() + 1200;
    };
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    return () => {
      window.clearInterval(timer);
      seen.disconnect();
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
    };
  }, [timing, paused, slideTo]);

  // A visitor's own swipe or scroll always wins over a slide in progress.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const touched = () => {
      waitUntil.current = performance.now() + 5000;
      cancelAnimationFrame(anim.current);
      delete el.dataset.gliding;
    };
    el.addEventListener("pointerdown", touched, { passive: true });
    el.addEventListener("touchstart", touched, { passive: true });
    el.addEventListener("wheel", touched, { passive: true });
    return () => {
      el.removeEventListener("pointerdown", touched);
      el.removeEventListener("touchstart", touched);
      el.removeEventListener("wheel", touched);
    };
  }, []);

  // Computers: the row can be dragged with the mouse (a drag never counts as a click on a card).
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let startX = 0;
    let startLeft = 0;
    let down = false;
    let moved = false;
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      down = true;
      moved = false;
      startX = e.clientX;
      startLeft = el.scrollLeft;
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) < 6) return;
      if (!moved) {
        moved = true;
        el.dataset.gliding = "";
        el.dataset.dragging = "";
        el.setPointerCapture(e.pointerId);
      }
      el.scrollLeft = startLeft - dx;
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      down = false;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      delete el.dataset.dragging;
      delete el.dataset.gliding;
    };
    const onClick = (e: MouseEvent) => {
      if (!moved) return;
      moved = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const noGhost = (e: DragEvent) => e.preventDefault();
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("click", onClick, true);
    el.addEventListener("dragstart", noGhost);
    return () => {
      el.removeEventListener("dragstart", noGhost);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("click", onClick, true);
    };
  }, []);

  const step = (d: number) => {
    waitUntil.current = performance.now() + 4000;
    const next = (at + d + count) % Math.max(1, count);
    setAt(next);
    slideTo(next);
  };

  return (
    <div className="trip-row-wrap relative">
      <div ref={ref} role="region" aria-label={label} tabIndex={0} className="trip-row">
        {children}
      </div>
      {count > 1 && !fits && (
        <div className="row-controls">
          <button type="button" onClick={() => step(-1)} aria-label="Previous" className="row-btn">
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="row-count" aria-live="polite">{`${at + 1} of ${count}`}</span>
          <button type="button" onClick={() => step(1)} aria-label="Next" className="row-btn">
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
          {timing && timing.pause > 0 && (
            <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"} aria-pressed={paused} className="row-btn">
              {paused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";
import type { RowTiming } from "@/lib/card-looks";

/**
 * A row of cards that scrolls sideways. On phones it is swiped (cards snap, the next one peeks in);
 * on computers it scrolls with the trackpad or keyboard (no arrows). With `speed` it also moves by itself: one card at a time, an eased
 * slide and a pause (faster speed = shorter pause). It waits while a visitor touches it, points at
 * it, scrolls it or tabs into it, while it is off screen or the tab is hidden, and never moves for
 * visitors who asked their device for less motion. At the end it glides back to the first card.
 *
 * The cards are the row's own children (no wrapper), so each card keeps its place for the
 * colours of Admin → Card designs.
 */
export function TripRow({ children, label, timing = null }: { children: React.ReactNode; label: string; timing?: RowTiming | null }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !timing || timing.pause <= 0) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    // One card at a time: an eased slide to the next card, then a pause (like a shop carousel).
    // Both times come from Admin → Card designs (whole site, or this section).
    const { pause, glide } = timing;
    let anim = 0;
    const slideTo = (to: number) => {
      const from = el.scrollLeft;
      const start = performance.now();
      el.dataset.gliding = "";
      cancelAnimationFrame(anim);
      const frame = (t: number) => {
        const p = Math.min(1, (t - start) / glide);
        // Ease out: moves at once, then settles softly (feels quicker and smoother than ease-in-out).
        const e = 1 - (1 - p) ** 4;
        el.scrollLeft = from + (to - from) * e;
        if (p < 1) anim = requestAnimationFrame(frame);
        else delete el.dataset.gliding;
      };
      anim = requestAnimationFrame(frame);
    };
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
      slideTo(to);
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
      // A visitor's own swipe always wins over a slide in progress.
      cancelAnimationFrame(anim);
      delete el.dataset.gliding;
    };
    el.addEventListener("pointerenter", enter);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointerdown", touched, { passive: true });
    el.addEventListener("touchstart", touched, { passive: true });
    el.addEventListener("wheel", touched, { passive: true });
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(anim);
      seen.disconnect();
      el.removeEventListener("pointerenter", enter);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("pointerdown", touched);
      el.removeEventListener("touchstart", touched);
      el.removeEventListener("wheel", touched);
    };
  }, [timing?.pause, timing?.glide]);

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
      // Let the row settle on the nearest card.
      delete el.dataset.gliding;
    };
    const onClick = (e: MouseEvent) => {
      if (!moved) return;
      moved = false;
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("click", onClick, true);
    // No picture or link "ghost" dragging out of the row.
    const noGhost = (e: DragEvent) => e.preventDefault();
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

  return (
    <div className="trip-row-wrap relative">
      <div ref={ref} role="region" aria-label={label} tabIndex={0} className="trip-row">
        {children}
      </div>
    </div>
  );
}

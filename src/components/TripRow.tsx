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
 * The cards are the row's own children (no wrapper). The row loops endlessly (see `settle`).
 */
const isClone = (k: Element) => k.hasAttribute("data-clone");

export function TripRow({ children, label, timing = null }: { children: React.ReactNode; label: string; timing?: RowTiming | null }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [at, setAt] = useState(0);
  const [count, setCount] = useState(0);
  const [fits, setFits] = useState(true);
  const [paused, setPaused] = useState(false);
  const anim = useRef(0);
  const waitUntil = useRef(0);
  /** The card in place right now (it may be one of the copies at the ends). */
  const current = useRef<HTMLElement | null>(null);
  const touching = useRef(false);
  /** The row does its setup (end copies, measuring) only once it comes near the screen. */
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || awake) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setAwake(true);
          io.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [awake]);

  /** Where the row must scroll to put a card in its place (centre on phones, left edge on computers). */
  const stopOf = useCallback((el: HTMLDivElement, c: HTMLElement) => {
    const box = el.getBoundingClientRect();
    const r = c.getBoundingClientRect();
    const centre = getComputedStyle(c).scrollSnapAlign.includes("center");
    const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
    const x = el.scrollLeft + (r.left - box.left) - (centre ? (box.width - r.width) / 2 : pad);
    return Math.max(0, Math.min(el.scrollWidth - el.clientWidth, x));
  }, []);

  /**
   * Endless loop: the row carries a few copies of its last cards before the first and of its first
   * cards after the last. When a copy comes to rest in place, the row jumps, invisibly, to the real
   * card it copies, so it can keep going the same way for ever.
   */
  const settle = useCallback(() => {
    const el = ref.current;
    const c = current.current;
    if (!el || !c || !isClone(c) || touching.current || el.dataset.gliding !== undefined) return;
    const twin = [...el.children].filter((k) => !isClone(k))[Number(c.dataset.of)] as HTMLElement | undefined;
    if (!twin) return;
    el.dataset.gliding = "";
    el.scrollLeft += twin.offsetLeft - c.offsetLeft;
    current.current = twin;
    requestAnimationFrame(() => delete el.dataset.gliding);
  }, []);

  const slideTo = useCallback(
    (c: HTMLElement | null | undefined) => {
      const el = ref.current;
      if (!el || !c) return;
      const to = stopOf(el, c);
      const from = el.scrollLeft;
      const glide = timing?.glide ?? 480;
      current.current = c;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        el.scrollLeft = to;
        settle();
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
        else {
          delete el.dataset.gliding;
          settle();
        }
      };
      anim.current = requestAnimationFrame(frame);
    },
    [stopOf, settle, timing?.glide]
  );

  // The copies at both ends (made again whenever the cards change).
  useEffect(() => {
    const el = ref.current;
    if (!el || !awake) return;
    el.querySelectorAll(":scope > [data-clone]").forEach((k) => k.remove());
    const real = [...el.children] as HTMLElement[];
    setCount(real.length);
    const overflow = el.scrollWidth - el.clientWidth > 8;
    setFits(!overflow);
    if (real.length < 2 || !overflow) return;
    const n = Math.min(real.length, 5);
    const copy = (k: HTMLElement, i: number) => {
      const c = k.cloneNode(true) as HTMLElement;
      c.setAttribute("data-clone", "");
      c.dataset.of = String(i);
      c.setAttribute("aria-hidden", "true");
      c.setAttribute("inert", "");
      c.querySelectorAll("dialog, [id]").forEach((x) => (x.tagName === "DIALOG" ? x.remove() : x.removeAttribute("id")));
      c.querySelectorAll("video, .card-slides").forEach((v) => v.remove());
      // Copies show the card's main photo straight away (no late, pale load when they slide in).
      c.querySelectorAll("img").forEach((im) => im.setAttribute("loading", "eager"));
      return c;
    };
    const first = real[0];
    real.slice(-n).forEach((k, j) => el.insertBefore(copy(k, real.length - n + j), first));
    real.slice(0, n).forEach((k, i) => el.appendChild(copy(k, i)));
    el.dataset.gliding = "";
    el.scrollLeft = stopOf(el, first);
    current.current = first;
    requestAnimationFrame(() => delete el.dataset.gliding);
    return () => el.querySelectorAll(":scope > [data-clone]").forEach((k) => k.remove());
  }, [children, stopOf, awake]);

  // Which card is in place, and how far each card is from it (the side cards sit smaller, behind).
  useEffect(() => {
    const el = ref.current;
    if (!el || !awake) return;
    let raf = 0;
    let rest = 0;
    const measure = () => {
      raf = 0;
      const kids = [...el.children] as HTMLElement[];
      if (kids.length === 0) return;
      // Read everything first, then write: one layout per frame instead of one per card.
      const box = el.getBoundingClientRect();
      const centre = box.left + box.width / 2;
      const pad = parseFloat(getComputedStyle(el).scrollPaddingLeft) || 0;
      const centred = getComputedStyle(kids[0]).scrollSnapAlign.includes("center");
      const rects = kids.map((k) => k.getBoundingClientRect());
      let best: HTMLElement | null = null;
      let bestD = Infinity;
      kids.forEach((k, i) => {
        const r = rects[i];
        const d = Math.abs(r.left + r.width / 2 - centre) / Math.max(1, r.width);
        const near = Math.min(1.2, d).toFixed(3);
        if (k.dataset.near !== near) {
          k.dataset.near = near;
          k.style.setProperty("--near", near);
          k.style.zIndex = String(50 - Math.round(d * 10));
        }
        const edge = centred ? d : Math.abs(r.left - box.left - pad);
        if (edge < bestD) {
          bestD = edge;
          best = k;
        }
      });
      if (!best) return;
      const b = best as HTMLElement;
      if (el.dataset.gliding === undefined || !current.current) current.current = b;
      const real = kids.filter((k) => !isClone(k));
      setAt(isClone(b) ? Number(b.dataset.of) : Math.max(0, real.indexOf(b)));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(measure);
      window.clearTimeout(rest);
      rest = window.setTimeout(settle, 160);
    };
    const onResize = () => {
      if (current.current) el.scrollLeft = stopOf(el, current.current);
      onScroll();
    };
    measure();
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(rest);
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
    };
  }, [children, settle, stopOf, awake]);

  // Moves by itself, one card at a time, always forwards (the loop never runs back).
  useEffect(() => {
    const el = ref.current;
    if (!el || !timing || timing.pause <= 0 || paused) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let pointing = false;
    const seen = new IntersectionObserver(([e]) => (visible = Boolean(e?.isIntersecting)), { threshold: 0.35 });
    seen.observe(el);
    const timer = window.setInterval(() => {
      if (!visible || pointing || touching.current || reduce.matches || document.hidden || performance.now() < waitUntil.current || el.contains(document.activeElement)) return;
      if (el.scrollWidth - el.clientWidth < 8) return;
      slideTo((current.current?.nextElementSibling as HTMLElement | null) ?? (el.firstElementChild as HTMLElement | null));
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

  // A finger on the row: no loop jump and no moving by itself until it lifts.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const down = () => (touching.current = true);
    const up = () => {
      touching.current = false;
      window.setTimeout(settle, 400);
    };
    el.addEventListener("touchstart", down, { passive: true });
    el.addEventListener("touchend", up, { passive: true });
    el.addEventListener("touchcancel", up, { passive: true });
    return () => {
      el.removeEventListener("touchstart", down);
      el.removeEventListener("touchend", up);
      el.removeEventListener("touchcancel", up);
    };
  }, [settle]);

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
    const c = current.current;
    const el = ref.current;
    if (!el || !c) return;
    slideTo((d > 0 ? c.nextElementSibling : c.previousElementSibling) as HTMLElement | null);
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

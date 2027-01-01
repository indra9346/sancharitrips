"use client";

import { ArrowRight, Search, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { latinQuery, normalize, typoDistance } from "@/lib/places/search";

/** One open date of one trip, prepared on the server (home page) so the card needs no data fetch. */
export interface DeckItem {
  id: string;
  slug: string;
  place: string;
  title: string;
  /** "Fri 8 – Sat 9 Jan" */
  when: string;
  /** Big date on the left: day number and short month of the start day. */
  day: string;
  month: string;
  weekday: string;
  length: string;
  seats: string;
  tone: "open" | "few" | "full";
  price: string;
  strike: string | null;
  womenOnly: boolean;
  /** Lower-case words the search looks through: names, region, months, aliases. */
  find: string;
}

/** Every query word must be in the trip's words (or, for long words, one typo away). */
function matches(item: DeckItem, words: string[]): boolean {
  const hay = item.find;
  const hayWords = hay.split(" ");
  return words.every((w) => hay.includes(w) || (w.length >= 5 && hayWords.some((h) => h.length >= 4 && typoDistance(w, h.slice(0, w.length + 1), 1) <= 1)));
}

const SHOW = 4; // search results listed at once
/** Upcoming dates the roller steps through, earliest first: up to 10. */
const DECK = 10;
const EVERY = 2600;

function Row({ i }: { i: DeckItem }) {
  return (
    <Link prefetch={false} href={`/trips/${i.slug}?date=${i.id}#book`} className="deck-row" draggable={false}>
      <span className="deck-pill">
        <b>{i.day}</b>
        {i.month}
      </span>
      <span className="deck-mid">
        <span className="deck-name" title={i.title}>
          {i.place}
        </span>
        <span className="deck-meta">
          {i.length} · {i.weekday}
        </span>
      </span>
      <span className="deck-hit-price">{i.price}</span>
      <ArrowRight className="deck-go h-4 w-4 shrink-0" aria-hidden="true" />
    </Link>
  );
}

/**
 * The home page's first card: a search box, and under it one slim box the same size that shows the
 * next four trip dates one after another (date, trip, place, length, price), changing every 2.6 s.
 * It waits while a visitor points at it, touches it or tabs into it, never moves for visitors who
 * asked for less motion, and can be swiped or stepped with the dots. Typing lists the matching dates
 * (by trip, place, region or month; typos and Kannada script work); Enter opens the first.
 */
export function UpcomingDeck({ items, from }: { items: DeckItem[]; from: string }) {
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  const [hold, setHold] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  const release = useRef(0);
  const next = items.slice(0, DECK);
  const n = next.length;

  const words = useMemo(() => normalize(latinQuery(text)).split(" ").filter(Boolean), [text]);
  const hits = useMemo(() => (words.length ? items.filter((i) => matches(i, words)) : []), [items, words]);
  const searching = words.length > 0;

  useEffect(() => {
    const el = box.current;
    if (!el || n < 2 || hold || searching) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => {
      if (!document.hidden && !el.contains(document.activeElement)) setAt((a) => (a + 1) % n);
    }, EVERY);
    return () => window.clearInterval(t);
  }, [n, hold, searching]);

  // Two-way link with the phone bar: its "Book now" names the trip showing here and books it.
  const shownItem = searching ? hits[0] : next[at];
  useEffect(() => {
    if (!shownItem) return;
    const pick = { place: shownItem.place, href: `/trips/${shownItem.slug}?date=${shownItem.id}` };
    try {
      sessionStorage.setItem("s_pick", JSON.stringify(pick));
    } catch {
      /* private mode */
    }
    window.dispatchEvent(new CustomEvent("sanchari:pick", { detail: pick }));
  }, [shownItem]);

  const pause = () => {
    setHold(true);
    window.clearTimeout(release.current);
    release.current = window.setTimeout(() => setHold(false), 5000);
  };
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  if (n === 0) return null;

  return (
    <aside aria-label="Upcoming trips" className="deck">
      <div className="deck-head">
        <p className="deck-kicker">{`Upcoming trips from ${from}`}</p>
        <span className="deck-count">{`${items.length} dates open`}</span>
      </div>

      <label className="deck-search">
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="sr-only">Search trips, places or months</span>
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && hits[0]) window.location.assign(`/trips/${hits[0].slug}?date=${hits[0].id}#book`);
            if (e.key === "Escape") setText("");
          }}
          placeholder="Search trips, places or months"
          autoComplete="off"
          enterKeyHint="search"
        />
        {text && (
          <button type="button" onClick={() => setText("")} aria-label="Clear search" className="deck-clear">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </label>

      {searching ? (
        <div className="deck-results" aria-live="polite">
          {hits.length === 0 ? (
            <p className="deck-empty">
              No trips match your search.{" "}
              <Link prefetch={false} href="/trips" className="underline underline-offset-4">
                See all trips
              </Link>
            </p>
          ) : (
            <ul>
              {hits.slice(0, SHOW).map((i) => (
                <li key={i.id}>
                  <Row i={i} />
                </li>
              ))}
              {hits.length > SHOW && (
                <li>
                  <Link prefetch={false} href="/trips" className="deck-more">
                    {`See all ${hits.length} dates`} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </li>
              )}
            </ul>
          )}
        </div>
      ) : (
        <div
          ref={box}
          className="deck-ticker"
          onPointerEnter={(e) => e.pointerType === "mouse" && setHold(true)}
          onPointerLeave={(e) => e.pointerType === "mouse" && setHold(false)}
          onPointerDown={(e) => {
            swipe.current = { x: e.clientX, y: e.clientY };
            if (e.pointerType !== "mouse") pause();
          }}
          onPointerUp={(e) => {
            const s = swipe.current;
            swipe.current = null;
            if (!s) return;
            const dx = e.clientX - s.x;
            // Sideways swipe: next or previous date (up and down stays page scrolling).
            if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(e.clientY - s.y)) {
              swiped.current = true;
              setAt((a) => (a + (dx < 0 ? 1 : n - 1)) % n);
            }
          }}
          onClickCapture={(e) => {
            // A swipe is not a tap on the trip.
            if (swiped.current) {
              swiped.current = false;
              e.preventDefault();
              e.stopPropagation();
            }
          }}
        >
          <div className="deck-reel" style={{ transform: `translateY(${-at * 100}%)` }}>
            {next.map((i, k) => (
              <div key={i.id} className="deck-cell" aria-hidden={k !== at} inert={k !== at}>
                <Row i={i} />
              </div>
            ))}
          </div>
          {n > 1 && (
            <DeckWheel
              count={n}
              at={at}
              label={`${next[at]?.day} ${next[at]?.month}: ${next[at]?.place}`}
              onStep={(d) => {
                pause();
                setAt((a) => (a + d + n) % n);
              }}
            />
          )}
        </div>
      )}
    </aside>
  );
}

/**
 * A small scroll wheel, like the one on a mouse, beside the trip row: roll the mouse wheel over it,
 * or drag it up and down with a finger (the lit dot follows the finger and loops round at the ends),
 * and the next four dates step one by one; a flick keeps it turning a little. Its ridges turn
 * with the finger, every step gives a light tick of vibration on phones that support it, and while
 * it is in use the page neither scrolls nor opens a trip. Arrow keys work when it has focus.
 */
function DeckWheel({ count, at, label, onStep }: { count: number; at: number; label: string; onStep: (d: number) => void }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const haptic = useRef<HTMLLabelElement | null>(null);
  const [roll, setRoll] = useState(0);
  const stepRef = useRef(onStep);
  stepRef.current = onStep;

  // One step: the callback, the ridges move on, and a tick (Android: vibrate; iPhone: the system
  // switch's own haptic, through a hidden switch control).
  const atRef = useRef(at);
  atRef.current = at;
  const tick = useCallback((d: number) => {
    // Going past either end loops round (a wheel has no end): a firmer double tick says so.
    const wraps = (atRef.current + d < 0) || (atRef.current + d >= count);
    stepRef.current(d);
    setRoll((r) => r + d * 11);
    try {
      // Browsers refuse (and log an error) until the visitor has touched the page.
      const touched = navigator.userActivation?.hasBeenActive ?? true;
      if (typeof navigator.vibrate === "function") {
        if (touched) navigator.vibrate(wraps ? [14, 40, 14] : 12);
      }
      else haptic.current?.click();
    } catch {
      /* no haptics here */
    }
  }, [count]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let acc = 0;
    let last = 0;
    // Must not be passive: the page must not scroll while the wheel turns.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      acc += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const now = performance.now();
      if (Math.abs(acc) >= 30 && now - last > 140) {
        tick(acc > 0 ? 1 : -1);
        acc = 0;
        last = now;
      }
    };
    let startY = 0;
    let moved = 0;
    let dragging = false;
    let lastY = 0;
    let lastT = 0;
    let speed = 0; // px per ms, + is downwards
    let fling: number[] = [];
    const clearFling = () => {
      fling.forEach((f) => window.clearTimeout(f));
      fling = [];
    };
    const onDown = (e: PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      clearFling();
      dragging = true;
      startY = lastY = e.clientY;
      lastT = performance.now();
      moved = 0;
      speed = 0;
      el.setPointerCapture(e.pointerId);
      el.dataset.grab = "";
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      e.preventDefault();
      const now = performance.now();
      speed = speed * 0.6 + ((e.clientY - lastY) / Math.max(1, now - lastT)) * 0.4;
      lastY = e.clientY;
      lastT = now;
      const dy = e.clientY - startY;
      // The ridges follow the finger exactly, like a real wheel under the thumb.
      setRoll((r) => r + (dy - moved));
      moved = dy;
      if (Math.abs(dy) >= 20) {
        // The lit dot goes the way the finger goes: down is the next date, up the one before.
        tick(dy > 0 ? 1 : -1);
        startY = e.clientY;
        moved = 0;
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      delete el.dataset.grab;
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      // A flick keeps the wheel turning a little, slowing down, then it rests where it stops.
      if (performance.now() - lastT < 80 && Math.abs(speed) > 0.45) {
        const steps = Math.min(3, Math.round(Math.abs(speed) * 2));
        const d = speed > 0 ? 1 : -1;
        let delay = 0;
        for (let s = 0; s < steps; s++) {
          delay += 90 + s * 60;
          fling.push(window.setTimeout(() => tick(d), delay));
        }
      }
    };
    const stop = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("click", stop);
    el.addEventListener("touchmove", stop, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("click", stop);
      el.removeEventListener("touchmove", stop);
      clearFling();
    };
  }, [tick]);

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label="Scroll through the upcoming dates"
      aria-valuemin={1}
      aria-valuemax={count}
      aria-valuenow={at + 1}
      aria-valuetext={label}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowRight") {
          e.preventDefault();
          tick(1);
        }
        if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
          e.preventDefault();
          tick(-1);
        }
      }}
      className="deck-wheel"
    >
      <span className="deck-wheel-ridges" style={{ backgroundPositionY: `${roll}px` }} aria-hidden="true" />
      {/* Where you are among the dates: the thumb slides up and down with the wheel and stays there. */}
      <span className="deck-wheel-track" aria-hidden="true">
        <span className="deck-wheel-thumb" style={{ top: `${count > 1 ? (at / (count - 1)) * 100 : 0}%` }} />
      </span>
      {/* iPhone haptics: tapping a system switch gives a tick (hidden, not for reading). */}
      <label ref={haptic} className="sr-only" aria-hidden="true">
        {/* @ts-expect-error - "switch" is Safari's own attribute */}
        <input type="checkbox" switch="" tabIndex={-1} />
      </label>
    </div>
  );
}

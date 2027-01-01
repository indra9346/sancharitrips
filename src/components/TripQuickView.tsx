"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useRef } from "react";

/**
 * The full view of one trip card. The card itself stays short (photo, name, date, price); tapping it
 * opens this panel over the page with everything else (seats, what is included, booking button).
 * It closes with the ✕, a tap outside, Esc, the phone's Back button, or a swipe down on phones.
 *
 * It listens to the card's own `card-tap-link`, so without JavaScript (or with Ctrl/⌘-click) the
 * card still opens the trip page as before. A drag of a sliding row never opens it (TripRow stops
 * that click first).
 */
export function TripQuickView({ slug, title, children }: { slug: string; title: string; children: React.ReactNode }) {
  const dlg = useRef<HTMLDialogElement | null>(null);
  const spot = useRef<HTMLSpanElement | null>(null);
  const hash = `#trip-${slug}`;

  const finish = useCallback(() => {
    const d = dlg.current;
    if (!d?.open || d.dataset.closing !== undefined) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return d.close();
    d.dataset.closing = "";
    window.setTimeout(() => {
      delete d.dataset.closing;
      d.style.removeProperty("translate");
      d.close();
    }, 190);
  }, []);

  // ✕, Esc and a tap outside go back one step when the panel added one, so Back never reopens it.
  const close = useCallback(() => {
    if (window.location.hash === hash) window.history.back();
    else finish();
  }, [finish, hash]);

  useEffect(() => {
    const card = spot.current?.closest("article");
    const link = card?.querySelector<HTMLAnchorElement>(".card-tap-link");
    const d = dlg.current;
    if (!link || !d) return;
    const open = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      d.showModal();
      d.querySelector<HTMLElement>(".qs-scroll")?.scrollTo(0, 0);
      if (window.location.hash !== hash) window.history.pushState(null, "", hash);
    };
    const onPop = () => {
      if (window.location.hash !== hash) finish();
    };
    const onCancel = (e: Event) => {
      e.preventDefault();
      close();
    };
    link.addEventListener("click", open);
    window.addEventListener("popstate", onPop);
    d.addEventListener("cancel", onCancel);
    return () => {
      link.removeEventListener("click", open);
      window.removeEventListener("popstate", onPop);
      d.removeEventListener("cancel", onCancel);
    };
  }, [close, finish, hash]);

  // Phones: pull the panel down from its top to close it.
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    let y0 = 0;
    let dy = 0;
    let pulling = false;
    const start = (e: TouchEvent) => {
      const scroller = d.querySelector<HTMLElement>(".qs-scroll");
      if (window.innerWidth >= 640 || (scroller && scroller.scrollTop > 0)) return;
      pulling = true;
      y0 = e.touches[0].clientY;
      dy = 0;
    };
    const move = (e: TouchEvent) => {
      if (!pulling) return;
      dy = Math.max(0, e.touches[0].clientY - y0);
      d.style.translate = `0 ${dy}px`;
    };
    const end = () => {
      if (!pulling) return;
      pulling = false;
      if (dy > 110) close();
      else d.style.removeProperty("translate");
    };
    d.addEventListener("touchstart", start, { passive: true });
    d.addEventListener("touchmove", move, { passive: true });
    d.addEventListener("touchend", end);
    d.addEventListener("touchcancel", end);
    return () => {
      d.removeEventListener("touchstart", start);
      d.removeEventListener("touchmove", move);
      d.removeEventListener("touchend", end);
      d.removeEventListener("touchcancel", end);
    };
  }, [close]);

  return (
    <>
      <span ref={spot} hidden />
      <dialog
        ref={dlg}
        aria-label={title}
        className="quick-sheet"
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
      >
        <div className="qs-scroll">
          <span className="qs-grip" aria-hidden="true" />
          <button type="button" onClick={close} aria-label="Close" className="qs-close">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
          {children}
        </div>
      </dialog>
    </>
  );
}

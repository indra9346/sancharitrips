"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const MIXED = ["rise", "left", "zoom", "right"] as const;

/**
 * Sections arrive as they come into view (Admin → Card designs → "How page sections come in"):
 * each in its own way in turn (mixed), or all one way. A section already on screen when the page
 * opens is shown at once, so nothing ever flashes or waits. Every page's top-level sections are
 * picked up again after each page change. Styles: globals.css ([data-reveal] / [data-in]).
 */
export function ScrollReveal({ mode }: { mode: "mixed" | "rise" | "slide" | "zoom" | "off" }) {
  const pathname = usePathname();

  useEffect(() => {
    if (mode === "off" || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const sections = [...document.querySelectorAll<HTMLElement>("main section")].filter((s) => !s.parentElement?.closest("section"));
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          (e.target as HTMLElement).dataset.in = "";
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.06 }
    );
    sections.forEach((s, i) => {
      if (s.dataset.reveal !== undefined) return;
      const r = s.getBoundingClientRect();
      // On screen already: shown as it is, no movement.
      if (r.top < window.innerHeight && r.bottom > 0) return;
      s.dataset.reveal = mode === "mixed" ? MIXED[i % 4] : mode === "slide" ? (i % 2 ? "right" : "left") : mode;
      io.observe(s);
    });
    // Backup: on every scroll (once per frame) any section on screen is let in, so none can stay
    // hidden even if the watcher above is late.
    let frame = 0;
    const check = () => {
      frame = 0;
      for (const s of sections) {
        if (s.dataset.reveal === undefined || s.dataset.in !== undefined) continue;
        const r = s.getBoundingClientRect();
        if (r.top < window.innerHeight * 0.94 && r.bottom > 0) s.dataset.in = "";
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [mode, pathname]);

  return null;
}

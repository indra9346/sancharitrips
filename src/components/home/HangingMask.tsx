"use client";

import { useEffect, useRef } from "react";

/**
 * The drishti bombe (guardian mask with lemon and conch), hung on the home hero like at a house
 * entrance: an iron hook fixed in the ceiling (the top edge of the first screen), the cord looped
 * over it and tied, and the mask hanging below. It sits behind the hero's words, so every line
 * stays readable.
 *
 * The motion is worked out like a real hanging object, not a fixed loop: the mask is a pendulum on
 * its cord, pushed now and then by a breeze and when the page is scrolled, and it settles slowly;
 * the lemon and conch hang on their own short cord under it, so they swing a beat behind; and the
 * whole piece turns gently on the cord. It runs only while on screen, after the page has opened,
 * and stays still for visitors who ask for less motion.
 */
export function HangingMask() {
  const swing = useRef<HTMLDivElement | null>(null);
  const body = useRef<HTMLDivElement | null>(null);
  const low = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const s = swing.current;
    const b = body.current;
    const l = low.current;
    if (!s || !b || !l) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Main swing (angle a, speed va), lower piece (angle p, absolute), turn on the cord (t).
    let a = 0.07, va = 0, p = 0.07, vp = 0, t = 0.15, vt = 0;
    let raf = 0, last = 0, visible = false, nextGust = performance.now() + 1500;
    let lastY = window.scrollY, lastScrollT = performance.now();

    const step = (now: number) => {
      raf = 0;
      if (!visible || document.hidden) return;
      const dt = Math.min(0.033, last ? (now - last) / 1000 : 0.016);
      last = now;
      if (!document.documentElement.hasAttribute("data-boot")) {
        // A breeze now and then: a soft push, sometimes stronger, from either side.
        if (now > nextGust) {
          const side = Math.random() < 0.5 ? -1 : 1;
          va += side * (0.05 + Math.random() * 0.09);
          vt += side * (0.08 + Math.random() * 0.12);
          nextGust = now + 2200 + Math.random() * 4200;
        }
        // Pendulum (period about 3 s) with air drag.
        const acc = -3.9 * Math.sin(a) - 0.32 * va;
        va += acc * dt;
        a += va * dt;
        // The lower piece is pulled towards the mask's line and thrown by the mask's motion.
        const accP = -22 * (p - a) - 1.6 * (vp - va) - 0.9 * acc;
        vp += accP * dt;
        p += vp * dt;
        // Slow turning on the cord, twisting back.
        vt += (-1.05 * t - 0.22 * vt) * dt;
        t += vt * dt;
      }
      s.style.transform = `rotate(${a}rad)`;
      b.style.transform = `rotateY(${t * 0.9}rad)`;
      l.style.transform = `rotate(${p - a}rad)`;
      raf = requestAnimationFrame(step);
    };
    const start = () => {
      if (!raf && visible) {
        last = 0;
        raf = requestAnimationFrame(step);
      }
    };
    // Scrolling the page gives the mask a nudge, like a hand brushing past it.
    const onScroll = () => {
      const now = performance.now();
      const v = (window.scrollY - lastY) / Math.max(16, now - lastScrollT);
      lastY = window.scrollY;
      lastScrollT = now;
      va += Math.max(-0.12, Math.min(0.12, v * 0.05));
    };
    const io = new IntersectionObserver(([e]) => {
      visible = Boolean(e?.isIntersecting);
      start();
    });
    io.observe(s);
    const onVis = () => start();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <div className="dm-hang" aria-hidden="true">
      {/* Everything below the hook's curl swings: the cord with its knot, then the mask. */}
      <div className="dm-swing" ref={swing}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="dm-cord" src="/media/ui/drishti-cord.webp" alt="" width={240} height={221} decoding="async" draggable={false} />
        <div className="dm-body" ref={body}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="dm-top" src="/media/ui/drishti-mask-top.webp" alt="" width={420} height={570} decoding="async" draggable={false} />
          {/* Light effects from the Flow film, placed on the face: a light running over the circuits,
              the eyes glowing with their irises turning, and the third eye shining. */}
          <span className="dm-sweep"><span /></span>
          <span className="dm-eye" style={{ left: "39.3%", top: "calc(var(--dm-w) * 257 / 420)" }}><span /></span>
          <span className="dm-eye dm-eye-r" style={{ left: "70.7%", top: "calc(var(--dm-w) * 264 / 420)" }}><span /></span>
          <span className="dm-third" style={{ left: "55.5%", top: "calc(var(--dm-w) * 205 / 420)" }} />
          <div className="dm-low" ref={low}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/media/ui/drishti-mask-low.webp" alt="" width={420} height={371} decoding="async" draggable={false} />
            {/* The little lights on the lemon twinkle; the conch flashes gold now and then. */}
            {[
              [172, 100, 0],
              [243, 100, 0.7],
              [218, 36, 1.3],
              [190, 150, 2.1],
              [248, 146, 2.8],
            ].map(([x, y, d]) => (
              <span key={`${x}-${y}`} className="dm-led" style={{ left: `${(x / 420) * 100}%`, top: `calc(var(--dm-w) * ${y} / 420)`, animationDelay: `${d}s` }} />
            ))}
            <span className="dm-conch" style={{ left: "47%", top: "calc(var(--dm-w) * 318 / 420)" }} />
          </div>
        </div>
      </div>
      {/* The forged iron hook fixed in the ceiling, with the cord looped over its curl (made in Google Flow). */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="dm-hook" src="/media/ui/drishti-hook.webp" alt="" width={240} height={268} decoding="async" draggable={false} />
    </div>
  );
}

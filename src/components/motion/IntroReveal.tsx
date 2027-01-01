"use client";

import { useEffect, useRef } from "react";

/**
 * The opening of the website (once per visit): the Sanchari logo forms out of the waves on a soft
 * paper-white screen, then the logo and its name fly, with a light 3D turn, into their place in the
 * top bar while the screen fades away to the page.
 *
 * Whether it plays is decided before the first paint by the small script in the store layout
 * (INTRO_SCRIPT): not for visitors who asked for less motion, not on slow "data saver"
 * connections, not for search engines, and only once per browser tab. The page underneath is
 * already loaded and never waits for it; a tap anywhere, Esc or "Skip" ends it at once.
 */

// Where the logo sits inside the video frame (608 × 448), as fractions of the frame.
const MARK = { x: 200 / 608, y: 36 / 448, w: 224 / 608, h: 256 / 448 };
const WORD = { x: 150 / 608, y: 296 / 448, w: 330 / 608, h: 116 / 448 };

/**
 * Runs right after the intro's markup, before the first paint: decides whether it plays and, if so,
 * starts the film at once (it does not wait for the page's JavaScript). A tap before the page is
 * ready simply closes it, and it can never stay longer than 9 s.
 */
export const INTRO_SCRIPT = `try{var d=document.documentElement,n=navigator,c=n.connection;if(!sessionStorage.getItem("s_intro")&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&!(c&&(c.saveData||/2g/.test(c.effectiveType||"")))&&!/bot|crawl|spider|lighthouse|slurp|preview/i.test(n.userAgent)){d.dataset.intro="1";sessionStorage.setItem("s_intro","1");var b=document.querySelector(".intro"),v=b&&b.querySelector("video");if(v){v.muted=true;v.src=v.canPlayType('video/webm; codecs="vp9"')?"/media/intro/sanchari-intro.webm":"/media/intro/sanchari-intro.mp4";v.playbackRate=1.15;var p=v.play();p&&p.catch(function(){})}b&&b.addEventListener("pointerdown",function(){if(!b.dataset.live){delete d.dataset.intro}});setTimeout(function(){delete d.dataset.intro},9000)}}catch(e){}`;

export function IntroReveal() {
  const box = useRef<HTMLDivElement | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const el = box.current;
    const vid = video.current;
    if (!root.dataset.intro || !el || !vid) return;
    let done = false;
    const timers: number[] = [];

    const finish = () => {
      delete root.dataset.intro;
      el.remove();
    };

    /** The logo leaves the video and flies to the top bar. */
    const fly = () => {
      if (done) return;
      done = true;
      const mark = document.querySelector<HTMLImageElement>(".site-logo-mark");
      const word = document.querySelector<HTMLImageElement>(".site-logo-word");
      const v = vid.getBoundingClientRect();
      const fadeBg = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1100, delay: 200, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" });
      if (!mark || !word || v.width === 0 || mark.getBoundingClientRect().width === 0) {
        fadeBg.onfinish = finish;
        return;
      }
      const flights = [
        [mark, MARK],
        [word, WORD],
      ] as const;
      const clones: HTMLElement[] = [];
      flights.forEach(([img, spot], i) => {
        const to = img.getBoundingClientRect();
        const from = { x: v.left + spot.x * v.width, y: v.top + spot.y * v.height, w: spot.w * v.width, h: spot.h * v.height };
        // Keep the artwork's own shape: fit it inside the spot where it sits in the video.
        const s0 = Math.min(from.w / to.width, from.h / to.height);
        const x0 = from.x + (from.w - to.width * s0) / 2;
        const y0 = from.y + (from.h - to.height * s0) / 2;
        const c = img.cloneNode(true) as HTMLImageElement;
        c.removeAttribute("srcset");
        c.src = img.currentSrc || img.src;
        c.className = "intro-flyer";
        Object.assign(c.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px` });
        document.body.appendChild(c);
        clones.push(c);
        const dx = x0 - to.left;
        const dy = y0 - to.top;
        // One continuous flight, sampled finely and run by the compositor: a soft arc (it lifts a
        // little first), a size change that feels even all the way (log scale), a light 3D turn
        // that peaks mid-air, a gentle start and a gentle landing. No joins, so no jerks.
        const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
        const lift = Math.min(70, Math.abs(dy) * 0.35);
        const turn = i ? -12 : 18;
        const frames: Keyframe[] = [];
        const N = 48;
        for (let k = 0; k <= N; k++) {
          const p = ease(k / N);
          const q = 1 - p;
          // Quadratic curve from the video spot to the top bar, through a point above the path.
          const cx = dx * 0.55;
          const cy = dy * 0.35 - lift;
          const x = q * q * dx + 2 * q * p * cx;
          const y = q * q * dy + 2 * q * p * cy;
          const s = Math.exp(Math.log(s0) * q);
          const r = Math.sin(Math.PI * p) * turn;
          const z = Math.sin(Math.PI * p) * 40;
          frames.push({ transform: `perspective(1000px) translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) scale(${s.toFixed(4)}) rotateY(${r.toFixed(2)}deg)` });
        }
        c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, fill: "forwards" });
        const a = c.animate(frames, { duration: 1500, delay: 120 + i * 60, easing: "linear", fill: "forwards" });
        if (i === 1)
          a.onfinish = () => {
            root.dataset.introLand = "1";
            finish();
            requestAnimationFrame(() => clones.forEach((k) => k.remove()));
            timers.push(window.setTimeout(() => delete root.dataset.introLand, 700));
          };
      });
      vid.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 320, delay: 60, easing: "ease-out", fill: "forwards" });
    };

    const skip = () => {
      if (done) return;
      fly();
    };

    el.dataset.live = "";
    // The film was started by INTRO_SCRIPT; it may even have finished already.
    if (vid.ended) {
      fly();
      return;
    }
    if (vid.paused) vid.play()?.catch(() => skip());
    // A slow or blocked video never holds the page back.
    timers.push(window.setTimeout(() => vid.readyState < 3 && vid.currentTime < 0.3 && skip(), 2600));
    timers.push(window.setTimeout(skip, 7000));
    vid.addEventListener("ended", fly);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && skip();
    el.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", skip, { passive: true });
    return () => {
      timers.forEach(clearTimeout);
      vid.removeEventListener("ended", fly);
      el.removeEventListener("pointerdown", skip);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", skip);
    };
  }, []);

  return (
    <div ref={box} className="intro" aria-hidden="true" suppressHydrationWarning>
      <video ref={video} className="intro-vid" muted playsInline preload="none" suppressHydrationWarning disablePictureInPicture disableRemotePlayback />
      <button type="button" className="intro-skip" tabIndex={-1}>
        Skip
      </button>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cssUrl } from "@/lib/festival-art";
import { showsOn, stripFiles, type FestivalTheme, type StripSpeed } from "@/lib/festival-theme";
import { useLiveTheme } from "./useLiveTheme";

const RATE: Record<StripSpeed, number> = { still: 0, slow: 0.5, normal: 1, fast: 1.8 };

const colours = (t: FestivalTheme): CSSProperties => ({ "--fest-from": t.colors.from, "--fest-to": t.colors.to, "--fest-accent": t.colors.accent }) as CSSProperties;

/** How solid the white behind the logo and menu is (see .fest-plate in globals.css). */
export const plate = (t: FestivalTheme) => ({ "--fest-plate": t.topbar.plate / 100 }) as CSSProperties;

/**
 * The film of the strip. The still picture (about 10 KB) is already there; the film is asked for
 * only after the page has loaded, and fades in over the same picture. It rests while the tab is
 * hidden, and is never fetched for visitors who save data, are on a slow line or prefer less motion.
 */
function StripFilm({ video, phoneVideo, speed, preview }: { video: string; phoneVideo: string; speed: StripSpeed; preview: "wide" | "phone" | null }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState("");
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (speed === "still") return;
    const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (!preview && (c?.saveData || /2g|3g/.test(c?.effectiveType ?? "") || window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
    let idle = 0;
    let timer = 0;
    const small = preview ? preview === "phone" : window.matchMedia("(max-width: 600px)").matches;
    const go = () => setSrc(small ? phoneVideo || video : video || phoneVideo);
    const start = () => {
      if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(go, { timeout: 2500 });
      else timer = window.setTimeout(go, 700);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      if (idle && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, [video, phoneVideo, speed, preview]);

  useEffect(() => {
    const v = ref.current;
    if (!v || !src) return;
    const sync = () => {
      if (document.visibilityState !== "visible") return v.pause();
      v.muted = true;
      v.defaultPlaybackRate = v.playbackRate = RATE[speed];
      void v.play().catch(() => undefined);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [src, speed]);

  if (!src || speed === "still") return null;
  return (
    <video
      ref={ref}
      src={src}
      muted
      loop
      playsInline
      preload="auto"
      tabIndex={-1}
      disablePictureInPicture
      onPlaying={() => setOn(true)}
      className={`fest-strip-film ${on ? "opacity-100" : "opacity-0"}`}
    />
  );
}

/** The still picture. An own picture without a film glides left by exactly its own width, then starts again. */
function StripStill({ url, glides, speed }: { url: string; glides: boolean; speed: StripSpeed }) {
  const [tile, setTile] = useState(0);
  useEffect(() => {
    if (!glides) return;
    const img = new Image();
    img.onload = () => setTile(img.naturalWidth / Math.max(1, img.naturalHeight));
    img.src = url;
  }, [url, glides]);
  const go = glides && tile > 0;
  return <span className={`fest-strip-still ${go ? "fest-strip-glide" : ""}`} style={{ backgroundImage: cssUrl(url), ...(go ? { "--tile": tile, "--pace": `${(2.2 / RATE[speed]).toFixed(2)}s` } : {}) } as CSSProperties} />;
}

/** One theme's strip: fills its parent, behind everything in it. Admin shows this very component. */
export function FestivalStripView({ theme, preview = null }: { theme: FestivalTheme; preview?: "wide" | "phone" | null }) {
  const b = theme.topbar;
  const f = stripFiles(b);
  // Own picture without a film: the picture itself glides to the left.
  const glides = !f.video && !f.phoneVideo && f.still !== "" && b.speed !== "still";
  return (
    <div aria-hidden="true" className={`fest-strip ${b.phones ? "" : preview === "phone" ? "hidden" : preview ? "" : "max-md:hidden"}`} style={colours(theme)}>
      {f.still && <StripStill key={f.still} url={f.still} glides={glides} speed={b.speed} />}
      {(f.video || f.phoneVideo) && <StripFilm key={`${f.video}${f.phoneVideo}`} video={f.video} phoneVideo={f.phoneVideo} speed={b.speed} preview={preview} />}
      {b.dim > 0 && <span className="absolute inset-0 bg-black" style={{ opacity: b.dim / 100 }} />}
    </div>
  );
}

/** The festive words, on a dark band of the same film, right under the top bar. Part of the page, so it scrolls away. */
export function FestivalLineView({ theme, preview = null }: { theme: FestivalTheme; preview?: "wide" | "phone" | null }) {
  const b = theme.topbar;
  if (!b.text) return null;
  const still = stripFiles(b).still;
  const words = (
    <span className="fest-line-words" data-look={b.textStyle}>
      {b.text}
    </span>
  );
  const body = b.textMoves ? (
    <span className="fest-line-track">
      {[0, 1].map((half) => (
        <span key={half} aria-hidden={half === 1 || undefined} className="fest-line-half">
          {[0, 1, 2, 3].map((n) => (
            <span key={n} aria-hidden={n > 0 || undefined}>
              {words}
            </span>
          ))}
        </span>
      ))}
    </span>
  ) : (
    words
  );
  const cls = `fest-line ${b.phones ? "" : preview === "phone" ? "hidden" : preview ? "" : "max-md:hidden"}`;
  const props = { "data-size": b.textSize, "data-moves": b.textMoves || undefined, className: cls, style: { ...colours(theme), "--fest-still": still ? cssUrl(still) : "none" } as CSSProperties };
  if (!b.textUrl) return <div {...props}>{body}</div>;
  return b.textUrl.startsWith("/") ? (
    <Link href={b.textUrl} {...props}>
      {body}
    </Link>
  ) : (
    <a href={b.textUrl} target="_blank" rel="noopener noreferrer" {...props}>
      {body}
    </a>
  );
}

function useTopbar(themes: FestivalTheme[], builtAt: number): FestivalTheme | null {
  const pathname = usePathname();
  const theme = useLiveTheme(themes, builtAt);
  return theme && theme.topbar.show && showsOn(theme.topbar.where, pathname, theme.pages) ? theme : null;
}

/** The row of the top bar (logo, menu, buttons) with the festival's film behind it. */
export function FestivalStrip({ themes, builtAt, children }: { themes: FestivalTheme[]; builtAt: number; children: React.ReactNode }) {
  const theme = useTopbar(themes, builtAt);
  return (
    <div className="relative isolate" style={theme ? plate(theme) : undefined}>
      {theme && <FestivalStripView theme={theme} />}
      {children}
    </div>
  );
}

export function FestivalLine({ themes, builtAt }: { themes: FestivalTheme[]; builtAt: number }) {
  const theme = useTopbar(themes, builtAt);
  return theme && <FestivalLineView theme={theme} />;
}

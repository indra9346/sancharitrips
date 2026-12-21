"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { cssUrl, emblemUrl, fallingPieces, garlandArt, patternArt, smallCopy } from "@/lib/festival-art";
import type { Amount, FestivalTheme } from "@/lib/festival-theme";

/** The string of lights, flowers or flags hanging under the menu. Scrolls away with the page. */
export function FestivalGarland({ theme }: { theme: FestivalTheme }) {
  const g = garlandArt(theme.decor.garland, theme.colors, theme.decor.garlandUrl);
  if (!g) return null;
  const size = g.width ? `${g.width}px ${g.height}px` : `auto ${g.height}px`;
  return (
    <div aria-hidden="true" className={`fest-garland ${theme.decor.phones ? "" : "max-md:hidden"}`} style={{ height: g.height }}>
      <span style={{ backgroundImage: cssUrl(g.tile), backgroundSize: size }} />
      {g.glow && <span className="fest-glow" style={{ backgroundImage: cssUrl(g.glow), backgroundSize: size }} />}
    </div>
  );
}

/** A faint pattern behind the page's words and cards. Drawn once and never moved. */
export function FestivalPattern({ theme, preview = false }: { theme: FestivalTheme; preview?: boolean }) {
  const p = patternArt(theme.style.pattern, theme.colors);
  if (!p) return null;
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none inset-0 ${preview ? "absolute" : "fest-pattern fixed"}`}
      style={{ backgroundImage: cssUrl(p.tile), backgroundSize: `${p.size}px auto`, opacity: theme.style.patternStrength / 100 }}
    />
  );
}

const COUNT: Record<Amount, number> = { light: 12, medium: 20, full: 32 };
/** The same "random" number every time for a piece, so nothing jumps when React draws again. */
const mix = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Falling pieces. Each is one small box moved only with `transform`, which the graphics chip does
 * without the page's script. Phones get half as many. None at all for visitors who prefer less
 * motion or save data.
 */
export function FestivalFalling({ theme, preview = false }: { theme: FestivalTheme; preview?: boolean }) {
  const d = theme.decor;
  const [resting, setResting] = useState(false);
  // Drawn only in the browser (never on the server), so the visitor's settings can be read at once.
  const [allowed] = useState(() => {
    if (preview) return true;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    return !saveData && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });
  useEffect(() => {
    if (preview || d.seconds === 0) return;
    const t = window.setTimeout(() => setResting(true), d.seconds * 1000);
    return () => window.clearTimeout(t);
  }, [d.seconds, preview]);
  const pieces = fallingPieces(d.falling, theme.colors, d.fallingUrl);
  if (!allowed || resting || pieces.length === 0) return null;
  const big = d.falling === "kites" || d.falling === "custom";
  const total = big ? Math.ceil(COUNT[d.amount] / 2) : COUNT[d.amount];
  return (
    <div aria-hidden="true" className={`fest-falling ${preview ? "fest-falling-preview" : ""} ${d.phones ? "" : "max-md:hidden"}`}>
      {Array.from({ length: total }, (_, i) => {
        const size = big ? 30 + mix(i, 1) * 22 : 9 + mix(i, 1) * 13;
        const time = (big ? 16 : 11) + mix(i, 2) * 12;
        const style = {
          left: `${(((i + mix(i, 3) * 0.9) / total) * 100).toFixed(2)}%`,
          width: size.toFixed(1),
          height: size.toFixed(1),
          backgroundImage: cssUrl(pieces[i % pieces.length]),
          opacity: 0.55 + mix(i, 4) * 0.4,
          animationDuration: `${time.toFixed(2)}s`,
          animationDelay: `-${(mix(i, 5) * time).toFixed(2)}s`,
          "--fest-sway": `${((mix(i, 6) - 0.5) * 160).toFixed(0)}px`,
          "--fest-spin": `${((mix(i, 7) - 0.5) * (big ? 50 : 620)).toFixed(0)}deg`,
        } as CSSProperties;
        return <i key={i} className={i % 2 ? "max-md:hidden" : ""} style={{ ...style, width: `${style.width}px`, height: `${style.height}px` }} />;
      })}
    </div>
  );
}

const PLACE: Record<string, CSSProperties> = {
  center: { backgroundPosition: "center" },
  "top-left": { backgroundPosition: "left 1.25rem top 6rem" },
  "top-right": { backgroundPosition: "right 1.25rem top 6rem" },
  "bottom-left": { backgroundPosition: "left 1.25rem bottom 5rem" },
  "bottom-right": { backgroundPosition: "right 1.25rem bottom 5rem" },
  tile: { backgroundPosition: "center", backgroundRepeat: "repeat" },
};

/** A faint picture over the page that never blocks a tap or makes words hard to read. */
export function FestivalWatermark({ theme, preview = false }: { theme: FestivalTheme; preview?: boolean }) {
  const w = theme.watermark;
  const url = w.url ? smallCopy(w.url, 640) : emblemUrl(theme, 640);
  if (!url) return null;
  const size = preview ? `${w.size}%` : `${w.size}vmin`;
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none ${preview ? "absolute" : "fixed z-[6]"} inset-0 bg-no-repeat ${w.phones ? "" : "max-md:hidden"}`}
      style={{ backgroundImage: cssUrl(url), backgroundSize: `${w.place === "tile" ? (preview ? `${w.size / 2}%` : `${w.size / 2}vmin`) : size} auto`, opacity: w.opacity / 100, ...PLACE[w.place] }}
    />
  );
}

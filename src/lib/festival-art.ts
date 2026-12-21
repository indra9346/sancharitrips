import { isOptimizableImage } from "@/lib/media";
import type { Emblem, Falling, FestivalTheme, Garland, Pattern } from "@/lib/festival-theme";

/**
 * The festival drawings: tiny SVGs written in code and coloured with the theme's own colours.
 * No image downloads and no libraries. Used as CSS backgrounds, so they never touch the layout.
 */

type Colors = FestivalTheme["colors"];

/** An SVG as a CSS/`img` address. Colours come from checked #rrggbb values only. */
export const svgUrl = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg.replace(/\s+/g, " "))}`;
export const cssUrl = (url: string) => `url("${url.replace(/["\\\n]/g, "")}")`;

const box = (w: number, h: number, inner: string) => `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${inner}</svg>`;

const STAR5 = "M32 6l7.6 16.6 18.1 2-13.5 12.3 3.8 17.9L32 45.7 16 54.8l3.8-17.9L6.300 24.600l18.100-2z";
const SPARK = "M12 0c1.200 7.200 4.800 10.800 12 12-7.200 1.200-10.800 4.800-12 12-1.200-7.200-4.800-10.800-12-12 7.200-1.200 10.800-4.800 12-12z";

function ring(n: number, r: number, size: number, fill: string, cx = 32, cy = 32): string {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return `<circle cx='${(cx + Math.cos(a) * r).toFixed(1)}' cy='${(cy + Math.sin(a) * r).toFixed(1)}' r='${size}' fill='${fill}'/>`;
  }).join("");
}

const marigoldAt = (cx: number, cy: number, s: number, dark = "#E8720C", light = "#FFB01F") =>
  `<g transform='translate(${cx} ${cy}) scale(${s})'>${ring(10, 7.5, 3.4, dark, 0, 0)}${ring(8, 4.200, 3, light, 0, 0)}<circle r='2.6' fill='#FFD45E'/></g>`;

const diyaAt = (x: number, y: number, s: number) =>
  `<g transform='translate(${x} ${y}) scale(${s})'><circle cx='0' cy='-13' r='13' fill='#FFC44D' opacity='.28'/><path d='M0-24c5 6 6 9 6 12a6 6 0 0 1-12 0c0-3 1-6 6-12z' fill='#FF9A1F'/><path d='M0-17c2.600 3.200 3 4.600 3 6a3 3 0 0 1-6 0c0-1.400.4-2.800 3-6z' fill='#FFF0B0'/><path d='M-18-5h36c0 9-8 14-18 14s-18-5-18-14z' fill='#A8421A'/><path d='M-18-5h36l-1.200 4h-33.600z' fill='#E8893A'/><g fill='#FFD166'><circle cx='-8' cy='3' r='1.500'/><circle cx='0' cy='4.500' r='1.500'/><circle cx='8' cy='3' r='1.500'/></g></g>`;

export function emblemSvg(kind: Emblem, c: Colors): string | null {
  switch (kind) {
    case "tree":
      return box(
        64,
        64,
        `<rect x='28' y='50' width='8' height='9' rx='1.500' fill='#7A4A24'/><path d='M32 10l12 15H20z' fill='#2E9B63'/><path d='M32 19l16 18H16z' fill='#23875A'/><path d='M32 30l20 22H12z' fill='#1A6E48'/><path d='M22 33q10 7 20 0M17 47q15 9 30 0' fill='none' stroke='#FFE3A0' stroke-width='1.800' stroke-linecap='round'/><circle cx='26' cy='36.500' r='2.300' fill='#F04B4B'/><circle cx='37' cy='29' r='2.300' fill='#FFC44D'/><circle cx='39' cy='42' r='2.500' fill='#4FB6E8'/><circle cx='24' cy='47' r='2.500' fill='#FFC44D'/><circle cx='34' cy='49.500' r='2.300' fill='#F04B4B'/><path transform='translate(24.500 1.500) scale(.235)' d='${STAR5}' fill='#FFD166'/>`
      );
    case "snowflake":
      return box(
        64,
        64,
        `<g stroke='${c.accent}' stroke-width='3.200' stroke-linecap='round' fill='none'>${[0, 60, 120].map((a) => `<g transform='rotate(${a} 32 32)'><path d='M32 7v50M25 13l7 7 7-7M25 51l7-7 7 7'/></g>`).join("")}</g>`
      );
    case "star":
      return box(64, 64, `<path d='${STAR5}' fill='${c.accent}'/><path d='M32 14l5 11 12 1.500-9 8 2.500 12L32 40z' fill='#fff' opacity='.35'/>`);
    case "diya":
      return box(64, 64, diyaAt(32, 42, 1.35));
    case "kite":
      return box(
        64,
        64,
        `<path d='M34 4l20 20-26 20L14 18z' fill='${c.from}'/><path d='M34 4l20 20-14-2z' fill='${c.accent}'/><path d='M14 18l26 4L28 44z' fill='${c.to}'/><path d='M34 4l6 18-12 22M14 18l26 4 14 2' fill='none' stroke='#fff' stroke-width='1.200' opacity='.8'/><path d='M28 44c-8 4 2 8-6 12s-8 4-12 2' fill='none' stroke='${c.from}' stroke-width='1.800'/><path d='M22 49l5 5-6 1zM15 56l-4 5 6 0z' fill='${c.accent}'/>`
      );
    case "marigold":
      return box(64, 64, `<path d='M12 50q-6-14 6-22 8 12-6 22zM52 50q6-14-6-22-8 12 6 22z' fill='#2F8F4E'/>${marigoldAt(32, 32, 2)}`);
    case "splash":
      return box(
        64,
        64,
        `<g opacity='.92'><path d='M20 14c10-8 20 0 22 8s-6 18-16 16S10 22 20 14z' fill='${c.from}'/><path d='M40 24c10-4 18 6 14 16s-16 12-22 4 -2-16 8-20z' fill='${c.to}'/><path d='M22 34c10 0 14 10 8 18s-20 4-20-6 4-12 12-12z' fill='${c.accent}'/></g><g fill='${c.from}'><circle cx='52' cy='14' r='3'/><circle cx='46' cy='8' r='1.800'/></g><g fill='${c.to}'><circle cx='9' cy='26' r='2.500'/><circle cx='54' cy='54' r='2.500'/></g><circle cx='42' cy='58' r='2' fill='${c.accent}'/>`
      );
    case "flag":
      return box(
        64,
        64,
        `<rect x='11' y='6' width='3.500' height='54' rx='1.700' fill='#8A6A3A'/><circle cx='12.700' cy='6' r='3' fill='${c.accent}' stroke='#8A6A3A'/><path d='M14 11q10-5 20 0t20 0v9q-10 5-20 0t-20 0z' fill='${c.from}'/><path d='M14 20q10-5 20 0t20 0v9q-10 5-20 0t-20 0z' fill='${c.accent}'/><path d='M14 29q10-5 20 0t20 0v9q-10 5-20 0t-20 0z' fill='${c.to}'/>`
      );
    case "lotus":
      return box(
        64,
        64,
        `<path d='M32 14c9 10 9 24 0 34-9-10-9-24 0-34z' fill='#F0719B'/><path d='M14 24c12 2 18 12 18 24-12-2-19-12-18-24zM50 24c-12 2-18 12-18 24 12-2 19-12 18-24z' fill='#E4557F'/><path d='M5 36c11-3 22 2 27 12-10 5-22 1-27-12zM59 36c-11-3-22 2-27 12 10 5 22 1 27-12z' fill='#F796B4'/><path d='M14 52h36' stroke='#2F8F4E' stroke-width='3' stroke-linecap='round'/><circle cx='32' cy='30' r='2.200' fill='#FFD166'/>`
      );
    default:
      return null;
  }
}

/** Address of the theme's emblem: its own picture, or the drawing. "" = no emblem. */
export function emblemUrl(t: Pick<FestivalTheme, "emblem" | "emblemUrl" | "colors">, width = 256): string {
  if (t.emblem === "custom") return smallCopy(t.emblemUrl, width);
  const svg = emblemSvg(t.emblem, t.colors);
  return svg ? svgUrl(svg) : "";
}

/** A resized copy of an uploaded picture from the site's own image service (never the full upload). */
export function smallCopy(url: string, width: 64 | 128 | 256 | 384 | 640 | 828 | number): string {
  if (!url || !isOptimizableImage(url) || /\.gif(\?|$)/i.test(url)) return url;
  return `/_next/image?url=${encodeURIComponent(url)}&w=${width}&q=75`;
}

/** The kinds of piece that fall for a theme (a few variants, so it does not look stamped). */
export function fallingPieces(kind: Falling, c: Colors, customUrl: string): string[] {
  const colors = [c.from, c.accent, c.to];
  const s = (w: number, h: number, inner: string) => svgUrl(box(w, h, inner));
  switch (kind) {
    case "snow":
      return [
        s(24, 24, `<g stroke='#8CC3E6' stroke-width='2.200' stroke-linecap='round'><path d='M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17'/></g><g stroke='#fff' stroke-width='.9' stroke-linecap='round'><path d='M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17'/></g>`),
        s(24, 24, `<circle cx='12' cy='12' r='7' fill='#fff' stroke='#A9D3EC' stroke-width='1.500'/>`),
        s(24, 24, `<circle cx='12' cy='12' r='4.500' fill='#fff' stroke='#A9D3EC' stroke-width='1.500'/>`),
      ];
    case "sparkles":
      return [s(24, 24, `<path d='${SPARK}' fill='#F5A524'/>`), s(24, 24, `<path d='${SPARK}' fill='#FFD166'/>`), s(24, 24, `<g transform='translate(6 6) scale(.5)'><path d='${SPARK}' fill='#E8893A'/></g>`)];
    case "petals":
      return ["#F28A1C", "#FFB01F", "#E4557F"].map((f) => s(24, 24, `<path d='M12 2c7 5 8 13 0 20C4 15 5 7 12 2z' fill='${f}'/><path d='M12 6v12' stroke='#fff' stroke-width='1' opacity='.45'/>`));
    case "confetti":
      return [
        ...colors.map((f) => s(24, 24, `<rect x='8' y='4' width='8' height='15' rx='1.500' fill='${f}' stroke='rgb(0 0 0 / .12)' stroke-width='.6' transform='rotate(24 12 12)'/>`)),
        s(24, 24, `<circle cx='12' cy='12' r='5' fill='${c.from}'/>`),
      ];
    case "colours":
      return [...colors, "#17A589", "#E4557F"].map((f) => s(24, 24, `<circle cx='12' cy='12' r='11' fill='${f}' opacity='.2'/><circle cx='12' cy='12' r='7' fill='${f}' opacity='.5'/><circle cx='11' cy='11' r='3.500' fill='${f}'/>`));
    case "kites": {
      const kite = (a: Colors) => svgUrl(emblemSvg("kite", a)!);
      return [kite(c), kite({ from: "#1F8A5B", to: "#F5A524", accent: "#FFE08A" }), kite({ from: "#C2352F", to: "#7A3FA0", accent: "#FFD166" })];
    }
    case "leaves":
      return ["#2F8F4E", "#5BAA3C", "#1F6B3A"].map((f) => s(24, 24, `<path d='M20 3C8 3 3 10 4 21c10 0 17-6 16-18z' fill='${f}'/><path d='M5 20L18 6' stroke='#fff' stroke-width='1' opacity='.5'/>`));
    case "stars":
      return [c.accent, "#F5A524"].map((f) => svgUrl(box(64, 64, `<path d='${STAR5}' fill='${f}'/>`)));
    case "custom":
      return customUrl ? [smallCopy(customUrl, 128)] : [];
    default:
      return [];
  }
}

/** One tile of the faint pattern behind the pages, in the theme's colours. */
export function patternArt(kind: Pattern, c: Colors): { tile: string; size: number } | null {
  const line = (d: string, color: string, w = 1.6) => `<path d='${d}' fill='none' stroke='${color}' stroke-width='${w}' stroke-linecap='round'/>`;
  const petals = (n: number, d: string, color: string, cx: number, cy: number) =>
    Array.from({ length: n }, (_, i) => `<path transform='translate(${cx} ${cy}) rotate(${(i * 360) / n})' d='${d}' fill='none' stroke='${color}' stroke-width='1.600'/>`).join("");
  switch (kind) {
    case "rangoli": {
      const one = (x: number, y: number) =>
        petals(8, "M0 -10c9-10 7-24 0-32-7 8-9 22 0 32z", c.from, x, y) + petals(8, "M0 -34a7 7 0 1 0 .1 0", c.accent, x, y) + ring(16, 50, 1.8, c.to, x, y) + `<circle cx='${x}' cy='${y}' r='6' fill='${c.accent}'/>`;
      return { tile: svgUrl(box(220, 220, one(110, 110) + ring(4, 6, 2, c.from, 12, 12) + ring(4, 6, 2, c.from, 208, 208))), size: 220 };
    }
    case "stars":
      return {
        tile: svgUrl(box(160, 160, [[22, 26, 0.55, c.from], [104, 14, 0.3, c.accent], [66, 78, 0.38, c.to], [126, 98, 0.6, c.accent], [20, 122, 0.3, c.from], [84, 134, 0.42, c.from]].map(([x, y, s, f]) => `<path transform='translate(${x} ${y}) scale(${s})' d='${STAR5}' fill='${f}'/>`).join(""))),
        size: 160,
      };
    case "diamonds":
      return { tile: svgUrl(box(96, 96, line("M48 4L92 48 48 92 4 48z", c.from) + line("M48 22L74 48 48 74 22 48z", c.accent) + `<path d='M48 40l8 8-8 8-8-8z' fill='${c.to}'/>` + ring(4, 0, 3, c.to, 0, 0) + ring(4, 0, 3, c.to, 96, 96))), size: 96 };
    case "paisley": {
      const drop = "M0 30C-26 30-30 0-12-14 0-24 14-20 16-34 34-10 28 30 0 30z";
      const one = (x: number, y: number, r: number, a: string, b: string) => `<g transform='translate(${x} ${y}) rotate(${r})'>${line(drop, a)}<g transform='translate(0 5) scale(.6)'>${line(drop, b, 2)}</g><circle cy='10' r='4' fill='${b}'/></g>`;
      return { tile: svgUrl(box(180, 180, one(50, 54, -12, c.from, c.accent) + one(134, 134, 168, c.to, c.accent))), size: 180 };
    }
    case "waves":
      return { tile: svgUrl(box(120, 54, line("M0 12q30-18 60 0t60 0", c.from, 3) + line("M0 30q30-18 60 0t60 0", c.accent, 3) + line("M0 48q30-18 60 0t60 0", c.to, 3))), size: 120 };
    case "flowers":
      return { tile: svgUrl(box(150, 150, petals(6, "M0 0c10-8 10-20 0-26-10 6-10 18 0 26z", c.from, 40, 42) + `<circle cx='40' cy='42' r='4' fill='${c.accent}'/>` + petals(6, "M0 0c8-6 8-16 0-20-8 4-8 14 0 20z", c.to, 112, 108) + `<circle cx='112' cy='108' r='3.500' fill='${c.accent}'/>` + ring(5, 5, 1.6, c.accent, 114, 34) + ring(5, 5, 1.6, c.from, 34, 116))), size: 150 };
    default:
      return null;
  }
}

export interface GarlandArt {
  /** The hanging string, repeated sideways. */
  tile: string;
  /** The lights on it, on their own layer so they can glow without redrawing the string. */
  glow: string | null;
  width: number;
  height: number;
}

export function garlandArt(kind: Garland, c: Colors, customUrl: string): GarlandArt | null {
  const colors = [c.from, c.accent, c.to];
  switch (kind) {
    case "lights": {
      const bulbs = [
        [14, 13.5, "#F04B4B"],
        [38, 21, "#FFC44D"],
        [62, 23.5, "#3FA9E0"],
        [86, 21, "#46B36A"],
        [110, 13.5, "#FFC44D"],
      ] as const;
      return {
        tile: svgUrl(
          box(
            124,
            48,
            `<path d='M0 4Q62 40 124 4' fill='none' stroke='#2C5A48' stroke-width='1.800'/>${bulbs.map(([x, y, f]) => `<rect x='${x - 2.5}' y='${y - 2}' width='5' height='5' rx='1' fill='#2C5A48'/><path d='M${x} ${y + 15}c-6-5-5-12 0-13 5 1 6 8 0 13z' fill='${f}'/><path d='M${x - 1.8} ${y + 6}q.4-1.600 1.800-2' stroke='#fff' stroke-width='1' fill='none' opacity='.8'/>`).join("")}`
          )
        ),
        glow: svgUrl(box(124, 48, bulbs.map(([x, y, f]) => `<circle cx='${x}' cy='${y + 8}' r='11' fill='${f}' opacity='.3'/>`).join(""))),
        width: 124,
        height: 48,
      };
    }
    case "marigold": {
      const pts = [0, 15, 30, 45, 60, 75, 90, 105, 120];
      const y = (x: number) => 5 + (1 - ((x - 60) / 60) ** 2) * 17;
      return {
        tile: svgUrl(
          box(
            120,
            50,
            `<path d='M0 5Q60 39 120 5' fill='none' stroke='#2F6B3A' stroke-width='1.500'/>${pts.map((x, i) => marigoldAt(x, y(x), 0.72, i % 2 ? "#E8A20C" : "#E8720C", i % 2 ? "#FFD23F" : "#FF9A1F")).join("")}<g fill='#2F8F4E'><path d='M24 24q-4 11 1 19 6-8 1-19zM60 30q-4 10 0 18 5-8 0-18zM94 24q-5 11-1 19 7-8 2-19z'/></g>`
          )
        ),
        glow: null,
        width: 120,
        height: 50,
      };
    }
    case "diyas":
      return {
        tile: svgUrl(box(132, 58, `<path d='M0 2h132' stroke='#A8701A' stroke-width='1.500'/><path d='M22 2v22M66 2v32M110 2v22' stroke='#C8912E' stroke-width='1.200' stroke-dasharray='2 2.500'/>${diyaAt(22, 34, 0.62)}${diyaAt(66, 46, 0.72)}${diyaAt(110, 34, 0.62)}`)),
        glow: svgUrl(box(132, 58, `<g fill='#FFC44D' opacity='.4'><circle cx='22' cy='26' r='13'/><circle cx='66' cy='37' r='15'/><circle cx='110' cy='26' r='13'/></g>`)),
        width: 132,
        height: 58,
      };
    case "bunting":
      return {
        tile: svgUrl(
          box(
            132,
            40,
            `<path d='M0 3Q66 20 132 3' fill='none' stroke='#6B5B3E' stroke-width='1.500'/>${[0, 1, 2, 3].map((i) => {
              const x = 6 + i * 31;
              const top = 4.500 + (1 - ((x + 12 - 66) / 66) ** 2) * 7;
              return `<path d='M${x} ${top.toFixed(1)}h25l-12.500 23z' fill='${colors[i % 3]}' stroke='rgb(0 0 0 / .14)' stroke-width='.8'/>`;
            }).join("")}`
          )
        ),
        glow: null,
        width: 132,
        height: 40,
      };
    case "lanterns": {
      const lantern = (x: number, y: number, f: string) => `<path d='M${x} 0v${y}' stroke='#8A6A3A' stroke-width='1.200'/><rect x='${x - 6}' y='${y}' width='12' height='3' rx='1' fill='#8A6A3A'/><path d='M${x - 6} ${y + 3}h12q8 9 0 19h-12q-8-10 0-19z' fill='${f}'/><path d='M${x - 1.500} ${y + 3}h3q3 9 0 19h-3q-3-10 0-19z' fill='#fff' opacity='.3'/><path d='M${x} ${y + 22}v7' stroke='${f}' stroke-width='2'/>`;
      return {
        tile: svgUrl(box(150, 56, `<path d='M0 1.500h150' stroke='#8A6A3A' stroke-width='1.500'/>${lantern(25, 8, c.from)}${lantern(75, 20, "#E8893A")}${lantern(125, 8, c.to)}`)),
        glow: svgUrl(box(150, 56, `<g fill='#FFC44D' opacity='.32'><circle cx='25' cy='20' r='15'/><circle cx='75' cy='32' r='15'/><circle cx='125' cy='20' r='15'/></g>`)),
        width: 150,
        height: 56,
      };
    }
    case "custom":
      return customUrl ? { tile: smallCopy(customUrl, 640), glow: null, width: 0, height: 56 } : null;
    default:
      return null;
  }
}

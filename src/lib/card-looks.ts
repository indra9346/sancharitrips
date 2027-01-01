import { isHexColor } from "@/lib/festival-theme";

/**
 * Card designs (Admin → Card designs): colours, patterns, shapes and movement for every kind of
 * card on the website. Each kind has its own design, and by default the cards beside each other
 * all get different colours. Saved as the `card_looks` site setting.
 *
 * It all becomes one small piece of CSS (cardLooksCss) that the store layout puts on the page, so
 * there is no script to load and nothing moves while the page opens. A card joins in with
 * data-card="<kind>"; a card that sits alone inside a list item adds data-in, so that its place in
 * the list decides its colours.
 */

export const CARD_TYPES = ["trip", "date", "category", "info", "place", "story", "day", "review"] as const;
export type CardType = (typeof CARD_TYPES)[number];
export const CARD_TYPE_LABELS: Record<CardType, { name: string; where: string }> = {
  trip: { name: "Trip cards", where: "Home, Trips, Offers and the Karnataka pages" },
  date: { name: "Date cards", where: "The open dates on the home page" },
  category: { name: "Trip type cards", where: "“Pick your kind of trip” on the home page" },
  info: { name: "Info cards", where: "How it works, contact, safety, policies and creators" },
  place: { name: "Place and offer cards", where: "Places, regions, private cars and the offers list" },
  story: { name: "Blog cards", where: "The blog page" },
  day: { name: "Day plan cards", where: "Day 1, Day 2… on every trip page" },
  review: { name: "Review cards", where: "Traveller reviews on the home page" },
};

export const CARD_MODES = ["mix", "same", "old"] as const;
export type CardMode = (typeof CARD_MODES)[number];

export const CARD_DESIGNS = ["soft", "vivid", "frame", "raised", "glow", "band"] as const;
export type CardDesign = (typeof CARD_DESIGNS)[number];
export const CARD_DESIGN_LABELS: Record<CardDesign | "mix", string> = {
  mix: "A different design on each card",
  soft: "Soft colour wash",
  vivid: "Strong colours",
  frame: "Two-colour frame",
  raised: "3D raised block",
  glow: "Glowing corners",
  band: "Colour band at the bottom",
};

export const CARD_PATTERNS = ["dots", "waves", "leaves", "stars", "diamonds", "rangoli", "hills", "route"] as const;
export type CardPattern = (typeof CARD_PATTERNS)[number];
export const CARD_PATTERN_LABELS: Record<CardPattern | "own" | "none", string> = {
  own: "A different pattern with each colour",
  none: "No pattern",
  dots: "Dots",
  waves: "Waves",
  leaves: "Leaves",
  stars: "Stars",
  diamonds: "Diamonds",
  rangoli: "Rangoli",
  hills: "Hills",
  route: "Travel route",
};

export const CARD_HOVERS = ["none", "rise", "tilt", "shine", "glow"] as const;
export const CARD_ENTERS = ["none", "rise", "zoom", "turn"] as const;
export const CARD_WORDS = ["own", "gradient", "dark"] as const;
export const CARD_STRENGTHS = ["light", "medium", "strong"] as const;
const OPACITY: Record<(typeof CARD_STRENGTHS)[number], number> = { light: 0.035, medium: 0.055, strong: 0.1 };

export interface CardCombo {
  id: string;
  name: string;
  /** Main colour: titles, price and chips come from it. */
  a: string;
  /** The colour that goes with it. */
  b: string;
  pattern: CardPattern;
}
export const CARD_COMBOS: readonly CardCombo[] = [
  { id: "sunset", name: "Sunset", a: "#e8600f", b: "#f5a524", pattern: "waves" },
  { id: "lagoon", name: "Lagoon and peach", a: "#0c8a9c", b: "#ff9a62", pattern: "route" },
  { id: "plum", name: "Plum and pink", a: "#8b3fb5", b: "#f26ca7", pattern: "rangoli" },
  { id: "forest", name: "Forest and lime", a: "#1f8a5b", b: "#a5cf3f", pattern: "leaves" },
  { id: "berry", name: "Berry and gold", a: "#c8264f", b: "#f2b23a", pattern: "diamonds" },
  { id: "night", name: "Night blue and lilac", a: "#3355c4", b: "#b18cf0", pattern: "stars" },
  { id: "coffee", name: "Coffee and cream", a: "#8a5a33", b: "#e3b679", pattern: "dots" },
  { id: "sky", name: "Sky and mint", a: "#1b7fd1", b: "#4fd1a5", pattern: "hills" },
  { id: "marigold", name: "Marigold and leaf", a: "#c77800", b: "#6fae3a", pattern: "rangoli" },
  { id: "peacock", name: "Peacock", a: "#0a7f79", b: "#4460d6", pattern: "diamonds" },
  { id: "rose", name: "Rose and sky", a: "#d2447c", b: "#6cb8f0", pattern: "dots" },
  { id: "clay", name: "Clay and sand", a: "#b4502a", b: "#e9c27d", pattern: "hills" },
];
export const MAX_OWN_COMBOS = 8;
export const MAX_MIX = 12;

export interface CardLook {
  mode: CardMode;
  /** "mix": these take turns. */
  colours: string[];
  /** "same": every card of this kind gets this one. */
  one: string;
  design: CardDesign | "mix";
  pattern: CardPattern | "own" | "none";
  words: (typeof CARD_WORDS)[number];
  hover: (typeof CARD_HOVERS)[number];
  enter: (typeof CARD_ENTERS)[number];
}
export const ROW_SPEEDS = { slow: 14, normal: 24, fast: 38 } as const;
export type RowSpeed = keyof typeof ROW_SPEEDS;
/** How long each card stays before the row slides on, in seconds (Admin → Card designs). */
export const PAUSE_CHOICES = [1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 8] as const;
export const DEFAULT_PAUSE = 2;
/** How long the slide itself takes, in milliseconds. */
export const GLIDES = { quick: 360, smooth: 520, gentle: 800 } as const;
export type Glide = keyof typeof GLIDES;
/** Timing of one moving row: 0 pause = the row does not move by itself. */
export interface RowTiming { pause: number; glide: number }
/** How sections arrive while scrolling: each in its own way (mixed), all the same way, or not at all. */
export const SECTION_MOTIONS = ["mixed", "rise", "slide", "zoom", "off"] as const;
export type SectionMotion = (typeof SECTION_MOTIONS)[number];

export interface CardLooks {
  enabled: boolean;
  strength: (typeof CARD_STRENGTHS)[number];
  /** While a festival theme is on: cards keep these colours, or take the festival's. */
  festival: "keep" | "theme";
  own: CardCombo[];
  /** Rows of trip cards that glide sideways by themselves. */
  rows: { auto: boolean; speed: RowSpeed; pause: number; glide: Glide };
  /** How page sections come in while scrolling, the smooth page change, and the loading bar. */
  motion: { sections: SectionMotion; pages: boolean; loadingBar: boolean };
  /** How the cards of each section are laid out, sized and how their photos sit. */
  layouts: Record<LayoutSection, CardLayout>;
  /** The owner's pictures and films behind page titles. */
  banners: BannerLook;
  /** Kraft name tags hanging from a gold eyelet on the trip cards. */
  tags: { show: boolean; swing: boolean };
  types: Record<CardType, CardLook>;
}

const MIX = ["sunset", "lagoon", "plum", "forest", "berry", "night", "marigold", "sky"];
const look = (p: Partial<CardLook>): CardLook => ({ mode: "mix", colours: [...MIX], one: "lagoon", design: "soft", pattern: "own", words: "own", hover: "rise", enter: "rise", ...p });

/** Whole sets for one tap in Admin. */
export const CARD_SETS: Record<string, { name: string; note: string; make: () => CardLooks["types"] }> = {
  colourful: {
    name: "Colourful",
    note: "Every card different",
    make: () => ({
      trip: look({ design: "mix", hover: "tilt" }),
      date: look({ design: "raised", pattern: "none", enter: "zoom" }),
      category: look({ design: "frame", hover: "shine", enter: "zoom" }),
      info: look({ design: "mix", hover: "tilt" }),
      place: look({ design: "glow", words: "gradient" }),
      story: look({ design: "band", hover: "shine" }),
      day: look({ design: "soft", hover: "glow" }),
      review: look({ design: "vivid", enter: "turn" }),
    }),
  },
  raised: {
    name: "3D blocks",
    note: "Raised cards, strong shapes",
    make: () => each((t) => look({ design: "raised", hover: "tilt", enter: "turn", pattern: t === "date" ? "none" : "own" })),
  },
  calm: {
    name: "Calm",
    note: "Soft colours, little movement",
    make: () => each(() => look({ colours: ["lagoon", "forest", "coffee", "sky"], design: "soft", hover: "rise", enter: "none" })),
  },
  monsoon: {
    name: "Monsoon Ghats",
    note: "Rain greens and mist blues",
    make: () => each(() => look({ colours: ["forest", "sky", "peacock", "lagoon"], design: "glow", pattern: "leaves", hover: "rise", enter: "rise" })),
  },
  coast: {
    name: "Coastal sunset",
    note: "Sea blues and sunset oranges",
    make: () => each(() => look({ colours: ["lagoon", "sunset", "sky", "clay"], design: "band", pattern: "waves", hover: "shine" })),
  },
  mysuru: {
    name: "Royal Mysuru",
    note: "Palace plum, gold and berry",
    make: () => each(() => look({ colours: ["plum", "berry", "marigold", "night"], design: "frame", pattern: "rangoli", words: "gradient", hover: "glow", enter: "turn" })),
  },
  coffee: {
    name: "Coffee estate",
    note: "Warm browns and leaf green",
    make: () => each(() => look({ colours: ["coffee", "clay", "forest", "marigold"], design: "soft", pattern: "dots", hover: "tilt" })),
  },
  night: {
    name: "Starry night",
    note: "Deep blues and lilac with stars",
    make: () => each(() => look({ colours: ["night", "plum", "peacock"], design: "vivid", pattern: "stars", words: "gradient", hover: "glow", enter: "zoom" })),
  },
  festival: {
    name: "Festival bright",
    note: "Every colour, strong and glowing",
    make: () => each(() => look({ colours: CARD_COMBOS.map((c) => c.id), design: "mix", pattern: "own", words: "gradient", hover: "shine", enter: "turn" })),
  },
  plain: {
    name: "Clean and quiet",
    note: "Soft wash, no pattern, no movement",
    make: () => each(() => look({ colours: ["lagoon", "sky", "forest"], design: "soft", pattern: "none", words: "dark", hover: "none", enter: "none" })),
  },
  same: {
    name: "All the same",
    note: "One colour and design on all cards",
    make: () => each(() => look({ mode: "same", one: "lagoon", design: "soft", pattern: "route" })),
  },
};
function each(fn: (t: CardType) => CardLook): CardLooks["types"] {
  return Object.fromEntries(CARD_TYPES.map((t) => [t, fn(t)])) as CardLooks["types"];
}

export function defaultCardLooks(): CardLooks {
  return { enabled: true, strength: "medium", festival: "keep", own: [], rows: { auto: true, speed: "normal", pause: DEFAULT_PAUSE, glide: "smooth" }, layouts: defaultLayouts(), banners: { ...DEFAULT_BANNER_LOOK }, tags: { show: true, swing: true }, motion: { sections: "mixed", pages: true, loadingBar: true }, types: CARD_SETS.colourful.make() };
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const pick = <T extends string>(v: unknown, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or);
export const isComboId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v);

/** Saved "card_looks" row → settings. Anything missing or broken falls back to the default. */
export function mergeCardLooks(raw: unknown): CardLooks {
  const r = obj(raw);
  const d = defaultCardLooks();
  const own = (Array.isArray(r.own) ? r.own : [])
    .map(obj)
    .filter((c) => isComboId(c.id) && isHexColor(c.a as string) && isHexColor(c.b as string) && !CARD_COMBOS.some((x) => x.id === c.id))
    .map((c) => ({ id: c.id as string, name: typeof c.name === "string" ? c.name.slice(0, 40) : "", a: c.a as string, b: c.b as string, pattern: pick(c.pattern, CARD_PATTERNS, "dots") }))
    .slice(0, MAX_OWN_COMBOS);
  const known = new Set([...CARD_COMBOS, ...own].map((c) => c.id));
  const types = obj(r.types);
  return {
    enabled: typeof r.enabled === "boolean" ? r.enabled : d.enabled,
    strength: pick(r.strength, CARD_STRENGTHS, d.strength),
    festival: pick(r.festival, ["keep", "theme"] as const, d.festival),
    own,
    rows: {
      auto: typeof obj(r.rows).auto === "boolean" ? (obj(r.rows).auto as boolean) : d.rows.auto,
      speed: pick(obj(r.rows).speed, Object.keys(ROW_SPEEDS) as RowSpeed[], d.rows.speed),
      pause: (PAUSE_CHOICES as readonly number[]).includes(obj(r.rows).pause as number) ? (obj(r.rows).pause as number) : d.rows.pause,
      glide: pick(obj(r.rows).glide, Object.keys(GLIDES) as Glide[], d.rows.glide),
    },
    layouts: mergeLayouts(r.layouts),
    banners: mergeBannerLook(r.banners),
    motion: {
      sections: pick(obj(r.motion).sections, SECTION_MOTIONS, d.motion.sections),
      pages: typeof obj(r.motion).pages === "boolean" ? (obj(r.motion).pages as boolean) : d.motion.pages,
      loadingBar: typeof obj(r.motion).loadingBar === "boolean" ? (obj(r.motion).loadingBar as boolean) : d.motion.loadingBar,
    },
    tags: { show: typeof obj(r.tags).show === "boolean" ? (obj(r.tags).show as boolean) : true, swing: typeof obj(r.tags).swing === "boolean" ? (obj(r.tags).swing as boolean) : true },
    types: each((t) => {
      const x = obj(types[t]);
      const base = d.types[t];
      const colours = (Array.isArray(x.colours) ? x.colours : []).filter((c): c is string => known.has(c as string)).slice(0, MAX_MIX);
      return {
        mode: pick(x.mode, CARD_MODES, base.mode),
        colours: colours.length ? [...new Set(colours)] : base.colours,
        one: known.has(x.one as string) ? (x.one as string) : base.one,
        design: pick(x.design, ["mix", ...CARD_DESIGNS] as const, base.design),
        pattern: pick(x.pattern, ["own", "none", ...CARD_PATTERNS] as const, base.pattern),
        words: pick(x.words, CARD_WORDS, base.words),
        hover: pick(x.hover, CARD_HOVERS, base.hover),
        enter: pick(x.enter, CARD_ENTERS, base.enter),
      };
    }),
  };
}

// ---------- colours that can always be read ----------
type Rgb = [number, number, number];
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const blend = (x: Rgb, y: Rgb, part: number): Rgb => x.map((v, i) => v * part + y[i] * (1 - part)) as Rgb;
const WHITE: Rgb = [255, 255, 255];
const light = (c: Rgb) => {
  const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (x: string, y: string) => {
  const [p, q] = [light(rgb(x)), light(rgb(y))].sort((m, n) => n - m);
  return (p + 0.05) / (q + 0.05);
};
/** A colour, darkened only as far as it needs to be read on the given background. */
function readable(c: string, on: string[], min: number): string {
  let x = rgb(c);
  for (let i = 0; i < 40 && on.some((o) => contrast(hex(x), o) < min); i++) x = x.map((v) => v * 0.94) as Rgb;
  return hex(x);
}
/** Everything a card needs, worked out from its two colours. Titles always pass 4.5 : 1. */
export function comboColours(c: Pick<CardCombo, "a" | "b">) {
  const t1 = hex(blend(rgb(c.a), WHITE, 0.13));
  const t2 = hex(blend(rgb(c.b), WHITE, 0.18));
  const v1 = hex(blend(rgb(c.a), WHITE, 0.24));
  const v2 = hex(blend(rgb(c.b), WHITE, 0.34));
  const all = [t1, t2, v1, v2];
  return { t1, t2, v1, v2, accent: readable(c.a, all, 5), deep: readable(c.a, all, 7), other: readable(c.b, all, 5) };
}

// ---------- patterns: one quiet tone, drawn over the card's own colour ----------
const ART: Record<CardPattern, [number, number, string]> = {
  dots: [28, 28, "<g fill='K'><circle cx='7' cy='7' r='2.4'/><circle cx='21' cy='21' r='2.4'/></g>"],
  waves: [60, 24, "<path d='M0 8q15-11 30 0t30 0M0 20q15-11 30 0t30 0' fill='none' stroke='K' stroke-width='2'/>"],
  leaves: [56, 56, "<g fill='K'><path d='M8 26C8 12 18 6 28 6c0 12-8 20-20 20z'/><path d='M34 54c0-14 10-20 20-20 0 12-8 20-20 20z'/></g>"],
  stars: [60, 60, "<g fill='K'><path d='M16 4l3 9 9 3-9 3-3 9-3-9-9-3 9-3z'/><path d='M46 36l2 6 6 2-6 2-2 6-2-6-6-2 6-2z'/></g>"],
  diamonds: [36, 36, "<path d='M18 3l15 15-15 15L3 18zM18 12l6 6-6 6-6-6z' fill='none' stroke='K' stroke-width='1.6'/>"],
  rangoli: [72, 72, "<g fill='none' stroke='K' stroke-width='1.6'><circle cx='36' cy='36' r='6'/><path d='M36 30c-9-9-9-18 0-26 9 8 9 17 0 26zM36 42c-9 9-9 18 0 26 9-8 9-17 0-26zM30 36c-9-9-18-9-26 0 8 9 17 9 26 0zM42 36c9-9 18-9 26 0-8 9-17 9-26 0z'/></g>"],
  hills: [96, 40, "<path d='M0 34L20 12l14 15L52 6l22 26 10-9 12 11' fill='none' stroke='K' stroke-width='2' stroke-linejoin='round'/>"],
  route: [120, 60, "<path d='M0 44C24 10 44 60 66 32s34-14 54 12' fill='none' stroke='K' stroke-width='2' stroke-dasharray='3 7' stroke-linecap='round'/><circle cx='66' cy='32' r='4' fill='K'/>"],
};
function patternLayer(p: CardPattern, opacity: number): string {
  const [w, h, art] = ART[p];
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' opacity='${opacity}'>${art.replaceAll("K", "#12302f")}</svg>`;
  return `url("data:image/svg+xml,${svg.replaceAll("#", "%23").replaceAll("<", "%3C").replaceAll(">", "%3E")}") 0 0/${w}px ${h}px`;
}

// ---------- designs, written with the card's own colours ----------
const SOFT_SHADOW = "0 1px 2px #1030300d,0 12px 28px -14px var(--ca)";
const DESIGN: Record<CardDesign, { bg: string; line: string; shadow: string }> = {
  soft: { bg: "linear-gradient(155deg,var(--t1),#fffefc 48%,var(--t2))", line: "var(--v1)", shadow: SOFT_SHADOW },
  vivid: { bg: "linear-gradient(150deg,var(--v1),var(--v2))", line: "var(--v1)", shadow: SOFT_SHADOW },
  frame: { bg: "linear-gradient(155deg,var(--t1),#fffefc 60%) padding-box,linear-gradient(135deg,var(--ca),var(--cb)) border-box", line: "transparent", shadow: SOFT_SHADOW },
  raised: { bg: "linear-gradient(180deg,#fffefc,var(--t1))", line: "var(--v1)", shadow: "inset 0 1px 0 #fff,0 6px 0 -1px var(--ca),0 20px 30px -14px var(--ca)" },
  glow: { bg: "radial-gradient(circle at 100% 0,var(--v2),transparent 55%),radial-gradient(circle at 0 100%,var(--v1),transparent 60%),linear-gradient(#fffefc,#fffefc)", line: "var(--v2)", shadow: SOFT_SHADOW },
  band: { bg: "linear-gradient(90deg,var(--ca),var(--cb)) 0 100%/100% 8px no-repeat,linear-gradient(180deg,#fffefc,var(--t1))", line: "var(--v1)", shadow: SOFT_SHADOW },
};

const HOVER: Record<Exclude<CardLook["hover"], "none">, string> = {
  rise: "transform:translateY(-6px)",
  tilt: "transform:perspective(1000px) rotateX(2.6deg) rotateY(-3.4deg) translateY(-5px)",
  shine: "transform:translateY(-3px)",
  glow: "box-shadow:0 0 0 2px var(--ca),0 18px 40px -12px var(--ca)",
};

/** The CSS for the whole website. `root` is where it applies ("main", or Admin's preview box). */
export function cardLooksCss(s: CardLooks, root = "main"): string {
  if (!s.enabled) return "";
  const combos = new Map([...CARD_COMBOS, ...s.own].map((c) => [c.id, c]));
  const on = CARD_TYPES.filter((t) => s.types[t].mode !== "old");
  if (!on.length) return "";
  const card = (types: readonly CardType[]) => `:is(${types.map((t) => `[data-card=${t}]`).join(",")})`;
  const all = (types: readonly CardType[], tail = "") => `${root} ${card(types)}${tail}`;
  /** The k-th of every n cards, by the card's own place or by its list item's. */
  const nth = (types: readonly CardType[], n: number, k: number) =>
    n < 2 ? all(types) : `${root} ${card(types)}:not([data-in]):nth-child(${n}n+${k + 1}),${root} :nth-child(${n}n+${k + 1})>${card(types)}[data-in]`;
  /** Kinds that share a value share one rule, so the page stays small. */
  const group = (key: (t: CardType) => string, types: readonly CardType[] = on) => {
    const m = new Map<string, CardType[]>();
    for (const t of types) m.set(key(t), [...(m.get(key(t)) ?? []), t]);
    return [...m.entries()];
  };
  const imp = s.festival === "keep" ? "!important" : "";
  const css: string[] = [];

  const usedPatterns = new Set<CardPattern>();
  const coloursOf = (t: CardType) => (s.types[t].mode === "same" ? [s.types[t].one] : s.types[t].colours).filter((id) => combos.has(id));
  for (const [ids, types] of group((t) => coloursOf(t).join())) {
    const list = ids.split(",").map((id) => combos.get(id)).filter((c): c is CardCombo => Boolean(c));
    list.forEach((c, k) => {
      const x = comboColours(c);
      if (types.some((t) => s.types[t].pattern === "own")) usedPatterns.add(c.pattern);
      css.push(`${nth(types, list.length, k)}{--ca:${c.a};--cb:${c.b};--t1:${x.t1};--t2:${x.t2};--v1:${x.v1};--v2:${x.v2};--th:${x.accent};--th-deep:${x.deep};--c2:${x.other};--cp:var(--cp-${c.pattern})}`);
    });
  }
  for (const [p, types] of group((t) => s.types[t].pattern)) {
    if (p === "own") continue;
    if (p !== "none") usedPatterns.add(p as CardPattern);
    css.push(`${all(types)}{--cpf:${p === "none" ? "none" : `var(--cp-${p})`}}`);
  }
  if (usedPatterns.size) css.unshift(`${root}{${[...usedPatterns].map((p) => `--cp-${p}:${patternLayer(p, OPACITY[s.strength])}`).join(";")}}`);

  const designRule = (d: CardDesign) => `--cd:${DESIGN[d].bg};--cl:${DESIGN[d].line};--cs:${DESIGN[d].shadow}`;
  for (const [d, types] of group((t) => s.types[t].design)) {
    if (d === "mix") CARD_DESIGNS.forEach((x, k) => css.push(`${nth(types, CARD_DESIGNS.length, k)}{${designRule(x)}}`));
    else css.push(`${all(types)}{${designRule(d as CardDesign)}}`);
  }

  css.push(`${all(on)}{position:relative;overflow:hidden;background:var(--cpf,var(--cp,none)),var(--cd);border:1px solid var(--cl)${imp};box-shadow:var(--cs)${imp};transition:transform .32s cubic-bezier(.2,.8,.2,1),box-shadow .32s}`);
  css.push(`${all(on, "::before")}{background:linear-gradient(90deg,var(--ca),var(--cb))}`);
  css.push(`${all(on)} .tile-num{color:var(--th)${imp}}`);
  for (const [w, types] of group((t) => s.types[t].words)) {
    const title = `${all(types)} :is(h3,.card-title):not(.text-white)`;
    if (w === "dark") css.push(`${title},${title}>a,${all(types)} .card-price{color:#12302f${imp};background-image:none${imp}}`);
    else {
      css.push(`${title},${title}>a,${all(types)} .card-price{color:var(--th-deep)${imp};background-image:none${imp}}`);
      if (w === "gradient") css.push(`${title}{background-image:linear-gradient(100deg,var(--th-deep),var(--c2))${imp};-webkit-background-clip:text;background-clip:text;color:transparent${imp}}${title}>a{color:inherit${imp}}`);
    }
  }

  const enters = group((t) => s.types[t].enter).filter(([e]) => e !== "none");
  const hovers = group((t) => s.types[t].hover);
  css.push("@media (prefers-reduced-motion:no-preference){");
  if (enters.length) {
    css.push("@keyframes card-rise{from{opacity:.25;translate:0 34px}}@keyframes card-zoom{from{opacity:.25;scale:.92}}@keyframes card-turn{from{opacity:.25;translate:0 26px;rotate:x 14deg}}");
    // Large screens only: on phones it costs scroll frames, so cards simply show there.
    css.push("@media (min-width:1024px){@supports (animation-timeline:view()){");
    for (const [e, types] of enters) css.push(`${all(types)}{animation:card-${e} linear backwards;animation-timeline:view();animation-range:entry 0% entry 50%}`);
    css.push("}}");
  }
  css.push("@media (hover:hover){");
  for (const [h, types] of hovers) {
    if (h === "none") css.push(`${all(types, ":hover")}{transform:none${imp};translate:none}`);
    else css.push(`${all(types, ":hover")}{${HOVER[h as keyof typeof HOVER]}${imp}}`);
    if (h === "shine") {
      const off = `html:not([data-fest-cards=corner]) `;
      css.push(`${off}${all(types, "::after")}{content:"";position:absolute;inset:0;z-index:1;pointer-events:none;background:linear-gradient(105deg,transparent 38%,#ffffff8c 50%,transparent 62%);transform:translateX(-100%)}`);
      css.push(`${off}${all(types, ":hover::after")}{transform:translateX(100%);transition:transform .8s}`);
    }
  }
  css.push("}}");
  return css.join("");
}

// ---------- Layouts: how the cards of each section are laid out (Admin → Card designs → Layouts) ----------
export const LAYOUT_SECTIONS = {
  homeTrips: { name: "Home: upcoming trips", where: "The trip cards on the home page" },
  homeKinds: { name: "Home: kinds of trips", where: "Hills, coffee country, coast… on the home page" },
  homeDates: { name: "Home: departure dates", where: "Every open date, nearest first" },
  soon: { name: "Re-opening soon", where: "Trips whose dates have all passed, on every page" },
  tripsPage: { name: "Trips page", where: "The full list on /trips" },
  tripOthers: { name: "Trip page: other trips", where: "Under each trip's plan" },
  guides: { name: "Offers and guide pages", where: "Offers, Karnataka, weekend and place pages" },
} as const;
export type LayoutSection = keyof typeof LAYOUT_SECTIONS;
export const LAYOUT_SECTION_KEYS = Object.keys(LAYOUT_SECTIONS) as LayoutSection[];

export const LAYOUT_FORMATS = ["row", "grid", "list", "zigzag", "feature", "mosaic", "timeline", "stack", "postcard", "polaroid", "ticket"] as const;
export const LAYOUT_FORMAT_LABELS: Record<(typeof LAYOUT_FORMATS)[number], string> = {
  row: "Moving row (swipe sideways)",
  grid: "Grid of columns",
  list: "List: photo left, words right",
  zigzag: "Zig-zag: one left, the next right",
  feature: "One big card first, the rest beside it",
  mosaic: "Mosaic: tall and wide cards mixed",
  timeline: "Journey timeline: a road with stops left and right",
  stack: "Card deck: cards overlap, the one you point at comes forward",
  postcard: "Postcards (moving row): clean white border",
  polaroid: "Photo prints (moving row): white frames, slightly tilted",
  ticket: "Boarding passes (moving row): torn ticket edge between photo and words",
};
export const CARD_SIZES = ["small", "medium", "large"] as const;
export const PHOTO_SHAPES = { wide: "16 / 9", cinema: "21 / 9", photo: "4 / 3", square: "1 / 1", tall: "3 / 4" } as const;
export const PHOTO_SHAPE_LABELS: Record<keyof typeof PHOTO_SHAPES, string> = { wide: "Wide 16:9 (banner words never cut)", cinema: "Cinema 21:9", photo: "Photo 4:3", square: "Square 1:1", tall: "Tall 3:4" };
export const PHOTO_FITS = ["fill", "whole"] as const;
export const PHOTO_FOCUS = { center: "50% 50%", top: "50% 0%", bottom: "50% 100%", left: "0% 50%", right: "100% 50%" } as const;

export interface CardLayout {
  format: (typeof LAYOUT_FORMATS)[number];
  /** Columns on phones (grid) and on computers (grid, list, feature). */
  phoneCols: 1 | 2;
  desktopCols: 1 | 2 | 3 | 4;
  size: (typeof CARD_SIZES)[number];
  shape: keyof typeof PHOTO_SHAPES;
  fit: (typeof PHOTO_FITS)[number];
  focus: keyof typeof PHOTO_FOCUS;
  zoom: boolean;
  /** Trip films play inside the card photos. */
  video: boolean;
  /** The button at the bottom of trip cards. The whole card opens the trip either way. */
  button: boolean;
  /** The trip's other photos fade one into the next on the card. */
  slides: boolean;
  /** Seconds each card stays in this section's moving row; 0 = the whole site's setting. */
  pause: number;
  /** This section's row moves by itself (Admin → Sliding rows). Visitors can always swipe it. */
  auto: boolean;
}
export interface BannerLook {
  fit: (typeof PHOTO_FITS)[number];
  focus: keyof typeof PHOTO_FOCUS;
  /** Slow zoom on banner pictures. */
  motion: boolean;
  /** Darkening under the words, 0–70 %. */
  dim: number;
}
export const layout = (p: Partial<CardLayout> = {}): CardLayout => ({ format: "row", phoneCols: 1, desktopCols: 3, size: "medium", shape: "wide", fit: "fill", focus: "center", zoom: true, video: true, button: true, slides: true, pause: 0, auto: false, ...p });
/** Whole-site layout sets: one tap sets every section (Admin → Card designs → Layouts). */
export const LAYOUT_SETS: Record<string, { name: string; note: string; make: () => Record<LayoutSection, CardLayout> }> = {
  rows: { name: "Moving rows", note: "Every section swipes sideways", make: () => defaultLayouts() },
  magazine: {
    name: "Magazine",
    note: "A big cover story, lists below",
    make: () => ({ ...defaultLayouts(), homeTrips: layout({ format: "feature", desktopCols: 3 }), tripsPage: layout({ format: "list", desktopCols: 2 }), guides: layout({ format: "list", desktopCols: 2 }) }),
  },
  postcards: {
    name: "Travel postcards",
    note: "Clean white-bordered cards",
    make: () => ({ ...defaultLayouts(), homeTrips: layout({ format: "postcard", shape: "photo", button: false }), homeKinds: layout({ format: "postcard", size: "small", shape: "square" }), tripsPage: layout({ format: "postcard", desktopCols: 3, shape: "photo", button: false }) }),
  },
  wall: {
    name: "Photo wall",
    note: "White-framed prints pinned at angles",
    make: () => ({ ...defaultLayouts(), homeTrips: layout({ format: "polaroid", shape: "square", desktopCols: 4, size: "small" }), homeKinds: layout({ format: "polaroid", shape: "square", desktopCols: 3 }), tripsPage: layout({ format: "polaroid", shape: "square", desktopCols: 4 }) }),
  },
  tickets: {
    name: "Boarding passes",
    note: "Every trip is a torn ticket",
    make: () => ({ ...defaultLayouts(), homeTrips: layout({ format: "ticket", desktopCols: 3 }), homeDates: layout({ format: "ticket", size: "small" }), tripsPage: layout({ format: "ticket", desktopCols: 3 }), tripOthers: layout({ format: "ticket", size: "small" }) }),
  },
  journey: {
    name: "Journey timeline",
    note: "A road with trips as stops",
    make: () => ({ ...defaultLayouts(), homeTrips: layout({ format: "timeline" }), tripsPage: layout({ format: "timeline" }) }),
  },
  mosaic: {
    name: "Mosaic gallery",
    note: "Tall and wide cards mixed",
    make: () => ({ ...defaultLayouts(), homeTrips: layout({ format: "mosaic", desktopCols: 4 }), homeKinds: layout({ format: "mosaic", desktopCols: 3 }), tripsPage: layout({ format: "mosaic", desktopCols: 4 }) }),
  },
  deck: {
    name: "Card deck",
    note: "Cards overlap like a fanned deck",
    make: () => ({ ...defaultLayouts(), homeTrips: layout({ format: "stack" }), homeKinds: layout({ format: "stack", size: "small" }), tripOthers: layout({ format: "stack", size: "small" }) }),
  },
  compact: {
    name: "Compact",
    note: "Two small cards side by side, even on phones",
    make: () =>
      Object.fromEntries(LAYOUT_SECTION_KEYS.map((k) => [k, layout({ format: k === "homeDates" ? "row" : "grid", phoneCols: 2, desktopCols: 4, size: "small", button: false })])) as Record<LayoutSection, CardLayout>,
  },
  bold: {
    name: "Big and bold",
    note: "Large cards, one or two at a time",
    make: () => Object.fromEntries(LAYOUT_SECTION_KEYS.map((k) => [k, layout({ format: k === "tripsPage" ? "grid" : "row", desktopCols: 2, size: "large", shape: "photo" })])) as Record<LayoutSection, CardLayout>,
  },
};

export function defaultLayouts(): Record<LayoutSection, CardLayout> {
  return {
    // One card size everywhere, so rows under each other line up.
    homeTrips: layout(),
    homeKinds: layout(),
    homeDates: layout(),
    soon: layout(),
    tripsPage: layout({ format: "grid", desktopCols: 4 }),
    tripOthers: layout(),
    guides: layout(),
  };
}
export const DEFAULT_BANNER_LOOK: BannerLook = { fit: "fill", focus: "center", motion: true, dim: 0 };

export function mergeLayouts(raw: unknown): Record<LayoutSection, CardLayout> {
  const r = obj(raw);
  const d = defaultLayouts();
  return Object.fromEntries(
    LAYOUT_SECTION_KEYS.map((k) => {
      const x = obj(r[k]);
      const b = d[k];
      const bool = (v: unknown, or: boolean) => (typeof v === "boolean" ? v : or);
      return [
        k,
        {
          format: pick(x.format, LAYOUT_FORMATS, b.format),
          phoneCols: x.phoneCols === 2 ? 2 : x.phoneCols === 1 ? 1 : b.phoneCols,
          desktopCols: ([1, 2, 3, 4] as const).includes(x.desktopCols as 1) ? (x.desktopCols as CardLayout["desktopCols"]) : b.desktopCols,
          size: pick(x.size, CARD_SIZES, b.size),
          shape: pick(x.shape, Object.keys(PHOTO_SHAPES) as (keyof typeof PHOTO_SHAPES)[], b.shape),
          fit: pick(x.fit, PHOTO_FITS, b.fit),
          focus: pick(x.focus, Object.keys(PHOTO_FOCUS) as (keyof typeof PHOTO_FOCUS)[], b.focus),
          zoom: bool(x.zoom, b.zoom),
          video: bool(x.video, b.video),
          button: bool(x.button, b.button),
          slides: bool(x.slides, b.slides),
          auto: bool(x.auto, b.auto),
          pause: typeof x.pause === "number" && (x.pause === 0 || (PAUSE_CHOICES as readonly number[]).includes(x.pause)) ? x.pause : b.pause,
        },
      ];
    })
  ) as Record<LayoutSection, CardLayout>;
}
export function mergeBannerLook(raw: unknown): BannerLook {
  const x = obj(raw);
  const dim = typeof x.dim === "number" && Number.isFinite(x.dim) ? Math.round(Math.min(70, Math.max(0, x.dim))) : DEFAULT_BANNER_LOOK.dim;
  return {
    fit: pick(x.fit, PHOTO_FITS, DEFAULT_BANNER_LOOK.fit),
    focus: pick(x.focus, Object.keys(PHOTO_FOCUS) as (keyof typeof PHOTO_FOCUS)[], DEFAULT_BANNER_LOOK.focus),
    motion: typeof x.motion === "boolean" ? x.motion : DEFAULT_BANNER_LOOK.motion,
    dim,
  };
}
/** Page banners: the owner's pictures and films behind the page titles. */
export function bannerCss(b: BannerLook): string {
  const media = [b.fit === "whole" ? "object-fit:contain!important" : "", b.focus === "center" ? "" : `object-position:${PHOTO_FOCUS[b.focus]}!important`, b.motion ? "" : "animation:none!important;transform:none!important"].filter(Boolean);
  return `${media.length ? `.banner-media{${media.join(";")}}` : ""}${b.dim ? `.banner-dim{opacity:${(b.dim / 100).toFixed(2)}}` : ""}`;
}

/** The moving-row timing of one section: its own pause, or the whole site's; nothing when rows are still. */
export function rowTiming(s: Pick<CardLooks, "rows" | "layouts">, section?: LayoutSection): RowTiming | null {
  if (!s.rows.auto) return null;
  const own = section ? s.layouts[section].pause : 0;
  return { pause: (own || s.rows.pause) * 1000, glide: GLIDES[s.rows.glide] };
}

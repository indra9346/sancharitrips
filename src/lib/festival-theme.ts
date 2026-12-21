import { isTickerLink } from "@/lib/ad-ticker";

/**
 * Festival and event themes (Admin → Festival themes). A theme dresses the website for a while:
 * light decorations, a banner on the home page, a pop-up that collects enquiries, and a watermark.
 * Saved as the `festival_themes` site setting. Each theme can have a start and an end, so it comes
 * and goes by itself. Only one theme shows at a time: the first live one in the owner's list.
 *
 * Speed rules kept by the components in src/components/festival: decorations are plain CSS drawn
 * after the page is ready, nothing moves the page's layout, and pictures, GIFs and videos are
 * fetched only when they are about to be seen.
 */

export const FALLING = ["none", "snow", "sparkles", "petals", "confetti", "colours", "kites", "leaves", "stars", "custom"] as const;
export type Falling = (typeof FALLING)[number];
export const GARLANDS = ["none", "lights", "marigold", "diyas", "bunting", "lanterns", "custom"] as const;
export type Garland = (typeof GARLANDS)[number];
export const EMBLEMS = ["none", "tree", "snowflake", "star", "diya", "kite", "marigold", "splash", "flag", "lotus", "custom"] as const;
export type Emblem = (typeof EMBLEMS)[number];
export const AMOUNTS = ["light", "medium", "full"] as const;
export type Amount = (typeof AMOUNTS)[number];
/** "chosen": the theme's own list of pages. */
export const WHERE = ["home", "all", "chosen"] as const;
export type Where = (typeof WHERE)[number];
export const PAGE_KEYS = ["home", "trips", "trip", "packages", "places", "blog", "offers", "creators", "info"] as const;
export type PageKey = (typeof PAGE_KEYS)[number];
export const PAGE_LABELS: Record<PageKey, string> = {
  home: "Home page",
  trips: "Trips list",
  trip: "Each trip page",
  packages: "Tour packages, weekend and private car pages",
  places: "Places to visit in Karnataka",
  blog: "Blog and stories",
  offers: "Offers",
  creators: "Creators",
  info: "About, FAQs, safety, policies, contact",
};
export const CARD_STYLES = ["none", "edge", "corner", "glow", "ribbon", "royal"] as const;
export type CardStyle = (typeof CARD_STYLES)[number];
export const HEADING_STYLES = ["none", "underline", "wavy", "gradient"] as const;
export type HeadingStyle = (typeof HEADING_STYLES)[number];
/** Titles and prices on the cards. */
export const CARD_TEXTS = ["none", "theme", "gradient", "gold"] as const;
export type CardText = (typeof CARD_TEXTS)[number];
/** How cards move when pointed at or tapped. */
export const CARD_MOTIONS = ["none", "rise", "tilt", "shine"] as const;
export type CardMotion = (typeof CARD_MOTIONS)[number];
/** A faint pattern behind the pages. */
export const PATTERNS = ["none", "rangoli", "stars", "diamonds", "paisley", "waves", "flowers"] as const;
export type Pattern = (typeof PATTERNS)[number];

/**
 * Ready-made festival films (made in Google Flow, files in /public/media/festival). Each has a long
 * thin strip that scrolls to the left without an end, for the top bar, and a full scene for banners.
 */
export const STRIPS = {
  christmas: "Christmas: pine, bells and red baubles",
  newyear: "New Year: gold and blue balloons",
  sankranti: "Sankranti: kites in the sky",
  national: "Saffron, white and green flowers",
  holi: "Holi: clouds of colour",
  ugadi: "Ugadi: mango leaves and marigolds",
  ganesha: "Ganesha Chaturthi: modaks and lamps",
  dasara: "Mysuru Dasara: royal elephants",
  deepavali: "Deepavali: a row of diyas",
  rajyotsava: "Rajyotsava: yellow and red silk",
} as const;
export type StripId = keyof typeof STRIPS;
export const STRIP_IDS = Object.keys(STRIPS) as StripId[];
const film = (id: string, part: string) => `/media/festival/${id}-${part}`;
export const stripScene = (id: StripId) => ({ video: film(id, "scene.mp4"), still: film(id, "scene.webp") });
/** Width / height of the long strips; a chosen film is cut to this shape in Admin. */
export const STRIP_RATIO = 30;
export const STRIP_SPEEDS = ["still", "slow", "normal", "fast"] as const;
export type StripSpeed = (typeof STRIP_SPEEDS)[number];
export const LINE_STYLES = ["gold", "white", "glow", "festive", "plain"] as const;
export type LineStyle = (typeof LINE_STYLES)[number];
export const LINE_SIZES = ["small", "medium", "large"] as const;
export type LineSize = (typeof LINE_SIZES)[number];
export const BANNER_LAYOUTS = ["beside", "cover", "poster"] as const;
export type BannerLayout = (typeof BANNER_LAYOUTS)[number];
export const WATERMARK_PLACES = ["center", "top-left", "top-right", "bottom-left", "bottom-right", "tile"] as const;
export type WatermarkPlace = (typeof WATERMARK_PLACES)[number];
export const POPUP_REPEATS = ["visit", "day", "three_days", "week", "once"] as const;
export type PopupRepeat = (typeof POPUP_REPEATS)[number];

/** One picture, GIF or video. The kind is read from the link, so the owner just picks a file. */
export interface FestivalMedia {
  /** Picture, GIF, .mp4/.webm video or YouTube link. */
  url: string;
  /** Another file for phones (optional). */
  phoneUrl: string;
  /** Still picture shown while a video loads (optional). */
  posterUrl: string;
  /** What the picture shows, for screen readers and search engines. */
  alt: string;
  /** Width / height of each picture, measured in Admin, so the page keeps the right space for it. */
  ratio: number | null;
  phoneRatio: number | null;
}

export interface FestivalTheme {
  id: string;
  name: string;
  enabled: boolean;
  startsAt: string | null;
  endsAt: string | null;
  colors: { from: string; to: string; accent: string };
  emblem: Emblem;
  emblemUrl: string;
  /** Pages for every part set to "Only the pages I choose". */
  pages: PageKey[];
  /** The long moving strip behind the logo and menu, and the festive line of words under it. */
  topbar: {
    show: boolean;
    /** A ready-made film, or "custom" for the owner's own. */
    strip: StripId | "custom";
    /** Own video or picture, already cut into a long strip in Admin. */
    url: string;
    phoneUrl: string;
    posterUrl: string;
    speed: StripSpeed;
    /** Darkness over the film, 0–70 %. */
    dim: number;
    /** White behind the logo and menu words, 60–100 %. */
    plate: number;
    /** The festive words. Empty = no line under the bar. */
    text: string;
    textStyle: LineStyle;
    textSize: LineSize;
    textMoves: boolean;
    textUrl: string;
    phones: boolean;
    where: Where;
  };
  /** Trip cards, info cards, headings and page colours. */
  style: {
    cards: CardStyle;
    cardText: CardText;
    cardMotion: CardMotion;
    pattern: Pattern;
    /** 3–30 % */
    patternStrength: number;
    headings: HeadingStyle;
    headerLine: boolean;
    footerLine: boolean;
    pageTint: boolean;
    buttons: boolean;
    where: Where;
  };
  decor: {
    garland: Garland;
    garlandUrl: string;
    falling: Falling;
    fallingUrl: string;
    amount: Amount;
    /** Falling pieces rest after this many seconds; 0 = never rest. */
    seconds: number;
    phones: boolean;
    where: Where;
  };
  banner: {
    show: boolean;
    layout: BannerLayout;
    media: FestivalMedia;
    badge: string;
    title: string;
    text: string;
    buttonLabel: string;
    buttonUrl: string;
    where: Where;
  };
  popup: {
    show: boolean;
    media: FestivalMedia;
    badge: string;
    title: string;
    text: string;
    /** true: name, phone and choices (arrives in Admin → Enquiries). false: only a button. */
    form: boolean;
    chipsLabel: string;
    chips: string[];
    askPeople: boolean;
    askDates: boolean;
    buttonLabel: string;
    /** Where the button goes when there is no form. */
    buttonUrl: string;
    thanksTitle: string;
    thanksText: string;
    whatsapp: boolean;
    whatsappLabel: string;
    whatsappMessage: string;
    linkLabel: string;
    linkUrl: string;
    laterLabel: string;
    delaySeconds: number;
    repeat: PopupRepeat;
    where: Where;
  };
  watermark: {
    show: boolean;
    /** Own picture; empty = the theme's emblem. */
    url: string;
    place: WatermarkPlace;
    /** 2–30 % */
    opacity: number;
    /** 10–90 % of the screen's shorter side */
    size: number;
    phones: boolean;
    where: Where;
  };
}

export interface FestivalSettings {
  /** The master switch for everything on this page. */
  enabled: boolean;
  themes: FestivalTheme[];
}

export const MAX_THEMES = 24;
export const MAX_CHIPS = 6;

const media = (url = "", alt = ""): FestivalMedia => ({ url, phoneUrl: "", posterUrl: "", alt, ratio: null, phoneRatio: null });

const THANKS = { thanksTitle: "Thank you! We have your request.", thanksText: "We will call or WhatsApp you soon." };

export function blankTheme(id = "custom"): FestivalTheme {
  return {
    id,
    name: "My event",
    enabled: false,
    startsAt: null,
    endsAt: null,
    colors: { from: "#0B5683", to: "#0C7A8C", accent: "#FFC44D" },
    emblem: "star",
    emblemUrl: "",
    pages: ["home", "trips"],
    topbar: { show: false, strip: "newyear", url: "", phoneUrl: "", posterUrl: "", speed: "normal", dim: 10, plate: 92, text: "", textStyle: "gold", textSize: "medium", textMoves: false, textUrl: "", phones: true, where: "all" },
    style: { cards: "none", cardText: "none", cardMotion: "none", pattern: "none", patternStrength: 10, headings: "none", headerLine: true, footerLine: true, pageTint: false, buttons: false, where: "all" },
    decor: { garland: "bunting", garlandUrl: "", falling: "sparkles", fallingUrl: "", amount: "light", seconds: 0, phones: true, where: "home" },
    banner: {
      show: false,
      layout: "beside",
      media: media(),
      badge: "",
      title: "",
      text: "",
      buttonLabel: "See the trips",
      buttonUrl: "/trips",
      where: "home",
    },
    popup: {
      show: false,
      media: media(),
      badge: "",
      title: "",
      text: "",
      form: true,
      chipsLabel: "What would you like?",
      chips: ["Beaches and coast", "Hills and forest", "Whole car for my group", "My own dates"],
      askPeople: false,
      askDates: false,
      buttonLabel: "Call me with ideas",
      buttonUrl: "/trips",
      ...THANKS,
      whatsapp: true,
      whatsappLabel: "Prefer to chat? WhatsApp us",
      whatsappMessage: "Hi Sanchari team, I would like to plan a trip.",
      linkLabel: "See all trips",
      linkUrl: "/trips",
      laterLabel: "Not now",
      delaySeconds: 5,
      repeat: "day",
      where: "home",
    },
    watermark: { show: false, url: "", place: "bottom-left", opacity: 8, size: 40, phones: true, where: "home" },
  };
}

type Patch = {
  name: string;
  colors: FestivalTheme["colors"];
  emblem: Emblem;
  garland: Garland;
  falling: Falling;
  strip: StripId;
  pattern: Pattern;
  /** The festive words under the top bar. */
  greeting: string;
  badge: string;
  title: string;
  text: string;
  /** First and last day (India time) of the next occasion. Movable festivals: the owner checks the calendar. */
  days?: [string, string];
};

/** Ready-made looks. The owner adds one, changes anything, and switches it on. */
export const PRESETS: Record<string, Patch> = {
  christmas: {
    name: "Christmas & New Year",
    colors: { from: "#8E1B2E", to: "#14513A", accent: "#FFD166" },
    emblem: "tree",
    garland: "lights",
    falling: "snow",
    strip: "christmas",
    pattern: "stars",
    greeting: "Merry Christmas and a happy New Year",
    badge: "Christmas & New Year",
    title: "End the year on the road",
    text: "Six seats, one car, and Karnataka's coast and hills. Tell us what you feel like and we call you with dates and prices.",
    days: ["2026-12-21", "2027-01-03"],
  },
  newyear: {
    name: "New Year",
    colors: { from: "#16264F", to: "#7A4E05", accent: "#FFD166" },
    emblem: "star",
    garland: "lights",
    falling: "confetti",
    strip: "newyear",
    pattern: "stars",
    greeting: "Happy New Year",
    badge: "New Year",
    title: "Start the year with a road trip",
    text: "Pick a date from Bengaluru, or ask for a car on your own dates.",
    days: ["2026-12-30", "2027-01-05"],
  },
  sankranti: {
    name: "Makara Sankranti",
    colors: { from: "#B9470A", to: "#0E5E8F", accent: "#FFD166" },
    emblem: "kite",
    garland: "marigold",
    falling: "kites",
    strip: "sankranti",
    pattern: "diamonds",
    greeting: "Happy Makara Sankranti",
    badge: "Makara Sankranti",
    title: "Take the long Sankranti weekend outdoors",
    text: "Leave Bengaluru by road in a small group, or book the whole car for your family.",
    days: ["2027-01-10", "2027-01-17"],
  },
  republic: {
    name: "Republic Day",
    colors: { from: "#C2540A", to: "#0B6B3A", accent: "#FFFFFF" },
    emblem: "flag",
    garland: "bunting",
    falling: "confetti",
    strip: "national",
    pattern: "waves",
    greeting: "Happy Republic Day",
    badge: "Republic Day",
    title: "A holiday made for a road trip",
    text: "Pick a date from Bengaluru, or ask for a car on your own dates.",
    days: ["2027-01-22", "2027-01-27"],
  },
  holi: {
    name: "Holi",
    colors: { from: "#9C1C6B", to: "#5B2A9D", accent: "#FFD166" },
    emblem: "splash",
    garland: "bunting",
    falling: "colours",
    strip: "holi",
    pattern: "flowers",
    greeting: "Happy Holi",
    badge: "Holi",
    title: "Add colour to your weekend",
    text: "Small groups, one car, new places. Tell us where you want to go.",
    days: ["2027-03-18", "2027-03-23"],
  },
  ugadi: {
    name: "Ugadi",
    colors: { from: "#1F6B2C", to: "#A8540B", accent: "#FFD166" },
    emblem: "marigold",
    garland: "marigold",
    falling: "leaves",
    strip: "ugadi",
    pattern: "rangoli",
    greeting: "Happy Ugadi",
    badge: "Ugadi",
    title: "Begin the new year with a new road",
    text: "Family trips from Bengaluru in a private six-seat car, on your dates.",
    days: ["2027-04-03", "2027-04-08"],
  },
  independence: {
    name: "Independence Day",
    colors: { from: "#C2540A", to: "#0B6B3A", accent: "#FFFFFF" },
    emblem: "flag",
    garland: "bunting",
    falling: "confetti",
    strip: "national",
    pattern: "waves",
    greeting: "Happy Independence Day",
    badge: "Independence Day",
    title: "Spend the holiday on the road",
    text: "Monsoon hills and open roads from Bengaluru, at most six travellers in a car.",
    days: ["2027-08-10", "2027-08-16"],
  },
  ganesha: {
    name: "Ganesha Chaturthi",
    colors: { from: "#A6271E", to: "#A65A05", accent: "#FFE08A" },
    emblem: "lotus",
    garland: "marigold",
    falling: "petals",
    strip: "ganesha",
    pattern: "flowers",
    greeting: "Happy Ganesha Chaturthi",
    badge: "Ganesha Chaturthi",
    title: "Festival days, family roads",
    text: "Book the whole car for your family, with pick-up in Bengaluru.",
    days: ["2027-08-30", "2027-09-06"],
  },
  dasara: {
    name: "Dasara",
    colors: { from: "#7A1F52", to: "#A65A05", accent: "#FFD166" },
    emblem: "lotus",
    garland: "lights",
    falling: "petals",
    strip: "dasara",
    pattern: "paisley",
    greeting: "Happy Dasara",
    badge: "Dasara",
    title: "Dasara holidays, sorted",
    text: "Join a small group from Bengaluru or ask for your own dates.",
    days: ["2027-09-30", "2027-10-10"],
  },
  deepavali: {
    name: "Deepavali",
    colors: { from: "#4A1C6B", to: "#A33A0A", accent: "#FFC44D" },
    emblem: "diya",
    garland: "diyas",
    falling: "sparkles",
    strip: "deepavali",
    pattern: "rangoli",
    greeting: "Happy Deepavali",
    badge: "Deepavali",
    title: "Light up the long weekend",
    text: "Bring the family. One private car, one plan, and all of you together.",
    days: ["2027-10-23", "2027-10-31"],
  },
  rajyotsava: {
    name: "Kannada Rajyotsava",
    colors: { from: "#B21E1E", to: "#9A6000", accent: "#FFD400" },
    emblem: "flag",
    garland: "bunting",
    falling: "confetti",
    strip: "rajyotsava",
    pattern: "diamonds",
    greeting: "Happy Kannada Rajyotsava",
    badge: "Kannada Rajyotsava",
    title: "See more of our Karnataka",
    text: "Coast, forts, forests and coffee hills, by road from Bengaluru.",
    days: ["2027-10-29", "2027-11-02"],
  },
};

const istStart = (day: string) => new Date(`${day}T00:00:00+05:30`).toISOString();
const istEnd = (day: string) => new Date(`${day}T23:59:00+05:30`).toISOString();

/** A complete theme from a ready-made look (banner and pop-up written, still switched off). */
export function themeFromPreset(preset: string, id: string, now: number = Date.now()): FestivalTheme {
  const t = blankTheme(id);
  const p = PRESETS[preset];
  if (!p) return t;
  // Last year's dates are no use: leave them for the owner to fill in.
  const days = p.days && Date.parse(istEnd(p.days[1])) > now ? p.days : undefined;
  return {
    ...t,
    name: p.name,
    colors: { ...p.colors },
    emblem: p.emblem,
    startsAt: days ? istStart(days[0]) : null,
    endsAt: days ? istEnd(days[1]) : null,
    topbar: { ...t.topbar, show: true, strip: p.strip, text: p.greeting },
    style: { ...t.style, cards: "ribbon", cardText: "theme", cardMotion: "tilt", pattern: p.pattern, headings: "underline" },
    decor: { ...t.decor, garland: p.garland, falling: p.falling },
    banner: { ...t.banner, show: true, layout: "cover", media: { ...media(stripScene(p.strip).video), posterUrl: stripScene(p.strip).still, ratio: 1.778 }, badge: p.badge, title: p.title, text: p.text },
    popup: { ...t.popup, show: true, media: { ...media(stripScene(p.strip).still), ratio: 1.778 }, badge: p.badge, title: p.title, text: p.text, whatsappMessage: `Hi Sanchari team, I would like to plan a ${p.name} trip.` },
  };
}

/** What runs until the owner saves something: Christmas & New Year, on its own dates. */
export function defaultFestivalSettings(): FestivalSettings {
  const theme = { ...themeFromPreset("christmas", "christmas", 0), enabled: true };
  return { enabled: true, themes: [theme] };
}

// ---------------------------------------------------------------------------
// Reading saved settings safely
// ---------------------------------------------------------------------------

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, max: number, d: string) => (typeof v === "string" ? v.trim().slice(0, max) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const num = (v: unknown, min: number, max: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d);
const pick = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const when = (v: unknown): string | null => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);

export const isHexColor = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v);
const hex = (v: unknown, d: string) => (typeof v === "string" && isHexColor(v) ? v : d);

/** A file from this site or the media library, or an https link. Never a script or a data link. */
export function isMediaLink(v: string): boolean {
  return v === "" || /^\/(?!\/)[A-Za-z0-9._~/%-]+$/.test(v) || /^https:\/\/[^\s<>"'()\\]{4,}$/.test(v);
}
const link = (v: unknown) => (typeof v === "string" && v.length <= 600 && isMediaLink(v.trim()) ? v.trim() : "");
const href = (v: unknown, d: string) => (typeof v === "string" && v.length <= 500 && isTickerLink(v.trim()) ? v.trim() : d);

const ratioOf = (v: unknown) => (typeof v === "number" && v >= 0.3 && v <= 8 ? Math.round(v * 1000) / 1000 : null);

function mergeMedia(v: unknown): FestivalMedia {
  const m = obj(v);
  return { url: link(m.url), phoneUrl: link(m.phoneUrl), posterUrl: link(m.posterUrl), alt: str(m.alt, 160, ""), ratio: ratioOf(m.ratio), phoneRatio: ratioOf(m.phoneRatio) };
}

export function mergeTheme(raw: unknown, fallbackId: string): FestivalTheme {
  const r = obj(raw);
  const d = blankTheme(fallbackId);
  const c = obj(r.colors), de = obj(r.decor), b = obj(r.banner), p = obj(r.popup), w = obj(r.watermark), s = obj(r.style), tb = obj(r.topbar);
  const id = str(r.id, 40, "");
  return {
    id: /^[a-z0-9-]{1,40}$/.test(id) ? id : fallbackId,
    name: str(r.name, 60, d.name) || d.name,
    enabled: bool(r.enabled, false),
    startsAt: when(r.startsAt),
    endsAt: when(r.endsAt),
    colors: { from: hex(c.from, d.colors.from), to: hex(c.to, d.colors.to), accent: hex(c.accent, d.colors.accent) },
    emblem: pick(r.emblem, EMBLEMS, d.emblem),
    emblemUrl: link(r.emblemUrl),
    pages: PAGE_KEYS.filter((k) => Array.isArray(r.pages) && r.pages.includes(k)),
    topbar: {
      show: bool(tb.show, false),
      strip: pick(tb.strip, [...STRIP_IDS, "custom"] as const, d.topbar.strip),
      url: link(tb.url),
      phoneUrl: link(tb.phoneUrl),
      posterUrl: link(tb.posterUrl),
      speed: pick(tb.speed, STRIP_SPEEDS, "normal"),
      dim: num(tb.dim, 0, 70, d.topbar.dim),
      plate: num(tb.plate, 60, 100, d.topbar.plate),
      text: str(tb.text, 120, ""),
      textStyle: pick(tb.textStyle, LINE_STYLES, "gold"),
      textSize: pick(tb.textSize, LINE_SIZES, "medium"),
      textMoves: bool(tb.textMoves, false),
      textUrl: href(tb.textUrl, ""),
      phones: bool(tb.phones, true),
      where: pick(tb.where, WHERE, "all"),
    },
    style: {
      cards: pick(s.cards, CARD_STYLES, "none"),
      cardText: pick(s.cardText, CARD_TEXTS, "none"),
      cardMotion: pick(s.cardMotion, CARD_MOTIONS, "none"),
      pattern: pick(s.pattern, PATTERNS, "none"),
      patternStrength: num(s.patternStrength, 3, 30, 10),
      headings: pick(s.headings, HEADING_STYLES, "none"),
      headerLine: bool(s.headerLine, false),
      footerLine: bool(s.footerLine, false),
      pageTint: bool(s.pageTint, false),
      buttons: bool(s.buttons, false),
      where: pick(s.where, WHERE, "home"),
    },
    decor: {
      garland: pick(de.garland, GARLANDS, "none"),
      garlandUrl: link(de.garlandUrl),
      falling: pick(de.falling, FALLING, "none"),
      fallingUrl: link(de.fallingUrl),
      amount: pick(de.amount, AMOUNTS, "light"),
      seconds: num(de.seconds, 0, 600, 0),
      phones: bool(de.phones, true),
      where: pick(de.where, WHERE, "home"),
    },
    banner: {
      show: bool(b.show, false),
      layout: pick(b.layout, BANNER_LAYOUTS, "beside"),
      media: mergeMedia(b.media),
      badge: str(b.badge, 40, ""),
      title: str(b.title, 90, ""),
      text: str(b.text, 260, ""),
      buttonLabel: str(b.buttonLabel, 30, ""),
      buttonUrl: href(b.buttonUrl, "/trips"),
      where: pick(b.where, WHERE, "home"),
    },
    popup: {
      show: bool(p.show, false),
      media: mergeMedia(p.media),
      badge: str(p.badge, 40, ""),
      title: str(p.title, 90, ""),
      text: str(p.text, 260, ""),
      form: bool(p.form, true),
      chipsLabel: str(p.chipsLabel, 60, d.popup.chipsLabel),
      chips: (Array.isArray(p.chips) ? p.chips : [])
        .map((x) => str(x, 40, ""))
        .filter((x, i, all) => x && all.indexOf(x) === i)
        .slice(0, MAX_CHIPS),
      askPeople: bool(p.askPeople, false),
      askDates: bool(p.askDates, false),
      buttonLabel: str(p.buttonLabel, 30, "") || d.popup.buttonLabel,
      buttonUrl: href(p.buttonUrl, "/trips") || "/trips",
      thanksTitle: str(p.thanksTitle, 90, "") || d.popup.thanksTitle,
      thanksText: str(p.thanksText, 200, d.popup.thanksText),
      whatsapp: bool(p.whatsapp, true),
      whatsappLabel: str(p.whatsappLabel, 50, "") || d.popup.whatsappLabel,
      whatsappMessage: str(p.whatsappMessage, 200, d.popup.whatsappMessage),
      linkLabel: str(p.linkLabel, 40, ""),
      linkUrl: href(p.linkUrl, "/trips"),
      laterLabel: str(p.laterLabel, 30, "") || d.popup.laterLabel,
      delaySeconds: num(p.delaySeconds, 1, 120, 5),
      repeat: pick(p.repeat, POPUP_REPEATS, "day"),
      where: pick(p.where, WHERE, "home"),
    },
    watermark: {
      show: bool(w.show, false),
      url: link(w.url),
      place: pick(w.place, WATERMARK_PLACES, "bottom-left"),
      opacity: num(w.opacity, 2, 30, 8),
      size: num(w.size, 10, 90, 40),
      phones: bool(w.phones, true),
      where: pick(w.where, WHERE, "home"),
    },
  };
}

/** Saved "festival_themes" row → settings. Nothing saved yet → the Christmas & New Year theme. */
export function mergeFestivalSettings(raw: unknown): FestivalSettings {
  if (raw === null || raw === undefined) return defaultFestivalSettings();
  const r = obj(raw);
  if (!Array.isArray(r.themes)) return defaultFestivalSettings();
  const used = new Set<string>();
  const themes = r.themes.slice(0, MAX_THEMES).map((t, i) => {
    const theme = mergeTheme(t, `theme-${i + 1}`);
    while (used.has(theme.id)) theme.id = `${theme.id.slice(0, 34)}-${i + 1}`;
    used.add(theme.id);
    return theme;
  });
  return { enabled: bool(r.enabled, true), themes };
}

// ---------------------------------------------------------------------------
// Which theme is showing
// ---------------------------------------------------------------------------

export type ThemeStatus = "off" | "scheduled" | "live" | "ended";

export function themeStatus(t: Pick<FestivalTheme, "enabled" | "startsAt" | "endsAt">, now: number): ThemeStatus {
  if (!t.enabled) return "off";
  if (t.endsAt && Date.parse(t.endsAt) <= now) return "ended";
  if (t.startsAt && Date.parse(t.startsAt) > now) return "scheduled";
  return "live";
}

/** The one theme visitors see now: the first live one in the owner's order. */
export function liveTheme<T extends Pick<FestivalTheme, "enabled" | "startsAt" | "endsAt">>(themes: readonly T[], now: number): T | null {
  return themes.find((t) => themeStatus(t, now) === "live") ?? null;
}

/**
 * What a page needs to carry: themes that are live or start within a day (pages are cached, so the
 * visitor's own clock decides the exact minute). Everything else stays on the server.
 */
export function themesForPage(s: FestivalSettings, now: number): FestivalTheme[] {
  if (!s.enabled) return [];
  return s.themes.filter((t) => {
    const st = themeStatus(t, now);
    return st === "live" || (st === "scheduled" && Date.parse(t.startsAt!) - now < 26 * 60 * 60 * 1000);
  });
}

/** `themesForPage` with the time the page was built (see useLiveTheme). */
export function festivalForPage(s: FestivalSettings, now: number = Date.now()): { themes: FestivalTheme[]; builtAt: number } {
  return { themes: themesForPage(s, now), builtAt: now };
}

/** Pages where nothing festive may distract: booking look-ups, payment, the customer's own trips. */
const QUIET = ["/booking-lookup", "/my-trips"];
export const isQuietPath = (path: string) => QUIET.some((p) => path === p || path.startsWith(`${p}/`));

/** Which group of pages an address belongs to. */
export function pageKeyOf(path: string): PageKey {
  const at = (p: string) => path === p || path.startsWith(`${p}/`);
  if (path === "/") return "home";
  if (path === "/trips") return "trips";
  if (at("/trips")) return "trip";
  if (at("/karnataka-tour-packages") || at("/weekend-trips-from-bangalore") || at("/private-car-trips")) return "packages";
  if (at("/karnataka")) return "places";
  if (at("/blog")) return "blog";
  if (at("/offers")) return "offers";
  if (at("/creators")) return "creators";
  return "info";
}

export function showsOn(where: Where, path: string, pages: readonly PageKey[] = []): boolean {
  if (isQuietPath(path)) return false;
  if (where === "all") return true;
  return where === "home" ? path === "/" : pages.includes(pageKeyOf(path));
}

/** Contrast of white text on a colour (WCAG). Under 4.5 small white words get hard to read. */
export function whiteContrast(color: string): number {
  if (!isHexColor(color)) return 0;
  const c = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] + 0.05);
}

const DAY = 24 * 60 * 60 * 1000;
const WAIT: Record<PopupRepeat, number> = { visit: 0, day: DAY, three_days: 3 * DAY, week: 7 * DAY, once: Infinity };
/** May the pop-up show again? `seen` is what this browser remembers: a time, or "sent" after an enquiry. */
export function popupDue(repeat: PopupRepeat, seen: string | null, now: number): boolean {
  if (!seen) return true;
  if (seen === "sent") return false;
  const at = Number(seen);
  return !Number.isFinite(at) || now - at >= WAIT[repeat];
}

/** The enquiry text the team reads in Admin → Enquiries. */
export function popupEnquiryMessage(themeName: string, choices: readonly string[]): string {
  return `[${themeName} pop-up]${choices.length ? ` Interested in: ${choices.join(", ")}` : ""}`;
}

/** The files of a theme's top strip. Empty addresses = nothing to show. */
export function stripFiles(b: Pick<FestivalTheme["topbar"], "strip" | "url" | "phoneUrl" | "posterUrl">): { video: string; phoneVideo: string; still: string } {
  if (b.strip !== "custom") return { video: film(b.strip, "strip.mp4"), phoneVideo: film(b.strip, "strip-sm.mp4"), still: film(b.strip, "strip.webp") };
  const moving = mediaKind(b.url) === "video";
  const phoneMoving = mediaKind(b.phoneUrl) === "video";
  return { video: moving ? b.url : "", phoneVideo: phoneMoving ? b.phoneUrl : moving ? b.url : "", still: b.posterUrl || (moving ? "" : b.url) };
}

export type FestivalMediaKind = "none" | "image" | "gif" | "video" | "youtube";
export function mediaKind(url: string): FestivalMediaKind {
  if (!url) return "none";
  if (/\.(mp4|webm)(\?|#|$)/i.test(url)) return "video";
  if (/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(url)) return "youtube";
  if (/\.gif(\?|#|$)/i.test(url)) return "gif";
  return "image";
}

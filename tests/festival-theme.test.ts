import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FestivalBannerCard } from "@/components/festival/FestivalBanner";
import { FestivalLineView, FestivalStripView } from "@/components/festival/FestivalStrip";
import { FestivalPopupCard } from "@/components/festival/FestivalPopup";
import { festivalSettingsSchema, settingsSaveSchema } from "@/lib/admin/content-schemas";
import { stripGeometry } from "@/lib/admin/strip-maker";
import { emblemUrl, fallingPieces, garlandArt, patternArt } from "@/lib/festival-art";
import {
  FALLING,
  GARLANDS,
  PATTERNS,
  PRESETS,
  STRIP_IDS,
  blankTheme,
  defaultFestivalSettings,
  isMediaLink,
  liveTheme,
  mediaKind,
  mergeFestivalSettings,
  pageKeyOf,
  popupDue,
  popupEnquiryMessage,
  showsOn,
  stripFiles,
  stripScene,
  themeFromPreset,
  themeStatus,
  themesForPage,
  whiteContrast,
} from "@/lib/festival-theme";
import kn from "@/lib/i18n/kn.json";
import { collectSiteTexts } from "@/lib/i18n/site-texts";
import { translateText } from "@/lib/i18n/dom-translator";
import { enquirySchema } from "@/lib/validation";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
const NOW = Date.parse("2026-12-21T12:00:00+05:30");
const DAY = 86_400_000;

describe("festival themes: what shows, and when", () => {
  it("starts with Christmas & New Year on its own dates and ends by itself", () => {
    const s = mergeFestivalSettings(undefined);
    expect(s).toEqual(defaultFestivalSettings());
    expect(liveTheme(s.themes, NOW)?.id).toBe("christmas");
    expect(themeStatus(s.themes[0], Date.parse("2026-12-20T23:00:00+05:30"))).toBe("scheduled");
    expect(themeStatus(s.themes[0], Date.parse("2027-01-03T23:58:00+05:30"))).toBe("live");
    expect(themeStatus(s.themes[0], Date.parse("2027-01-04T00:00:00+05:30"))).toBe("ended");
  });

  it("the owner's own list always wins, even an empty one", () => {
    expect(mergeFestivalSettings({ enabled: true, themes: [] }).themes).toEqual([]);
    expect(themesForPage({ ...defaultFestivalSettings(), enabled: false }, NOW)).toEqual([]);
  });

  it("shows one theme: the first live one in the list; pages carry only live or nearly live ones", () => {
    const a = { ...blankTheme("a"), enabled: true, startsAt: new Date(NOW + 5 * DAY).toISOString() };
    const b = { ...blankTheme("b"), enabled: true };
    const c = { ...blankTheme("c"), enabled: true };
    const soon = { ...blankTheme("soon"), enabled: true, startsAt: new Date(NOW + 3_600_000).toISOString() };
    const off = blankTheme("off");
    expect(liveTheme([a, b, c], NOW)?.id).toBe("b");
    expect(themesForPage({ enabled: true, themes: [a, b, off, soon] }, NOW).map((t) => t.id)).toEqual(["b", "soon"]);
  });

  it("page groups, and never on booking look-up or My Trips", () => {
    expect(["/", "/trips", "/trips/coorg", "/karnataka-tour-packages", "/karnataka/waterfalls", "/blog/x", "/offers", "/creators", "/faqs"].map(pageKeyOf)).toEqual(["home", "trips", "trip", "packages", "places", "blog", "offers", "creators", "info"]);
    expect(showsOn("home", "/")).toBe(true);
    expect(showsOn("home", "/trips")).toBe(false);
    expect(showsOn("chosen", "/trips/coorg", ["trip"])).toBe(true);
    expect(showsOn("chosen", "/trips", ["trip"])).toBe(false);
    for (const quiet of ["/booking-lookup", "/my-trips", "/my-trips/bookings"]) expect(showsOn("all", quiet), quiet).toBe(false);
  });

  it("the pop-up comes back only when the owner says so, and never after an enquiry", () => {
    expect(popupDue("day", null, NOW)).toBe(true);
    expect(popupDue("day", String(NOW - DAY / 2), NOW)).toBe(false);
    expect(popupDue("day", String(NOW - DAY), NOW)).toBe(true);
    expect(popupDue("week", String(NOW - 6 * DAY), NOW)).toBe(false);
    expect(popupDue("once", String(NOW - 900 * DAY), NOW)).toBe(false);
    expect(popupDue("visit", "sent", NOW)).toBe(false);
  });
});

describe("festival themes: saved data is always safe", () => {
  it("broken or hostile values fall back", () => {
    const [t] = mergeFestivalSettings({
      enabled: true,
      themes: [{ id: "X Y", name: "", colors: { from: "red;}", to: "#12345", accent: "#ffffff" }, emblem: "virus", banner: { show: true, media: { url: "javascript:alert(1)" }, buttonUrl: "//evil.example" }, popup: { chips: ["A", "A", "", 5, "B", "C", "D", "E", "F", "G"], delaySeconds: 9999 }, watermark: { opacity: 100, size: 1 } }],
    }).themes;
    expect(t.id).toBe("theme-1");
    expect(t.colors.from).toBe("#0B5683");
    expect(t.banner.media.url).toBe("");
    expect(t.banner.buttonUrl).toBe("/trips");
    expect(t.popup.chips).toEqual(["A", "B", "C", "D", "E", "F"]);
    expect(t.popup.delaySeconds).toBe(120);
    expect(t.watermark).toMatchObject({ opacity: 30, size: 10 });
  });

  it("media links: files and https only", () => {
    for (const ok of ["", "/media/a.jpg", "https://x.supabase.co/storage/v1/object/public/media/a.gif", "https://youtu.be/abcdef123"]) expect(isMediaLink(ok), ok).toBe(true);
    for (const bad of ["http://x.com/a.png", "//x.com/a.png", "data:image/png;base64,xx", "javascript:x", 'https://x.com/a".png', "https://x.com/a)b"]) expect(isMediaLink(bad), bad).toBe(false);
    expect(["", "/a.jpg", "/a.gif", "https://x.co/a.mp4?x=1", "https://youtu.be/abcdef123"].map(mediaKind)).toEqual(["none", "image", "gif", "video", "youtube"]);
  });

  it("every ready-made theme can be saved as it is, and reads back the same", () => {
    const themes = Object.keys(PRESETS).map((k) => ({ ...themeFromPreset(k, k, NOW), enabled: true }));
    const parsed = settingsSaveSchema.safeParse({ key: "festival_themes", value: { enabled: true, themes } });
    expect(parsed.error?.issues ?? []).toEqual([]);
    expect(mergeFestivalSettings(JSON.parse(JSON.stringify({ enabled: true, themes }))).themes).toEqual(themes);
  });

  it("Admin refuses mistakes with a clear reason", () => {
    const t = themeFromPreset("holi", "holi", NOW);
    const say = (x: unknown) => festivalSettingsSchema.safeParse({ enabled: true, themes: [x] }).error?.issues[0]?.message ?? "";
    expect(say({ ...t, startsAt: "2027-03-20T00:00:00Z", endsAt: "2027-03-19T00:00:00Z" })).toContain("the end must be after the start");
    expect(say({ ...t, banner: { ...t.banner, title: "", media: blankTheme().banner.media } })).toContain("needs a heading or a picture");
    expect(say({ ...t, popup: { ...t.popup, title: "" } })).toContain("needs a heading");
  });

  it("the pop-up's enquiry passes the normal enquiry check", () => {
    const t = themeFromPreset("christmas", "christmas", NOW);
    const message = popupEnquiryMessage(t.name, t.popup.chips);
    expect(message).toContain("[Christmas & New Year pop-up] Interested in: Beaches and coast");
    expect(enquirySchema.safeParse({ kind: "general", fullName: "Test Person", phone: "9876543210", email: "", tripId: null, preferredDates: "", groupSize: null, message, website: "" }).success).toBe(true);
  });
});

describe("festival themes: looks", () => {
  it("white words are readable on every ready-made theme (WCAG AA)", () => {
    for (const [k, p] of Object.entries(PRESETS)) {
      expect(whiteContrast(p.colors.from), `${k} main`).toBeGreaterThanOrEqual(4.5);
      expect(whiteContrast(p.colors.to), `${k} second`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("every drawing exists and stays tiny", () => {
    const c = PRESETS.christmas.colors;
    for (const g of GARLANDS) if (g !== "none" && g !== "custom") expect(garlandArt(g, c, "")!.tile.length, g).toBeLessThan(16_000);
    for (const f of FALLING) if (f !== "none" && f !== "custom") expect(fallingPieces(f, c, "").length, f).toBeGreaterThan(0);
    for (const [k, p] of Object.entries(PRESETS)) expect(emblemUrl({ emblem: p.emblem, emblemUrl: "", colors: p.colors }), k).toMatch(/^data:image\/svg/);
  });

  it("banner and pop-up draw a picture, a GIF, a video and YouTube", () => {
    const base = themeFromPreset("deepavali", "d", NOW);
    const files: [string, string][] = [["/media/dest-coorg.jpg", "<img"], ["/media/x.gif", "<img"], ["/media/x.mp4", "<video"], ["https://youtu.be/abcdef12345", "i.ytimg.com"]];
    for (const [url, tag] of files) {
      for (const layout of ["beside", "cover", "poster"] as const) {
        const t = { ...base, banner: { ...base.banner, layout, media: { ...base.banner.media, url, ratio: 2 } }, popup: { ...base.popup, media: { ...base.popup.media, url } } };
        expect(renderToStaticMarkup(createElement(FestivalBannerCard, { theme: t })), `${layout} ${url}`).toContain(tag);
        const pop = renderToStaticMarkup(createElement(FestivalPopupCard, { theme: t, whatsappUrl: null, onClose: () => undefined, titleId: "x" }));
        expect(pop).toContain(tag);
        // A film is never asked for before it is seen.
        if (tag === "<video") expect(pop).not.toContain("x.mp4");
      }
    }
  });

  it("every ready-made sentence has Kannada", () => {
    const dict = new Map(Object.entries(kn as Record<string, string>));
    for (const k of Object.keys(PRESETS)) {
      const t = themeFromPreset(k, k, NOW);
      for (const text of [t.popup.badge, t.popup.title, t.popup.text, t.popup.chipsLabel, ...t.popup.chips, t.popup.buttonLabel, t.popup.thanksTitle, t.popup.thanksText, t.popup.whatsappLabel, t.popup.linkLabel, t.popup.laterLabel, t.banner.buttonLabel, t.topbar.text, "Your name", "Mobile number", "How many people?", "Which dates?", "Close"]) {
        expect(translateText(text, dict), `${k}: ${text}`).toMatch(/[\u0C80-\u0CFF]/);
      }
    }
  });
});

describe("no “6 of 6 seats” for visitors", () => {
  it("only seatSummary (lib/trip-facts.ts) writes “4 of 6 seats open”, so the wording is the same everywhere", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) {
          if (!/admin|i18n|motion/.test(f)) walk(p);
        } else if (/\.(ts|tsx)$/.test(f) && !/AdminConsoleClient|trip-facts/.test(f)) files.push(p);
      }
    };
    walk("src");
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/of \$\{[^}]*(maxCapacity|cap|safeCap)\} seats/);
  });
});

describe("festival top bar, cards and patterns", () => {
  it("an open offer pop-up never blurs or covers the texts at the top", () => {
    expect(readFileSync("src/app/globals.css", "utf8")).toContain("html[data-promo-open] :is(.ad-ticker, .site-header, .fest-line)");
    expect(readFileSync("src/components/promo/PromoPopup.tsx", "utf8")).not.toMatch(/promo-backdrop[^"]*backdrop-blur/);
  });

  it("every ready-made film has all its files, light enough for phones", () => {
    for (const id of STRIP_IDS) {
      const f = stripFiles({ strip: id, url: "", phoneUrl: "", posterUrl: "" });
      const kb = (url: string) => statSync(`public${url}`).size / 1024;
      expect(kb(f.still), `${id} still`).toBeLessThan(25);
      expect(kb(f.phoneVideo), `${id} phone`).toBeLessThan(300);
      expect(kb(f.video), `${id} wide`).toBeLessThan(700);
      expect(kb(stripScene(id).video), `${id} scene`).toBeLessThan(1000);
      expect(kb(stripScene(id).still), `${id} scene still`).toBeLessThan(150);
    }
  });

  it("themes saved before this part existed still open, without a surprise on the website", () => {
    const old = JSON.parse(JSON.stringify(themeFromPreset("holi", "holi", NOW)));
    delete old.topbar;
    for (const k of ["cardText", "cardMotion", "pattern", "patternStrength"]) delete old.style[k];
    const [t] = mergeFestivalSettings({ enabled: true, themes: [old] }).themes;
    expect(t.topbar.show).toBe(false);
    expect(t.style).toMatchObject({ cardText: "none", cardMotion: "none", pattern: "none" });
    expect(festivalSettingsSchema.safeParse({ enabled: true, themes: [old] }).success).toBe(true);
  });

  it("own film: phone file, still picture, or a picture that glides", () => {
    const base = { strip: "custom" as const, phoneUrl: "", posterUrl: "" };
    expect(stripFiles({ ...base, url: "https://x.co/a.mp4" })).toEqual({ video: "https://x.co/a.mp4", phoneVideo: "https://x.co/a.mp4", still: "" });
    expect(stripFiles({ ...base, url: "https://x.co/a.webp" })).toEqual({ video: "", phoneVideo: "", still: "https://x.co/a.webp" });
    const t = themeFromPreset("holi", "holi", NOW);
    const r = festivalSettingsSchema.safeParse({ enabled: true, themes: [{ ...t, topbar: { ...t.topbar, strip: "custom", url: "" } }] });
    expect(r.error?.issues[0]?.message).toContain("the top bar needs a video or picture");
  });

  it("the server sends the still picture and the words, never the film itself", () => {
    const t = themeFromPreset("deepavali", "d", NOW);
    const html = renderToStaticMarkup(createElement(FestivalStripView, { theme: t })) + renderToStaticMarkup(createElement(FestivalLineView, { theme: t }));
    expect(html).toContain("deepavali-strip.webp");
    expect(html).toContain("Happy Deepavali");
    expect(html).not.toContain(".mp4");
  });

  it("scrolling words are read once by screen readers", () => {
    const t = themeFromPreset("holi", "h", NOW);
    const html = renderToStaticMarkup(createElement(FestivalLineView, { theme: { ...t, topbar: { ...t.topbar, textMoves: true } } }));
    expect(html.match(/Happy Holi/g)).toHaveLength(8);
    expect(html.match(/aria-hidden="true"/g)!.length).toBeGreaterThanOrEqual(7);
  });

  it("the cut always stays inside the picture and repeats side by side", () => {
    for (const [w, h] of [[1280, 720], [720, 1280], [4000, 200], [100, 100]]) {
      for (const cut of [{ position: 0, height: 10 }, { position: 100, height: 28 }, { position: 50, height: 100 }]) {
        const g = stripGeometry(w, h, cut);
        expect(g.y).toBeGreaterThanOrEqual(0);
        expect(g.y + g.h).toBeLessThanOrEqual(h + 0.001);
        expect(g.tile).toBeGreaterThan(0);
        expect(g.tile + g.overlap).toBe(g.full);
      }
    }
  });

  it("every page pattern draws and stays tiny", () => {
    for (const p of PATTERNS) if (p !== "none") expect(patternArt(p, PRESETS.christmas.colors)!.tile.length, p).toBeLessThan(16_000);
  });

  it("Kannada list gets the festive words, not the settings' code words", () => {
    const texts = collectSiteTexts({ settings: { festivalThemes: { enabled: true, themes: [themeFromPreset("holi", "holi", NOW)] } }, trips: [] }).map((x) => x.en);
    expect(texts).toContain("Happy Holi");
    for (const code of ["holi", "normal", "gold", "medium", "ribbon", "theme", "tilt", "flowers", "all", "cover"]) expect(texts, code).not.toContain(code);
  });
});

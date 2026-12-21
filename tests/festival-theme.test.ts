import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FestivalBannerCard } from "@/components/festival/FestivalBanner";
import { FestivalPopupCard } from "@/components/festival/FestivalPopup";
import { festivalSettingsSchema, settingsSaveSchema } from "@/lib/admin/content-schemas";
import { emblemUrl, fallingPieces, garlandArt } from "@/lib/festival-art";
import {
  FALLING,
  GARLANDS,
  PRESETS,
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
  themeFromPreset,
  themeStatus,
  themesForPage,
  whiteContrast,
} from "@/lib/festival-theme";
import kn from "@/lib/i18n/kn.json";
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
    expect(say({ ...t, banner: { ...t.banner, title: "" } })).toContain("needs a heading or a picture");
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
      for (const text of [t.popup.badge, t.popup.title, t.popup.text, t.popup.chipsLabel, ...t.popup.chips, t.popup.buttonLabel, t.popup.thanksTitle, t.popup.thanksText, t.popup.whatsappLabel, t.popup.linkLabel, t.popup.laterLabel, t.banner.buttonLabel, "Your name", "Mobile number", "How many people?", "Which dates?", "Close"]) {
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

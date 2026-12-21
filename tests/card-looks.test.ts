import { describe, expect, it } from "vitest";
import { cardLooksSchema } from "@/lib/admin/content-schemas";
import { CARD_COMBOS, CARD_SETS, CARD_TYPES, cardLooksCss, comboColours, contrast, defaultCardLooks, mergeCardLooks } from "@/lib/card-looks";

describe("card designs", () => {
  it("every colour pair keeps titles, prices and small grey words readable", () => {
    const own = [
      { a: "#ffff00", b: "#ffffff" },
      { a: "#000000", b: "#ff0000" },
    ];
    for (const c of [...CARD_COMBOS, ...own]) {
      const x = comboColours(c);
      for (const bg of [x.t1, x.t2, x.v1, x.v2]) {
        expect(contrast(x.deep, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(x.accent, bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(x.other, bg)).toBeGreaterThanOrEqual(4.5);
        if (CARD_COMBOS.includes(c as never)) expect(contrast("#57534e", bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
  it("nothing saved: on, with different colours beside each other", () => {
    const s = mergeCardLooks(undefined);
    expect(s).toEqual(defaultCardLooks());
    expect(cardLooksCss(s)).toContain(":nth-child(8n+2)");
  });
  it("the whole website's card CSS stays small", () => {
    expect(cardLooksCss(defaultCardLooks()).length).toBeLessThan(16_000);
  });
  it("cards slide in on large screens only, so phones scroll smoothly", () => {
    const css = cardLooksCss(defaultCardLooks());
    expect(css.indexOf("animation-timeline:view()")).toBeGreaterThan(css.indexOf("@media (min-width:1024px){"));
    expect(css.split("{").length).toBe(css.split("}").length);
  });
  it("switched off, or every kind kept plain, adds nothing", () => {
    const s = defaultCardLooks();
    expect(cardLooksCss({ ...s, enabled: false })).toBe("");
    for (const t of CARD_TYPES) s.types[t].mode = "old";
    expect(cardLooksCss(s)).toBe("");
  });
  it("all the same: one colour for every card", () => {
    const css = cardLooksCss({ ...defaultCardLooks(), types: CARD_SETS.same.make() });
    expect(css).not.toContain("nth-child");
    expect(css.match(/--ca:#/g)).toHaveLength(1);
  });
  it("Admin saves every ready-made set, and refuses a missing colour pair", () => {
    for (const set of Object.values(CARD_SETS)) expect(cardLooksSchema.safeParse({ ...defaultCardLooks(), types: set.make() }).success).toBe(true);
    const bad = defaultCardLooks();
    bad.types.trip.one = "own-7";
    expect(cardLooksSchema.safeParse(bad).success).toBe(false);
  });
  it("broken saved values can never put anything else into the page", () => {
    const s = mergeCardLooks({ own: [{ id: "x</style>", a: "#ffffff", b: "#000000" }, { id: "own-1", a: "red;}</style>", b: "#000000" }], types: { trip: { colours: ["</style>"], design: "</style>" } } });
    expect(s.own).toEqual([]);
    expect(cardLooksCss(s)).not.toContain("<");
  });
});

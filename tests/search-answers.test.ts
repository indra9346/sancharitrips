/**
 * Search (SEO), answer boxes (AEO) and AI assistants (GEO), December 2026: the page itself carries
 * its content, trips answer the common questions from live data, and nothing is invented.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getDemoState } from "@/lib/data/demo-store";
import { translateText } from "@/lib/i18n/dom-translator";
import kn from "@/lib/i18n/kn.json";
import { buildLlmsTxt } from "@/lib/llms";
import { guidesNamedIn } from "@/lib/places/guide";
import { blogSeoTitle, businessJsonLd, supportHoursSpec, tripJsonLd, tripPriceInfo } from "@/lib/seo";
import { inclusionsConflict, plainAnswers, tripAnswers } from "@/lib/trip-answers";
import type { PublicDepartureAvailability, SiteSettings, Trip, TripWithDetails } from "@/lib/types";

const NOW = Date.parse("2026-12-20T10:00:00+05:30");
const base = getDemoState().settings;
const settings: SiteSettings = {
  ...base,
  legalDrafts: { ...base.legalDrafts, ownerReviewRequired: false },
  bookingPolicy: {
    ...base.bookingPolicy,
    cancellationSlabs: [
      { label: "14+ days before departure", refundNote: "Refund 100%" },
      { label: "7–13 days before departure", refundNote: "Refund 50%" },
      { label: "Under 7 days / no-show", refundNote: "No-refund" },
    ],
  },
};

function trip(t: Partial<Trip> = {}, deps: Partial<PublicDepartureAvailability>[] = [{}]): TripWithDetails {
  return {
    trip: {
      id: "u", slug: "udupi-slow-coast", title: "Udupi Slow Coast", destination: "Udupi, Karnataka", region: "Coast", tagline: "", summary: "Coast.",
      durationDays: 2, durationNights: 1, difficulty: "Easy", vibe: "", basePricePaise: 659900, privateGroupPricePaise: null, privateDiscountPercent: 0,
      depositPercent: null, balanceDueDaysBefore: 7, pickupCity: "Bengaluru", heroImageUrl: "", galleryUrls: [], videoLinks: [],
      inclusions: ["1 night stay.", "Tolls and parking"], exclusions: ["Meals"], accommodationNotes: "", packingList: [], safetyNotes: "",
      accessibilityNotes: "", isSampleDemo: false, isPublished: true, sortOrder: 0, ...t,
    },
    itinerary: [],
    pickupPoints: ["Majestic", "MG Road", "MG Road", "Silk Board"].map((name, i) => ({ id: `p${i}`, name })),
    departures: deps.map((d, i) => ({
      departureId: `d${i}`, tripId: "u", departureCode: `D${i}`, startDate: "2027-01-14", endDate: "2027-01-15", maxCapacity: 6, minOccupancy: 3,
      departureType: "open_batch", status: "open", bookingCutoffAt: "2027-01-12T12:30:00Z", preferenceDeadlineAt: null, priceOverridePaise: null,
      seatsTaken: 2, seatsRemaining: 4, ...d,
    })),
  } as unknown as TripWithDetails;
}
const get = (item: TripWithDetails, id: string) => plainAnswers(tripAnswers(item, settings, NOW).filter((a) => a.id === id))[0]?.answer;

describe("public pages are readable without JavaScript", () => {
  it("no loading screen wraps a public page", () => {
    const root = join(process.cwd(), "src/app/(store)");
    const found = (readdirSync(root, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, "/")).filter((f) => f.endsWith("loading.tsx"));
    expect(found.sort()).toEqual(["booking-lookup/loading.tsx", "my-trips/loading.tsx"]);
    expect(existsSync(join(process.cwd(), "src/app/loading.tsx"))).toBe(false);
  });

  it("the trip page shows the same answers it puts in its structured data", () => {
    const src = readFileSync(join(process.cwd(), "src/app/(store)/trips/[slug]/page.tsx"), "utf8");
    expect(src).toContain("faqJsonLd([...extras.faqs, ...plainAnswers(answers)])");
    expect(src).toContain("faqs.map(");
  });
});

describe("quick answers on a trip page", () => {
  it("come from the live price, dates and lists", () => {
    const t = trip();
    expect(get(t, "price")).toBe("From ₹6,599 per seat for 2 days / 1 night, by road from Bengaluru. At most 6 travellers share one car.");
    expect(get(t, "dates")).toBe("The next open date is 14–15 Jan 2027.");
    expect(get(t, "included")).toBe("Included: 1 night stay; Tolls and parking. Not included: Meals.");
    expect(get(t, "pickup")).toContain("Majestic, MG Road and Silk Board.");
    // Refund rules are shown only on the Policies page, never as a trip-page answer.
    expect(get(t, "cancel")).toBeUndefined();
  });

  it("say so plainly when no date is open, and never offer a full or cancelled date", () => {
    expect(get(trip({}, []), "dates")).toMatch(/^No date is open right now\./);
    expect(get(trip({}, [{ status: "cancelled" }, { seatsRemaining: 0, seatsTaken: 6 }]), "dates")).toMatch(/^No date is open right now\./);
  });

  it("give no answer instead of a contradictory, draft or disputed one", () => {
    expect(inclusionsConflict(["2 lunch"], ["Lunch."])).toBe(true);
    expect(inclusionsConflict(["1lunch .Trip manager"], ["Lunch."])).toBe(true);
    // A list typed as one line, as saved for the Jog Falls and Dandeli trips.
    expect(inclusionsConflict(["1 breakfast. 1 dinner. 1lunch .Trip manager assistance."], ["Lunch. Return journey dinner. Personal expenses."])).toBe(true);
    expect(get(trip({ inclusions: ["Round-trip transportation. 1-night homestay. Dinner lunch .Trip manager."], exclusions: ["Lift ticket (~₹20.50)"] }), "included")).toBe(
      "Included: Round-trip transportation; 1-night homestay; Dinner lunch; Trip manager. Not included: Lift ticket (~₹20.50)."
    );
    expect(inclusionsConflict(["Estate breakfast & lunch"], ["Highway lunches"])).toBe(false);
    expect(get(trip({ inclusions: ["2 lunch"], exclusions: ["Lunch."] }), "included")).toBeUndefined();
    const draft = { ...settings, legalDrafts: { ...settings.legalDrafts, ownerReviewRequired: true } };
    expect(tripAnswers(trip(), draft, NOW).some((a) => a.id === "cancel")).toBe(false);
    expect(get({ ...trip(), itinerary: [{}, {}, {}] as never }, "price")).toMatch(/^From ₹6,599 per seat, by road/);
  });

  it("every line has Kannada", () => {
    const dict = new Map(Object.entries(kn as Record<string, string>));
    const free = { seatsTaken: 0, seatsRemaining: 6 };
    const later = { startDate: "2027-02-04", endDate: "2027-02-05", bookingCutoffAt: "2027-02-02T12:30:00Z" };
    for (const item of [trip({}, [free, later]), { ...trip({}, []), pickupPoints: [] }]) {
      for (const a of tripAnswers(item, settings, NOW)) {
        for (const line of [a.question, ...a.answer]) expect(translateText(line, dict), line).toMatch(/[ಀ-೿]/);
      }
    }
  });
});

describe("the free creator trip is never sold as a ₹0 trip", () => {
  const free = trip({ title: "Creator Special", slug: "creator-special", basePricePaise: 0 }, []);

  it("has no offer, no booking answers and no price in llms.txt", () => {
    expect(tripJsonLd(free, tripPriceInfo(free.trip, free.departures, NOW))).not.toHaveProperty("offers");
    expect(tripAnswers(free, settings, NOW)).toEqual([]);
    const txt = buildLlmsTxt({ baseUrl: "https://x.test", trips: [free, trip()], isDemoFallback: false, settings, now: NOW });
    expect(txt).not.toMatch(/₹0\b/);
    expect(txt).toContain("by application only, not open for booking");
    expect(txt).toContain("## Questions and answers");
    expect(txt).toContain("### Udupi Slow Coast");
    expect(txt).not.toMatch(/\/admin|\/api/);
  });
});

describe("story titles in search", () => {
  it("carry the brand once and fit", () => {
    expect(blogSeoTitle("One Day Trip Packing List")).toEqual({ title: "One Day Trip Packing List", absoluteTitle: false });
    expect(blogSeoTitle("Uttara Kannada Trip Guide & Nearby Places | Sanchari Micro Trips")).toEqual({
      title: "Uttara Kannada Trip Guide & Nearby Places",
      absoluteTitle: false,
    });
    expect(blogSeoTitle("Honnavar Backwater Boating Crackdown (Dec 2026): What Travelers Need to Know").title).toBe("Honnavar Backwater Boating Crackdown (Dec 2026)");
    expect(blogSeoTitle("Karnataka Travel Briefing: Coastal Taxi Strike, Bandipur Night-Ban Update, and Bengaluru Alerts").title).toBe(
      "Karnataka Travel Briefing: Coastal Taxi Strike, Bandipur"
    );
    expect(blogSeoTitle("Why We Built Sanchari Trips: Small-Group Road Trips from Bengaluru").title).toContain("Sanchari Trips: Small-Group");
  });

  it("stories link to the guides of the districts they name", () => {
    expect(guidesNamedIn("Uttara Kannada Trip Guide").map((g) => g.slug)).toEqual(["uttara-kannada"]);
    expect(guidesNamedIn("Kumara Parvatha from Beedahalli Coorg").map((g) => g.slug)).toEqual(["kodagu"]);
    expect(guidesNamedIn("One Day Trip Packing List")).toEqual([]);
  });
});

describe("business details for search and AI", () => {
  it("reads support hours only when they are written clearly", () => {
    expect(supportHoursSpec("Mon–Sun, 9:00 AM – 7:00 PM IST")).toMatchObject({ opens: "09:00", closes: "19:00", dayOfWeek: expect.arrayContaining(["Monday", "Sunday"]) });
    expect(supportHoursSpec("[Owner to verify: e.g., Mon–Sun, 9:00 AM – 7:00 PM IST]")).toBeNull();
    expect(supportHoursSpec("Most days")).toBeNull();
  });

  it("states the address only once the owner has verified it, and never a rating", () => {
    const brand = { ...settings.brandIdentity, isCopyDraft: false, baseCity: "Bengaluru, Karnataka", registeredAddress: "Basaveshwar nagar, Bengaluru office 560079" };
    const live = JSON.stringify(businessJsonLd({ ...settings, brandIdentity: brand }));
    expect(live).toContain('"streetAddress":"Basaveshwar nagar"');
    expect(live).toContain('"postalCode":"560079"');
    expect(live).not.toMatch(/aggregateRating|ratingValue|"review"/);
    expect(JSON.stringify(businessJsonLd({ ...settings, brandIdentity: { ...brand, isCopyDraft: true } }))).not.toContain("postalCode");
  });
});

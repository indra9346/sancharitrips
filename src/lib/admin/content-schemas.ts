import { SEO_DESCRIPTION_MAX, SEO_PAGES_MAX, SEO_PATH, SEO_TITLE_MAX } from "@/lib/seo-settings";
import { DEFAULT_SERVER, isSupabaseOrgUrl } from "@/lib/hosting";
import { DEFAULT_MAINTENANCE, MAINTENANCE_MODES, MAX_MAINTENANCE_MESSAGE, MAX_MAINTENANCE_TITLE } from "@/lib/maintenance";
import { MAX_VOICE_TEXT, SOUND_STYLES } from "@/lib/date-alerts";
import { CARD_SIZES, PAUSE_CHOICES, LAYOUT_FORMATS, LAYOUT_SECTION_KEYS, PHOTO_FITS, PHOTO_FOCUS, PHOTO_SHAPES, type LayoutSection } from "@/lib/card-looks";
import { CARD_COMBOS, CARD_DESIGNS, CARD_ENTERS, CARD_HOVERS, CARD_MODES, CARD_PATTERNS, CARD_STRENGTHS, CARD_WORDS, MAX_MIX, MAX_OWN_COMBOS, isComboId } from "@/lib/card-looks";
import { TRIP_TAGS } from "@/lib/trip-extras";
import { isPageLink } from "@/lib/page-link";
import {
  AMOUNTS,
  BANNER_LAYOUTS,
  CARD_MOTIONS,
  CARD_STYLES,
  CARD_TEXTS,
  EMBLEMS,
  FALLING,
  GARLANDS,
  HEADING_STYLES,
  LINE_SIZES,
  LINE_STYLES,
  MAX_CHIPS,
  MAX_THEMES,
  PAGE_KEYS,
  PATTERNS,
  POPUP_REPEATS,
  STRIP_IDS,
  STRIP_SPEEDS,
  WATERMARK_PLACES,
  WHERE,
  blankTheme,
  isHexColor,
  isMediaLink,
} from "@/lib/festival-theme";
import { GUIDE_EMOTIONS, type GuideEmotion } from "@/lib/assistant/types";
import { isSafeMediaLink } from "@/lib/blog";
import { DEFAULT_DEVELOPER_CREDIT, DEFAULT_DEVELOPER_CREDIT_URL, isHttpsUrl } from "@/lib/developer-credit";
import { ICON_KEYS, JOURNEY_STEP_KEYS, THEME_KEYS, TILE_COLOURS } from "@/lib/home-content";
import { BANNER_PAGES, MAX_TEAM, MAX_TRIP_PHOTOS, MAX_VEHICLE_PHOTOS, isSiteMediaLink, isVideoLink, type BannerPage } from "@/lib/site-media";
import { MAX_TICKER_LINES, MAX_TICKER_TEXT, TICKER_SPEEDS, isTickerLink } from "@/lib/ad-ticker";
import { MAX_WELCOME_NOTE } from "@/lib/customer-accounts";
import { cleanMeasurementId, cleanAdsId, cleanAdsLabel, cleanVerificationCode } from "@/lib/analytics";
import { cleanGoogleReviewUrl } from "@/lib/home-content";
import { z } from "zod";

/** Local file (/media/x.jpg) or an https link. Never http, javascript:, data: or protocol-relative. */
export const mediaUrl = z
  .string()
  .trim()
  .max(600, "Link is too long")
  .refine(
    (v) => (v.startsWith("/") && !v.startsWith("//") && !v.includes("..")) || /^https:\/\/[^\s]+$/i.test(v),
    "Use an https:// link or a site path like /media/photo.jpg"
  );

const optionalHttps = z
  .string()
  .trim()
  .max(600)
  .refine((v) => v === "" || /^https:\/\/[^\s]+$/i.test(v), "Use an https:// link or leave empty");

const lines = (max: number, each: number) =>
  z.array(z.string().trim().min(2, "Each line needs at least 2 characters").max(each)).max(max);

export const slugify = (title: string) =>
  title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

export const videoLinkSchema = z.object({
  label: z.string().trim().min(1, "Give the video a short label").max(60),
  url: z
    .string()
    .trim()
    .max(600)
    .refine((v) => /^https:\/\/[^\s]+$/i.test(v) || /^\/[^/]/.test(v), "Use an https:// link (Instagram, YouTube) or an uploaded video"),
});

export const tripExtrasSchema = z.object({
  trekKm: z.number().min(0.1, "Trek distance: 0.1 km or more").max(200, "Trek distance: at most 200 km").nullable(),
  altitudeM: z.number().int().min(1).max(9000, "Altitude: at most 9,000 m").nullable(),
  tags: z.array(z.enum(TRIP_TAGS)).max(TRIP_TAGS.length).nullable(),
  faqs: z
    .array(z.object({ question: z.string().trim().min(3, "Each question needs at least 3 characters").max(200), answer: z.string().trim().min(2, "Each question needs an answer").max(1500) }))
    .max(20, "At most 20 questions"),
  cancellation: z
    .array(z.object({ label: z.string().trim().min(2, "Each cancellation rule needs “When”").max(120), refundNote: z.string().trim().min(2, "Each cancellation rule needs “Refund”").max(300) }))
    .max(10, "At most 10 cancellation rules"),
});

export const tripSaveSchema = z
  .object({
    id: z.string().guid().optional(),
    title: z.string().trim().min(3, "Title needs at least 3 characters").max(120),
    slug: z
      .string()
      .trim()
      .max(80)
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Web address: lowercase letters, numbers and dashes only")
      .optional()
      .or(z.literal("")),
    destination: z.string().trim().min(2).max(120),
    region: z.string().trim().min(2).max(60),
    tagline: z.string().trim().min(5, "Tagline needs at least 5 characters").max(200),
    summary: z.string().trim().min(10, "Summary needs at least 10 characters").max(2000),
    durationDays: z.number().int().min(1).max(14),
    durationNights: z.number().int().min(0).max(13),
    difficulty: z.enum(["Easy", "Moderate", "Difficult"]),
    vibe: z.string().trim().min(2).max(80),
    basePricePaise: z.number().int().min(0).max(50_000_000, "Seat price must be at most ₹5,00,000"),
    privateGroupPricePaise: z.number().int().min(0).max(300_000_000).nullable(),
    privateDiscountPercent: z.number().int().min(0).max(40),
    /** Optional crossed-out "offer" price. Blank (null) = no crossed-out price. Never charged. */
    offerPricePaise: z.number().int().min(1).max(50_000_000).nullable().optional().default(null),
    /** Full payment only: always saved empty. Still accepted so an Admin tab opened earlier can save. */
    depositPercent: z.number().nullable().optional().transform(() => null),
    balanceDueDaysBefore: z.number().int().min(1).max(60).optional().default(7),
    extras: tripExtrasSchema.optional(),
    pickupCity: z.string().trim().min(2).max(60),
    heroImageUrl: mediaUrl,
    galleryUrls: z.array(mediaUrl).max(12, "At most 12 gallery photos"),
    videoLinks: z.array(videoLinkSchema).max(8, "At most 8 videos"),
    inclusions: lines(25, 200),
    exclusions: lines(25, 200),
    accommodationNotes: z.string().trim().max(1500),
    packingList: lines(25, 120),
    safetyNotes: z.string().trim().max(1500),
    accessibilityNotes: z.string().trim().max(1500),
    isSampleDemo: z.boolean(),
    isPublished: z.boolean(),
    sortOrder: z.number().int().min(0).max(999),
  })
  .superRefine((t, ctx) => {
    if (t.durationNights > t.durationDays) {
      ctx.addIssue({ code: "custom", path: ["durationNights"], message: "Nights cannot be more than days" });
    }
    if (t.privateGroupPricePaise !== null && t.privateGroupPricePaise > t.basePricePaise * 6) {
      ctx.addIssue({
        code: "custom",
        path: ["privateGroupPricePaise"],
        message: "Whole-car price should not be more than 6 × the seat price",
      });
    }
    if (t.offerPricePaise != null && t.offerPricePaise <= t.basePricePaise) {
      ctx.addIssue({
        code: "custom",
        path: ["offerPricePaise"],
        message: "Offer price (crossed out) must be higher than the seat price, or left blank.",
      });
    }
  });

export const pickupSaveSchema = z.object({
  id: z.string().guid().optional(),
  tripId: z.string().guid(),
  name: z.string().trim().min(2).max(120),
  area: z.string().trim().min(2).max(80),
  pickupTimeLabel: z.string().trim().min(2, "e.g. 05:45 AM").max(40),
  mapsUrl: optionalHttps,
  isConfirmed: z.boolean(),
  sortOrder: z.number().int().min(0).max(99),
});

export const itinerarySaveSchema = z.object({
  tripId: z.string().guid(),
  days: z
    .array(
      z.object({
        title: z.string().trim().min(2, "Each day needs a title").max(120),
        description: z.string().trim().max(1500),
        driveTimeEstimate: z.string().trim().max(80),
        travelBufferNotes: z.string().trim().max(300),
        mealsIncluded: z.string().trim().max(120),
      })
    )
    .max(14),
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date");
const isoDateTime = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Use a date and time");

export const departureSaveSchema = z.object({
  id: z.string().guid().optional(),
  tripId: z.string().guid(),
  departureCode: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9-]{2,31}$/, "Code: 3–32 capital letters, numbers or dashes")),
  startDate: isoDate,
  endDate: isoDate,
  maxCapacity: z.number().int().min(1).max(6),
  minOccupancy: z.number().int().min(1).max(6),
  departureType: z.enum(["open_batch", "women_only", "private_charter"]),
  bookingCutoffAt: isoDateTime,
  preferenceDeadlineAt: isoDateTime,
  priceOverridePaise: z.number().int().min(0).max(50_000_000).nullable(),
  /** Optional crossed-out price for this date only (blank = the trip's own offer price). Never charged. */
  offerPricePaise: z.number().int().min(1).max(50_000_000).nullable().optional().default(null),
  /** "Confirmed departure" on the website, set by hand. */
  isConfirmed: z.boolean().optional(),
  isPublished: z.boolean(),
}).superRefine((d, ctx) => {
  if (d.offerPricePaise != null && d.priceOverridePaise != null && d.offerPricePaise <= d.priceOverridePaise) {
    ctx.addIssue({ code: "custom", path: ["offerPricePaise"], message: "Offer price (crossed out) must be higher than this date's price, or left blank." });
  }
});

export const departureStatusSchema = z.object({
  id: z.string().guid(),
  status: z.enum(["cancelled", "completed", "open"]),
  reason: z.string().trim().min(5, "Write a short reason (at least 5 characters)").max(300),
});

export const brandIdentitySchema = z.object({
  brandName: z.string().trim().min(2).max(80),
  headline: z.string().trim().min(5).max(120),
  subheadline: z.string().trim().min(5).max(240),
  baseCity: z.string().trim().min(2).max(80),
  supportHours: z.string().trim().max(120),
  legalEntityName: z.string().trim().max(160),
  registeredAddress: z.string().trim().max(400),
  supportEmail: z.string().trim().max(160),
  whatsappDisplay: z.string().trim().max(40),
  isCopyDraft: z.boolean(),
});

export const bookingPolicySchema = z
  .object({
    maxGroupSize: z.literal(6),
    holdMinutes: z.number().int().min(5, "At least 5 minutes").max(60, "At most 60 minutes"),
    gstIncludedOrNote: z.string().trim().max(200),
    taxRatePercent: z.number().min(0).max(28),
    allowDepositCheckout: z.boolean().transform(() => false),
    depositPercent: z.number().int().min(10).max(90),
    balanceDueDaysBefore: z.number().int().min(1).max(60),
    cancellationSlabs: z
      .array(z.object({ label: z.string().trim().min(3).max(120), refundNote: z.string().trim().min(3).max(300) }))
      .max(8),
    preferenceDecisionHoursBefore: z.number().int().min(12).max(336),
    roomPolicySummary: z.string().trim().max(1500),
    vehiclePolicySummary: z.string().trim().max(1500),
    policyVersion: z.string().trim().min(2).max(60),
  });

export const faqsSchema = z
  .array(
    z.object({
      id: z.string().trim().min(1).max(60),
      question: z.string().trim().min(5, "Question needs at least 5 characters").max(200),
      answer: z.string().trim().min(5, "Answer needs at least 5 characters").max(2000),
    })
  )
  .max(30);

export const legalDraftsSchema = z.object({
  ownerReviewRequired: z.boolean(),
  termsSummary: z.string().trim().max(6000),
  privacySummary: z.string().trim().max(6000),
  refundSummary: z.string().trim().max(6000),
  safetySummary: z.string().trim().max(6000),
});

export const socialLinksSchema = z.object({
  instagramUrl: optionalHttps,
  youtubeUrl: optionalHttps,
  facebookUrl: optionalHttps,
  whatsappNumber: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ""))
    .refine((v) => v === "" || /^91[6-9]\d{9}$/.test(v), "WhatsApp number: 91 followed by the 10-digit mobile number"),
  whatsappChannelUrl: z
    .string()
    .trim()
    .transform((v) => v.replace(/\/+$/, "").replace("://www.whatsapp.com/", "://whatsapp.com/"))
    .refine(
      (v) => v === "" || /^https:\/\/whatsapp\.com\/channel\/[A-Za-z0-9]{10,40}$/.test(v),
      "WhatsApp channel: paste the link that starts with https://whatsapp.com/channel/"
    )
    .default(""),
});

const sectionText = z.object({
  show: z.boolean(),
  eyebrow: z.string().trim().max(80),
  title: z.string().trim().max(140),
  body: z.string().trim().max(600),
});
const homeLink = z
  .string()
  .trim()
  .max(200)
  .refine((v) => v === "" || v.startsWith("/") || v.startsWith("#") || /^https:\/\//.test(v), "Link: a page like /trips, a section like #plan, or https://…");
const homeCard = z.object({
  title: z.string().trim().min(2, "Card title needs at least 2 characters").max(80),
  body: z.string().trim().max(300),
  colour: z.enum(TILE_COLOURS),
  icon: z.enum(ICON_KEYS),
  href: homeLink,
});

export const homePageSchema = z.object({
  kannadaLine: z.string().trim().max(80),
  heroChip: z.string().trim().max(90),
  // Optional so a Home page form opened before these existed still saves (the page then uses the built-in text).
  heroPoints: z.array(z.string().trim().min(2, "Each first-screen fact needs at least 2 characters").max(32, "First-screen facts: at most 32 characters each")).max(4).optional(),
  categoriesSection: sectionText,
  categories: z
    .array(
      z.object({
        id: z
          .string()
          .trim()
          .regex(/^[a-z0-9-]{2,40}$/, "Category short name: small letters, numbers and dashes"),
        name: z.string().trim().min(2, "Category name needs at least 2 characters").max(60),
        description: z.string().trim().max(240),
        theme: z.enum(THEME_KEYS),
        tripSlugs: z.array(z.string().trim().max(120)).max(40),
      })
    )
    .max(12)
    .refine((cats) => new Set(cats.map((c) => c.id)).size === cats.length, "Two categories have the same short name"),
  travellerCards: z.array(homeCard).max(8),
  departuresSection: sectionText,
  beyondSection: sectionText.extend({
    tagline: z.string().trim().max(160),
    buttonLabel: z.string().trim().max(40),
    watermark: z.string().trim().max(40, "Watermark: at most 40 characters"),
    upcomingSteps: z.array(z.enum(JOURNEY_STEP_KEYS)).max(5),
  }),
  beyondCards: z.array(homeCard).max(6),
  compareSection: sectionText.extend({ usLabel: z.string().trim().min(1).max(40), themLabel: z.string().trim().min(1).max(40) }),
  compareRows: z
    .array(z.object({ label: z.string().trim().min(1).max(60), us: z.string().trim().min(1).max(160), them: z.string().trim().min(1).max(160) }))
    .max(10),
  howSection: sectionText,
  howCards: z.array(homeCard).max(8),
  routesSection: sectionText,
  trustSection: sectionText.optional(),
  trustCards: z.array(homeCard).max(6).optional(),
  teamSection: sectionText.optional(),
  vehicleSection: sectionText.optional(),
  journeysSection: sectionText.optional(),
  safetySection: sectionText,
  reviewsSection: sectionText,
  reelsSection: sectionText.optional(),
  googleReviewSection: sectionText
    .extend({
      reviewUrl: z
        .string()
        .trim()
        .max(300)
        .refine((v) => v === "" || cleanGoogleReviewUrl(v) !== "", "Review link: a Google link (https://share.google/… or https://g.page/r/…/review)"),
      buttonLabel: z.string().trim().min(2, "Button text needs at least 2 characters").max(40),
      readReviewsUrl: z
        .string()
        .trim()
        .max(300)
        .refine((v) => v === "" || cleanGoogleReviewUrl(v) !== "", "See-reviews link: a Google link (https://share.google/… or a Google Maps / Search link), or leave empty")
        .default(""),
      readButtonLabel: z.string().trim().max(40).default("See our reviews"),
      showOnTripPages: z.boolean(),
    })
    .optional(),
  planSection: sectionText,
  faqSection: sectionText,
});

/**
 * A picture or video link for the chat guide character: an https link or a site path
 * (/media/guide-wave.mp4). Never http:, javascript:, data:, protocol-relative (//host or /\host),
 * "..", spaces, quotes or angle brackets — the link ends up in src="" and CSS url().
 */
export function isSafeGuideMediaLink(v: string): boolean {
  if (/[\s"'<>\\`]/.test(v) || v.includes("..")) return false;
  if (/^https:\/\/[^/]/i.test(v)) return true;
  return v.startsWith("/") && !v.startsWith("//") && v.length > 1;
}

const guideMediaLink = z
  .string()
  .trim()
  .max(600, "Link is too long")
  .refine((v) => v === "" || isSafeGuideMediaLink(v), "Guide picture/video: use an https:// link or a site path like /media/guide-wave.mp4");

const guideMediaShape: Record<GuideEmotion, z.ZodOptional<typeof guideMediaLink>> = {
  idle: guideMediaLink.optional(),
  wave: guideMediaLink.optional(),
  listening: guideMediaLink.optional(),
  thinking: guideMediaLink.optional(),
  talking: guideMediaLink.optional(),
  happy: guideMediaLink.optional(),
  sorry: guideMediaLink.optional(),
  pointing: guideMediaLink.optional(),
};

/** Website chat guide (Admin → Website text → Chat guide). Matches AssistantSettings in lib/assistant/settings.ts. */
export const assistantSettingsSchema = z.object({
  enabled: z.boolean(),
  guideName: z.string().trim().min(2, "Guide name needs at least 2 characters").max(40, "Guide name: at most 40 characters"),
  guideRole: z.string().trim().max(80, "Line under the name: at most 80 characters"),
  greeting: z.string().trim().min(10, "Greeting needs at least 10 characters").max(400, "Greeting: at most 400 characters"),
  customerCareNumber: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, ""))
    // 91 + 10 digits (mobile, or landline with its STD code without the leading 0). Indian numbers never start with 0 after 91.
    .refine((v) => v === "" || /^91[1-9]\d{9}$/.test(v), "Customer care number: 91 followed by the 10-digit number"),
  customerCareHours: z.string().trim().max(80, "Customer care hours: at most 80 characters"),
  quickQuestions: z
    .array(z.string().trim().min(3, "Each quick question needs at least 3 characters").max(80, "Each quick question: at most 80 characters"))
    .max(8, "At most 8 quick questions"),
  smartAnswers: z.boolean(),
  guideCutout: z.boolean().default(true),
  guideMedia: z
    .object(guideMediaShape)
    .default({})
    .transform((m) => {
      const out: Partial<Record<GuideEmotion, string>> = {};
      for (const e of GUIDE_EMOTIONS) {
        const v = m[e];
        if (v) out[e] = v;
      }
      return out;
    }),
});

/** Owner's Kannada wording: English text → Kannada (Admin → Kannada). */
export const translationsKnSchema = z
  .record(z.string().trim().min(1).max(4000), z.string().max(6000))
  .refine((m) => Object.keys(m).length <= 6000, "Too many translations in one save (at most 6000).")
  .transform((m) => {
    const out: Record<string, string> = {};
    for (const [en, kn] of Object.entries(m)) {
      const key = en.replace(/\s+/g, " ").trim();
      const value = kn.trim();
      if (key && value) out[key] = value;
    }
    return out;
  });

const mediaLink = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === "" || isSafeMediaLink(v), "Use a file from the Media library (or an https:// link).");

/** Where a tap on a banner goes: a page of this site or an https:// link. Empty = the usual. */
const bannerLink = z.string().trim().max(300, "Link is too long").refine((v) => v === "" || isPageLink(v), "Banner link: a page like /trips or an https:// link");

/** Blog / trip stories: a video, a cover photo, or both (Admin → Website → Blog & videos). */
export const blogPostsSchema = z
  .array(
    z
      .object({
      id: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,79}$/, "Post address: lowercase letters, numbers and dashes"),
      title: z.string().trim().min(3, "Each post needs a title (3+ characters)").max(120, "Title: at most 120 characters"),
      excerpt: z.string().trim().max(300, "Short text: at most 300 characters"),
      body: z.string().trim().max(20000, "Story: at most 20,000 characters"),
      videoUrl: mediaLink,
      posterUrl: mediaLink,
      tripSlug: z.string().trim().regex(/^[a-z0-9][a-z0-9-]{0,119}$/).nullable(),
      bannerLink: bannerLink.optional().default(""),
      publishedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
      published: z.boolean(),
    })
      .refine((p) => p.videoUrl !== "" || p.posterUrl !== "", {
        message: "Each post needs a video or a cover photo",
        path: ["posterUrl"],
      }),
  )
  .max(60, "At most 60 posts")
  .refine((list) => new Set(list.map((p) => p.id)).size === list.length, "Two posts have the same address. Change one title.");

const siteLink = z
  .string()
  .trim()
  .max(600, "Link is too long")
  .refine((v) => v === "" || isSiteMediaLink(v), "Use a file uploaded to the Media library");
const siteVideo = siteLink.refine((v) => v === "" || isVideoLink(v), "This needs a video (.mp4 or .webm)");
const sitePicture = siteLink.refine((v) => v === "" || !isVideoLink(v), "This needs a picture, not a video");
const bannerMediaSchema = z.object({ image: sitePicture, mobileImage: sitePicture, video: siteVideo, link: bannerLink.optional().default("") });

export const siteMediaSchema = z.object({
  heroMode: z.enum(["video", "photo"]),
  heroVideo: siteVideo,
  heroMobileVideo: siteVideo,
  heroPoster: sitePicture,
  heroMobilePoster: sitePicture,
  safetyPhoto: sitePicture,
  aboutPhoto: sitePicture,
  banners: z.object(
    Object.fromEntries(BANNER_PAGES.map((p) => [p, bannerMediaSchema])) as Record<BannerPage, typeof bannerMediaSchema>
  ),
  journeyVideo: siteVideo,
  journeyPhoneVideo: siteVideo,
  journeyPoster: sitePicture,
  // Optional so a Pictures & videos form opened before these existed still saves.
  team: z
    .array(
      z.object({
        name: z.string().trim().min(2, "Team member: the name needs at least 2 characters").max(80),
        role: z.string().trim().max(80),
        photo: sitePicture,
      })
    )
    .max(MAX_TEAM, `At most ${MAX_TEAM} team members`)
    .optional(),
  vehiclePhotos: z.array(sitePicture).max(MAX_VEHICLE_PHOTOS).optional(),
  tripPhotos: z.array(sitePicture).max(MAX_TRIP_PHOTOS).optional(),
});

/** Footer "Designed & Developed by" badge: on by default, link must be https (empty = default link). */
export const developerCreditSchema = z.object({
  enabled: z.boolean().default(DEFAULT_DEVELOPER_CREDIT.enabled),
  url: z
    .string()
    .trim()
    .max(600, "Link is too long")
    .default(DEFAULT_DEVELOPER_CREDIT_URL)
    .transform((v) => v || DEFAULT_DEVELOPER_CREDIT_URL)
    .refine(isHttpsUrl, "Credit link: use a full https:// address"),
});

/** Google Analytics 4: a measurement ID ("G-XXXXXXXXXX"), or empty to switch analytics off. */
export const analyticsSettingsSchema = z.object({
  gaMeasurementId: z
    .string()
    .trim()
    .refine((v) => v === "" || cleanMeasurementId(v) !== "", "Measurement ID looks like G-XXXXXXXXXX (from Google Analytics → Admin → Data streams). Leave empty to switch analytics off.")
    .transform((v) => cleanMeasurementId(v)),
  googleSiteVerification: z
    .string()
    .trim()
    .default("")
    .refine((v) => v === "" || cleanVerificationCode(v) !== "", "Paste the code (or the whole <meta …> tag) from Google Search Console → HTML tag.")
    .transform((v) => cleanVerificationCode(v)),
  bingSiteVerification: z
    .string()
    .trim()
    .default("")
    .refine((v) => v === "" || cleanVerificationCode(v) !== "", "Paste the code (or the whole <meta …> tag) from Bing Webmaster Tools → HTML Meta Tag.")
    .transform((v) => cleanVerificationCode(v)),
  googleAdsId: z
    .string()
    .trim()
    .default("")
    .refine((v) => v === "" || cleanAdsId(v) !== "", "A Google Ads tag ID looks like AW-123456789 (Google Ads → Goals → Conversions → your action → Tag setup).")
    .transform((v) => cleanAdsId(v)),
  googleAdsPurchaseLabel: z
    .string()
    .trim()
    .default("")
    .refine((v) => v === "" || cleanAdsLabel(v) !== "", "Paste the conversion label, or the whole send_to value (AW-123456789/AbC-D_efG).")
    .transform((v) => cleanAdsLabel(v)),
});

/** The moving advertisement strip above the menu: on/off, speed and the owner's own lines. */
export const adTickerSchema = z.object({
  enabled: z.boolean(),
  speed: z.enum(TICKER_SPEEDS),
  lines: z
    .array(
      z.object({
        text: z.string().trim().min(2, "Each line needs at least 2 characters").max(MAX_TICKER_TEXT, `Keep each line under ${MAX_TICKER_TEXT} characters`),
        href: z.string().trim().max(500).refine(isTickerLink, "Link: a page on this site (starts with /) or an https:// link, or leave it empty"),
      })
    )
    .max(MAX_TICKER_LINES, `At most ${MAX_TICKER_LINES} lines`),
});

const cardComboId = z.string().refine(isComboId, "Pick a colour pair from the list");
const cardLookSchema = z.object({
  mode: z.enum(CARD_MODES),
  colours: z.array(cardComboId).min(1, "Pick at least one colour pair").max(MAX_MIX),
  one: cardComboId,
  design: z.enum(["mix", ...CARD_DESIGNS]),
  pattern: z.enum(["own", "none", ...CARD_PATTERNS]),
  words: z.enum(CARD_WORDS),
  hover: z.enum(CARD_HOVERS),
  enter: z.enum(CARD_ENTERS),
});
export const cardLooksSchema = z
  .object({
    enabled: z.boolean(),
    strength: z.enum(CARD_STRENGTHS),
    festival: z.enum(["keep", "theme"]),
    rows: z.object({ auto: z.boolean(), speed: z.enum(["slow", "normal", "fast"]), pause: z.number().refine((v) => (PAUSE_CHOICES as readonly number[]).includes(v), "Pick a time from the list"), glide: z.enum(["quick", "smooth", "gentle"]) }),
    layouts: z.record(
      z.enum(LAYOUT_SECTION_KEYS as [LayoutSection, ...LayoutSection[]]),
      z.object({
        format: z.enum(LAYOUT_FORMATS),
        phoneCols: z.union([z.literal(1), z.literal(2)]),
        desktopCols: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
        size: z.enum(CARD_SIZES),
        shape: z.enum(Object.keys(PHOTO_SHAPES) as [keyof typeof PHOTO_SHAPES]),
        fit: z.enum(PHOTO_FITS),
        focus: z.enum(Object.keys(PHOTO_FOCUS) as [keyof typeof PHOTO_FOCUS]),
        zoom: z.boolean(),
        video: z.boolean(),
        button: z.boolean(),
        slides: z.boolean(),
        auto: z.boolean().default(false),
        pause: z.number().refine((v) => v === 0 || (PAUSE_CHOICES as readonly number[]).includes(v), "Pick a time from the list"),
      })
    ),
    tags: z.object({ show: z.boolean(), swing: z.boolean() }),
    motion: z.object({ sections: z.enum(["mixed", "rise", "slide", "zoom", "off"]), pages: z.boolean(), loadingBar: z.boolean() }),
    banners: z.object({ fit: z.enum(PHOTO_FITS), focus: z.enum(Object.keys(PHOTO_FOCUS) as [keyof typeof PHOTO_FOCUS]), motion: z.boolean(), dim: z.number().int().min(0).max(70) }),
    own: z
      .array(
        z.object({
          id: cardComboId,
          name: z.string().trim().min(2, "Give your colour pair a name").max(40),
          a: z.string().refine(isHexColor, "Pick a colour"),
          b: z.string().refine(isHexColor, "Pick a colour"),
          pattern: z.enum(CARD_PATTERNS),
        })
      )
      .max(MAX_OWN_COMBOS, `At most ${MAX_OWN_COMBOS} colour pairs of your own`),
    types: z.object({ trip: cardLookSchema, date: cardLookSchema, category: cardLookSchema, info: cardLookSchema, place: cardLookSchema, story: cardLookSchema, day: cardLookSchema, review: cardLookSchema }),
  })
  .superRefine((v, ctx) => {
    const known = new Set([...CARD_COMBOS, ...v.own].map((c) => c.id));
    if (Object.values(v.types).some((t) => !known.has(t.one) || t.colours.some((c) => !known.has(c)))) ctx.addIssue({ code: "custom", message: "A colour pair in use was removed. Pick another one.", path: ["types"] });
  });

const festivalMediaLink = z.string().trim().max(600).refine(isMediaLink, "Pictures and videos: pick a file from the media library, or use an https:// link");
const festivalHref = z.string().trim().max(500).refine(isTickerLink, "Link: a page on this site (starts with /) or an https:// link");
const festivalColor = z.string().refine(isHexColor, "Pick a colour");
const festivalRatio = z.number().min(0.1).max(20).nullable().optional().default(null);
const festivalMedia = z.object({
  url: festivalMediaLink,
  phoneUrl: festivalMediaLink,
  posterUrl: festivalMediaLink,
  alt: z.string().trim().max(160, "Picture description: at most 160 characters"),
  ratio: festivalRatio,
  phoneRatio: festivalRatio,
});
const festivalWhen = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Use a date and time").nullable();

/** One festival or event theme (Admin → Festival themes). */
export const festivalThemeSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{1,40}$/),
    name: z.string().trim().min(2, "Give the theme a name").max(60, "Theme name: at most 60 characters"),
    enabled: z.boolean(),
    startsAt: festivalWhen,
    endsAt: festivalWhen,
    colors: z.object({ from: festivalColor, to: festivalColor, accent: festivalColor }),
    emblem: z.enum(EMBLEMS),
    emblemUrl: festivalMediaLink,
    pages: z.array(z.enum(PAGE_KEYS)).max(PAGE_KEYS.length),
    topbar: z
      .object({
        show: z.boolean(),
        strip: z.enum([...STRIP_IDS, "custom"]),
        url: festivalMediaLink,
        phoneUrl: festivalMediaLink,
        posterUrl: festivalMediaLink,
        speed: z.enum(STRIP_SPEEDS),
        dim: z.number().int().min(0).max(70),
        plate: z.number().int().min(60).max(100),
        text: z.string().trim().max(120, "Top bar words: at most 120 characters"),
        textStyle: z.enum(LINE_STYLES),
        textSize: z.enum(LINE_SIZES),
        textMoves: z.boolean(),
        textUrl: festivalHref,
        phones: z.boolean(),
        where: z.enum(WHERE),
      })
      .default(blankTheme().topbar),
    style: z.object({
      cards: z.enum(CARD_STYLES),
      cardText: z.enum(CARD_TEXTS).default("none"),
      cardMotion: z.enum(CARD_MOTIONS).default("none"),
      pattern: z.enum(PATTERNS).default("none"),
      patternStrength: z.number().int().min(3).max(30).default(10),
      headings: z.enum(HEADING_STYLES),
      headerLine: z.boolean(),
      footerLine: z.boolean(),
      pageTint: z.boolean(),
      buttons: z.boolean(),
      where: z.enum(WHERE),
    }),
    decor: z.object({
      garland: z.enum(GARLANDS),
      garlandUrl: festivalMediaLink,
      falling: z.enum(FALLING),
      fallingUrl: festivalMediaLink,
      amount: z.enum(AMOUNTS),
      seconds: z.number().int().min(0).max(600),
      phones: z.boolean(),
      where: z.enum(WHERE),
    }),
    banner: z.object({
      show: z.boolean(),
      layout: z.enum(BANNER_LAYOUTS),
      media: festivalMedia,
      badge: z.string().trim().max(40, "Banner tag: at most 40 characters"),
      title: z.string().trim().max(90, "Banner heading: at most 90 characters"),
      text: z.string().trim().max(260, "Banner text: at most 260 characters"),
      buttonLabel: z.string().trim().max(30, "Banner button: at most 30 characters"),
      buttonUrl: festivalHref,
      where: z.enum(WHERE),
    }),
    popup: z.object({
      show: z.boolean(),
      media: festivalMedia,
      badge: z.string().trim().max(40, "Pop-up tag: at most 40 characters"),
      title: z.string().trim().max(90, "Pop-up heading: at most 90 characters"),
      text: z.string().trim().max(260, "Pop-up text: at most 260 characters"),
      form: z.boolean(),
      chipsLabel: z.string().trim().max(60, "Question above the choices: at most 60 characters"),
      chips: z.array(z.string().trim().min(1).max(40, "Each choice: at most 40 characters")).max(MAX_CHIPS, `At most ${MAX_CHIPS} choices`),
      askPeople: z.boolean(),
      askDates: z.boolean(),
      buttonLabel: z.string().trim().min(2, "Write the pop-up button").max(30, "Pop-up button: at most 30 characters"),
      buttonUrl: festivalHref,
      thanksTitle: z.string().trim().min(2, "Write the thank-you heading").max(90),
      thanksText: z.string().trim().max(200),
      whatsapp: z.boolean(),
      whatsappLabel: z.string().trim().max(50),
      whatsappMessage: z.string().trim().max(200),
      linkLabel: z.string().trim().max(40),
      linkUrl: festivalHref,
      laterLabel: z.string().trim().min(2, "Write the close button, for example “Not now”").max(30),
      delaySeconds: z.number().int().min(1).max(120),
      repeat: z.enum(POPUP_REPEATS),
      where: z.enum(WHERE),
    }),
    watermark: z.object({
      show: z.boolean(),
      url: festivalMediaLink,
      place: z.enum(WATERMARK_PLACES),
      opacity: z.number().int().min(2).max(30),
      size: z.number().int().min(10).max(90),
      phones: z.boolean(),
      where: z.enum(WHERE),
    }),
  })
  .superRefine((t, ctx) => {
    const issue = (path: string[], message: string) => ctx.addIssue({ code: "custom", path, message: `${t.name}: ${message}` });
    if (t.startsAt && t.endsAt && Date.parse(t.endsAt) <= Date.parse(t.startsAt)) issue(["endsAt"], "the end must be after the start.");
    if (t.topbar.show && t.topbar.strip === "custom" && !t.topbar.url) issue(["topbar", "url"], "the top bar needs a video or picture, or pick a ready-made one.");
    if (t.banner.show && !t.banner.title && !t.banner.media.url) issue(["banner", "title"], "the banner needs a heading or a picture.");
    if (t.popup.show && !t.popup.title) issue(["popup", "title"], "the pop-up needs a heading.");
  });

export const festivalSettingsSchema = z.object({
  enabled: z.boolean(),
  themes: z
    .array(festivalThemeSchema)
    .max(MAX_THEMES, `At most ${MAX_THEMES} themes`)
    .refine((all) => new Set(all.map((t) => t.id)).size === all.length, "Two themes share the same id. Remove one and add it again."),
});

export const customerAccountsSchema = z
  .object({
    enabled: z.boolean(),
    allowPhone: z.boolean(),
    allowEmail: z.boolean(),
    openAfterBooking: z.boolean(),
    showClosed: z.boolean(),
    allowChangeRequests: z.boolean(),
    welcomeNote: z.string().trim().max(MAX_WELCOME_NOTE, `At most ${MAX_WELCOME_NOTE} characters`),
    dateAlerts: z.boolean(),
    alertSound: z.boolean(),
    soundStyle: z.enum(SOUND_STYLES),
    alertVoice: z.boolean(),
    voiceEn: z.string().trim().min(5, "Write the spoken message").max(MAX_VOICE_TEXT, `At most ${MAX_VOICE_TEXT} characters`),
    voiceKn: z.string().trim().min(5, "Write the spoken message in Kannada").max(MAX_VOICE_TEXT, `At most ${MAX_VOICE_TEXT} characters`),
    visitorControls: z.boolean(),
  })
  .refine((v) => !v.enabled || v.allowPhone || v.allowEmail, {
    path: ["allowPhone"],
    message: "Keep phone or email sign-in on, or customers cannot open their account",
  });

export const settingsSaveSchema = z.discriminatedUnion("key", [
  z.object({ key: z.literal("brand_identity"), value: brandIdentitySchema }),
  z.object({ key: z.literal("booking_policy"), value: bookingPolicySchema }),
  z.object({ key: z.literal("faqs"), value: faqsSchema }),
  z.object({ key: z.literal("legal_drafts"), value: legalDraftsSchema }),
  z.object({ key: z.literal("social_links"), value: socialLinksSchema }),
  z.object({ key: z.literal("home_page"), value: homePageSchema }),
  z.object({ key: z.literal("assistant"), value: assistantSettingsSchema }),
  z.object({ key: z.literal("translations_kn"), value: translationsKnSchema }),
  z.object({ key: z.literal("blog_posts"), value: blogPostsSchema }),
  z.object({ key: z.literal("site_media"), value: siteMediaSchema }),
  z.object({ key: z.literal("developer_credit"), value: developerCreditSchema }),
  z.object({ key: z.literal("analytics"), value: analyticsSettingsSchema }),
  z.object({
    key: z.literal("seo"),
    value: z.object({
      pages: z
        .record(z.string().regex(SEO_PATH, "Page address looks wrong"), z.object({ title: z.string().trim().max(SEO_TITLE_MAX), description: z.string().trim().max(SEO_DESCRIPTION_MAX) }))
        .refine((p) => Object.keys(p).length <= SEO_PAGES_MAX, "Too many pages"),
    }),
  }),
  z.object({ key: z.literal("ad_ticker"), value: adTickerSchema }),
  z.object({ key: z.literal("festival_themes"), value: festivalSettingsSchema }),
  z.object({ key: z.literal("card_looks"), value: cardLooksSchema }),
  z.object({ key: z.literal("customer_accounts"), value: customerAccountsSchema }),
  z.object({
    key: z.literal("hosting"),
    value: z.object({
      plan: z.enum(["free", "pro"]),
      renewDay: z.number().int().min(0).max(28),
      egressGb: z.number().min(0).max(100_000),
      databaseMb: z.number().min(0).max(1_000_000),
      storageGb: z.number().min(0).max(100_000),
      checkedOn: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
      orgUrl: z.string().refine(isSupabaseOrgUrl, "Paste your Supabase organisation link, like https://supabase.com/dashboard/org/abc123"),
      backupAuto: z.boolean().default(true),
      maintenance: z
        .object({
          mode: z.enum(MAINTENANCE_MODES),
          title: z.string().trim().min(1, "Write a heading for the maintenance notice").max(MAX_MAINTENANCE_TITLE),
          message: z.string().trim().min(1, "Write a message for the maintenance notice").max(MAX_MAINTENANCE_MESSAGE),
          backBy: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
          pauseBooking: z.boolean(),
        })
        .default(DEFAULT_MAINTENANCE),
      server: z
        .object({
          freePlanEnds: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick the day the AWS free plan ends"),
          creditUsd: z.number().min(0).max(100_000),
          monthlyUsd: z.number().min(0).max(10_000),
          paidPlan: z.boolean(),
          domainRenews: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
          domainAutoRenew: z.boolean(),
        })
        .default(DEFAULT_SERVER),
    }),
  }),
]);

export const reviewSaveSchema = z
  .object({
    id: z.string().guid().optional(),
    tripId: z.string().guid().nullable(),
    authorName: z.string().trim().min(2).max(80),
    departureLabel: z.string().trim().max(80).nullable(),
    rating: z.number().int().min(1).max(5),
    quote: z.string().trim().min(10, "Review text needs at least 10 characters").max(800),
    isVerifiedAuthentic: z.boolean(),
    isPublished: z.boolean(),
  })
  .refine((r) => !r.isPublished || r.isVerifiedAuthentic, {
    path: ["isPublished"],
    message: "Only reviews you have verified as real can be published",
  });

const idOnly = z.object({ id: z.string().guid() });

export const contentActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("trip.save"), data: tripSaveSchema }),
  z.object({ action: z.literal("trip.delete"), data: idOnly }),
  z.object({ action: z.literal("itinerary.save"), data: itinerarySaveSchema }),
  z.object({ action: z.literal("pickup.save"), data: pickupSaveSchema }),
  z.object({ action: z.literal("pickup.delete"), data: idOnly }),
  z.object({ action: z.literal("departure.save"), data: departureSaveSchema }),
  z.object({ action: z.literal("departure.publish"), data: z.object({ ids: z.array(z.string().guid()).min(1).max(200), isPublished: z.boolean() }) }),
  z.object({ action: z.literal("departure.confirm"), data: z.object({ id: z.string().guid(), isConfirmed: z.boolean() }) }),
  z.object({ action: z.literal("departure.status"), data: departureStatusSchema }),
  z.object({ action: z.literal("departure.delete"), data: idOnly }),
  z.object({ action: z.literal("settings.save"), data: settingsSaveSchema }),
  z.object({ action: z.literal("review.save"), data: reviewSaveSchema }),
  z.object({ action: z.literal("review.delete"), data: idOnly }),
]);

export type ContentAction = z.infer<typeof contentActionSchema>;
export type TripSaveInput = z.infer<typeof tripSaveSchema>;
export type DepartureSaveInput = z.infer<typeof departureSaveSchema>;
export type PickupSaveInput = z.infer<typeof pickupSaveSchema>;
export type ItinerarySaveInput = z.infer<typeof itinerarySaveSchema>;
export type ReviewSaveInput = z.infer<typeof reviewSaveSchema>;

/** First validation message, prefixed with the field path so the admin knows what to fix. */
export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "Please check the form.";
  const field = issue.path.filter((p) => p !== "data" && p !== "value").join(" → ");
  return field ? `${field}: ${issue.message}` : issue.message;
}

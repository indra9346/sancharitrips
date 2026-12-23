import type { Backup } from "@/lib/data/backup";
import { mergeFestivalSettings } from "@/lib/festival-theme";
import type { SiteSettings, TripWithDetails } from "@/lib/types";
import recovered from "./recovered.json";

/**
 * Last-resort copy, used only when Supabase AND the automatic backup (lib/data/backup.ts) both
 * have nothing. The 31 real trips (dates, prices, day plans, pick-ups) and the public settings
 * were read back on 23 Dec 2026 from the site's own live pages, after Supabase's free limit
 * stopped it before the first automatic backup. Public data only; photos are in public/recovered.
 * Once the automatic backup has saved once, this copy is never used again.
 */
const copy = recovered as unknown as {
  savedAt: string;
  trips: TripWithDetails[];
  settings: Pick<SiteSettings, "bookingPolicy" | "tripExtras" | "confirmedDepartures"> & { whatsappNumber: string; festivalThemes: unknown; assistant: Partial<SiteSettings["assistant"]> };
};

/** The owner's own policy wording is only in the database: say so, never show a draft as policy. */
const WORDING_BACK_SOON = "The full text is shown here again as soon as our upgrade is finished. Until then, ask us on WhatsApp for a copy before you book.";

export function recoveredTrips(): Backup<TripWithDetails[]> {
  return { savedAt: copy.savedAt, data: copy.trips };
}

export function recoveredSettings(base: SiteSettings): Backup<SiteSettings> {
  const s = copy.settings;
  return {
    savedAt: copy.savedAt,
    data: {
      ...base,
      brandIdentity: { ...base.brandIdentity, supportEmail: "sancharitripsofficial@gmail.com", whatsappDisplay: "+91 78924 42121", registeredAddress: "Bengaluru, Karnataka", supportHours: s.assistant.customerCareHours ?? "", isCopyDraft: false },
      bookingPolicy: { ...s.bookingPolicy, allowDepositCheckout: false },
      socialLinks: {
        ...base.socialLinks,
        instagramUrl: "https://www.instagram.com/sancharitrips",
        youtubeUrl: "https://youtube.com/@sancharitrips",
        whatsappNumber: s.whatsappNumber,
        whatsappChannelUrl: "https://whatsapp.com/channel/0029VbDtoO43LdQc1QguM43e",
      },
      assistant: { ...base.assistant, ...s.assistant },
      tripExtras: s.tripExtras,
      confirmedDepartures: s.confirmedDepartures,
      festivalThemes: mergeFestivalSettings({ ...base.festivalThemes, themes: s.festivalThemes }),
      faqs: base.faqs.map((f) =>
        f.id === "faq-pickup" ? { ...f, answer: "Pickup points are listed on each trip page. The exact time is shared on WhatsApp the day before the trip." } : f
      ),
      legalDrafts: {
        ownerReviewRequired: false,
        termsSummary: WORDING_BACK_SOON,
        privacySummary: WORDING_BACK_SOON,
        refundSummary: "Your refund depends on when you cancel, as listed below. Message us on WhatsApp to cancel or change a booking.",
        safetySummary: WORDING_BACK_SOON,
      },
    },
  };
}

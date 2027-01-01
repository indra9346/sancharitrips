import type { Metadata } from "next";
import { GoogleAnalytics } from "@/components/analytics/GoogleAnalytics";
import { cleanVerificationCode, mergeAnalyticsSettings } from "@/lib/analytics";
import { LazyChatAssistant } from "@/components/assistant/LazyChatAssistant";
import { FestivalBanner } from "@/components/festival/FestivalBanner";
import { FestivalLine } from "@/components/festival/FestivalStrip";
import { LazyFestival } from "@/components/festival/LazyFestival";
import { MobileBar } from "@/components/MobileBar";
import { EARLY_LANG_SCRIPT, LanguageProvider } from "@/components/i18n/LanguageProvider";
import type { ChatAssistantConfig } from "@/components/assistant/chat-config";
import { BookingPauseProvider } from "@/components/maintenance/BookingPause";
import { MaintenanceNotice } from "@/components/maintenance/MaintenanceNotice";
import { IntroReveal, INTRO_SCRIPT } from "@/components/motion/IntroReveal";
import { NavProgress } from "@/components/motion/NavProgress";
import { ScrollReveal } from "@/components/motion/ScrollReveal";
import { PromoPopup } from "@/components/promo/PromoPopup";
import { PromoTopBar } from "@/components/promo/PromoTopBar";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";
import { displayPhone, mergeAssistantSettings } from "@/lib/assistant/settings";
import { forPlacement, getLivePromotions, getPopupChoice } from "@/lib/data/promotions";
import { getSiteSettings } from "@/lib/data/repository";
import { bannerCss, cardLooksCss } from "@/lib/card-looks";
import { festivalForPage } from "@/lib/festival-theme";
import { backLine, maintenanceState } from "@/lib/maintenance";
import { buildClickToWhatsAppUrl } from "@/lib/messaging/provider";

/**
 * Search-engine ownership tags (Admin → Website text → Analytics, or the GOOGLE_SITE_VERIFICATION /
 * BING_SITE_VERIFICATION environment variables). Only on store pages, never on the admin panel.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { settings } = await getSiteSettings();
  const a = mergeAnalyticsSettings(settings.analytics);
  const google = a.googleSiteVerification || cleanVerificationCode(process.env.GOOGLE_SITE_VERIFICATION);
  const bing = a.bingSiteVerification || cleanVerificationCode(process.env.BING_SITE_VERIFICATION);
  // Let Google show a large picture, full-length text and video previews of our pages in results,
  // Discover and AI answers. Private pages set their own noindex, which replaces this.
  const robots: Metadata["robots"] = { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 };
  if (!google && !bing) return { robots };
  return { robots, verification: { ...(google ? { google } : {}), ...(bing ? { other: { "msvalidate.01": bing } } : {}) } };
}

// Offers can start/end on a schedule: every store page is rebuilt at least every 5 minutes (and at
// once after bookings / admin edits). Not more often: each rebuild is a paid write on the host.
export const revalidate = 3600; // edits/bookings refresh pages on demand (refreshStorefront); this is only a safety net

/** Customer-facing storefront chrome. The admin panel never uses this layout or links. */
/**
 * While the page opens, looping effects (glows, sheens, sways) hold still so the phone spends its
 * first seconds drawing the page, not redrawing effects. They start once the page has loaded and
 * the phone is idle (at most ~9 s in). The CSS rules are the "boot-hold" blocks in the stylesheets.
 */
const BOOT_SCRIPT = `(function(){var d=document.documentElement;d.setAttribute("data-boot","");var off=function(){d.removeAttribute("data-boot")};var go=function(){setTimeout(function(){(window.requestIdleCallback||function(f){setTimeout(f,1)})(off,{timeout:2000})},1200)};if(document.readyState==="complete")go();else addEventListener("load",go,{once:true});setTimeout(off,9000)})();`;

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const [{ isDemoFallback, settings, fromBackup }, promotions, popupChoice] = await Promise.all([getSiteSettings(), getLivePromotions(), getPopupChoice()]);
  // The offer the owner picked to pop up (Admin → Offers & ads), only while that offer is live.
  // With a pick, only that offer pops up; without one the pop-up is automatic (newest first).
  const pickedOffer = popupChoice ? promotions.find((p) => p.id === popupChoice.promotionId) : undefined;
  const pickedPopup = pickedOffer && popupChoice ? { promo: pickedOffer, since: popupChoice.since } : null;
  const message = "Hi Sanchari team, I have a question about an upcoming trip.";
  // Number set in Admin → Text & policies → Social & WhatsApp wins over the env fallback.
  const whatsappLink = (text: string) =>
    settings.socialLinks.whatsappNumber ? `https://wa.me/${settings.socialLinks.whatsappNumber}?text=${encodeURIComponent(text)}` : buildClickToWhatsAppUrl(text);
  const whatsappUrl = whatsappLink(message);

  // Festival theme (Admin → Festival themes): only the live one, or one starting within a day.
  const festival = festivalForPage(settings.festivalThemes);

  // Maintenance notice (lib/maintenance.ts): by itself while Supabase is not answering, or by hand.
  const notice = settings.hosting.maintenance;
  const maintenance = maintenanceState(notice, Boolean(fromBackup));

  // Chat guide (Admin → Website text → Chat guide). Only public, display-ready fields go to the browser.
  const assistant = mergeAssistantSettings((settings as { assistant?: unknown }).assistant);
  const chatConfig: ChatAssistantConfig | null = assistant.enabled
    ? {
        guideName: assistant.guideName,
        guideRole: assistant.guideRole,
        greeting: assistant.greeting,
        quickQuestions: assistant.quickQuestions,
        careNumber: assistant.customerCareNumber,
        careDisplay: displayPhone(assistant.customerCareNumber),
        careHours: assistant.customerCareHours,
        whatsappUrl: whatsappUrl ?? null,
        guideMedia: assistant.guideMedia,
        guideCutout: assistant.guideCutout,
      }
    : null;

  // Card designs (Admin → Card designs): plain CSS made from the saved choices.
  const cardCss = cardLooksCss(settings.cardLooks) + bannerCss(settings.cardLooks.banners);

  return (
    <LanguageProvider>
    <BookingPauseProvider paused={maintenance.paused} whatsappUrl={whatsappUrl ?? null}>
    <div className="store-shell flex min-h-screen flex-col" data-tags={settings.cardLooks.tags.show ? undefined : "off"} data-tag-swing={settings.cardLooks.tags.swing ? undefined : "off"} data-motion={settings.cardLooks.motion.sections} data-pages={settings.cardLooks.motion.pages ? undefined : "still"}>
      {/* Kannada visitors: mark the page before it paints, so English never flashes. */}
      <script dangerouslySetInnerHTML={{ __html: EARLY_LANG_SCRIPT }} />
      <IntroReveal />
      {/* Decides before the first paint whether the opening logo plays (once per visit). */}
      <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
      <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
      {cardCss && <style dangerouslySetInnerHTML={{ __html: cardCss }} />}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-forest-900 focus:px-4 focus:py-2 focus:text-cream-50"
      >
        Skip to main content
      </a>
      {settings.cardLooks.motion.loadingBar && <NavProgress />}
      <ScrollReveal mode={settings.cardLooks.motion.sections} />
      <PromoTopBar promotions={forPlacement(promotions, "top_bar")} ticker={settings.adTicker} />
      <SiteHeader isDemoMode={isDemoFallback} festival={festival} />
      {maintenance.show ? (
        <MaintenanceNotice title={notice.title} message={notice.message} back={backLine(notice.backBy)} paused={maintenance.paused} whatsappUrl={maintenance.paused ? whatsappLink("Hi Sanchari team, I would like to book a trip.") ?? null : whatsappUrl ?? null} />
      ) : (
        // Notice switched off in Admin while Supabase is not answering: say why booking is closed.
        maintenance.paused && (
          <p role="status" className="bg-[#fff3df] px-4 py-2 text-center text-sm font-semibold text-[#8a4a00]">
            Online booking is paused for a short while. Trips and dates are shown as last updated; to book, please{" "}
            {whatsappUrl ? (
              <a href={whatsappUrl} className="underline underline-offset-2">
                message us on WhatsApp
              </a>
            ) : (
              "message us on WhatsApp"
            )}
            .
          </p>
        )
      )}
      {festival.themes.length > 0 && <FestivalLine {...festival} />}
      {/* Festival lights and garlands hang here; takes no room of its own. */}
      <div id="festival-garland" className="relative z-30 h-0" />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      {festival.themes.length > 0 && <FestivalBanner {...festival} place="page" />}
      <SiteFooter social={settings.socialLinks} brand={settings.brandIdentity} />
      {/* One floating chat entry: Sandy (with its own WhatsApp button); the WhatsApp bubble only when Sandy is off. */}
      {whatsappUrl && !chatConfig && <WhatsAppFloat href={whatsappUrl} />}
      {chatConfig && <LazyChatAssistant config={chatConfig} />}
      {/* Phones and tablets: Explore, WhatsApp and My Booking at the bottom of every page. */}
      <MobileBar whatsappUrl={whatsappUrl ?? null} />
      {/* Booking-funnel events for Google Analytics 4, only when the owner has set a measurement ID. */}
      <GoogleAnalytics
        measurementId={settings.analytics.gaMeasurementId}
        adsId={mergeAnalyticsSettings(settings.analytics).googleAdsId}
        adsPurchaseLabel={mergeAnalyticsSettings(settings.analytics).googleAdsPurchaseLabel}
      />
      {festival.themes.length > 0 && (
        <LazyFestival {...festival} themes={maintenance.paused ? festival.themes.map((t) => ({ ...t, popup: { ...t.popup, show: false } })) : festival.themes} whatsapp={Object.fromEntries(festival.themes.map((t) => [t.id, whatsappLink(t.popup.whatsappMessage || message) ?? null]))} />
      )}
      {!maintenance.paused && <PromoPopup promotions={forPlacement(promotions, "popup")} picked={pickedPopup} />}
    </div>
    </BookingPauseProvider>
    </LanguageProvider>
  );
}

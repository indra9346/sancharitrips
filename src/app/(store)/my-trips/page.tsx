import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageBanner3D } from "@/components/banners/PageBanner3D";
import { AstryxShell } from "@/components/AstryxShell";
import { MyTripsBackdrop } from "@/components/MyTripsBackdrop";
import { MyTripsClient } from "@/components/MyTripsClient";
import { PageCanvas } from "@/components/PageCanvas";
import { getSiteSettings } from "@/lib/data/repository";
import { PAGE_SEO, pageMetadata } from "@/lib/seo";
import { customBanner, type BannerMedia } from "@/lib/site-media";

// Private page: never in search (meta here + X-Robots-Tag from middleware), not in the sitemap.
export const metadata: Metadata = {
  ...pageMetadata({ ...PAGE_SEO.myTrips, noindex: true }),
  robots: { index: false, follow: false },
};

const DRIVE_FILM: BannerMedia = {
  image: "/media/my-trips/ghats-drive.jpg",
  mobileImage: "",
  video: "/media/my-trips/ghats-drive.mp4",
  link: "",
};

export default async function MyTripsPage({ searchParams }: { searchParams: Promise<{ booked?: string | string[] }> }) {
  const [{ settings }, params] = await Promise.all([getSiteSettings(), searchParams]);
  const accounts = settings.customerAccounts;
  if (!accounts.enabled) redirect("/booking-lookup");
  const booked = typeof params.booked === "string" && /^[A-Za-z0-9-]{5,40}$/.test(params.booked) ? params.booked.toUpperCase() : null;

  return (
    <>
      <PageCanvas theme="booking" />
      <MyTripsBackdrop />
      <PageBanner3D
        scene="booking"
        width="4xl"
        eyebrow="Your account"
        title="My Trips"
        subtitle="Every trip you have booked with us, with its payments, travellers and status."
        // The owner's own booking banner wins; otherwise the Western Ghats drive film.
        custom={customBanner(settings.siteMedia, "booking") ?? DRIVE_FILM}
      />
      {/* A turning ticket may never widen the page on a phone. */}
      <div className="overflow-x-clip"><div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <AstryxShell>
          <MyTripsClient
            booked={booked}
            allowPhone={accounts.allowPhone}
            allowEmail={accounts.allowEmail}
            welcomeNote={accounts.welcomeNote}
            whatsappNumber={settings.socialLinks.whatsappNumber}
            alertSettings={{
              sound: accounts.alertSound,
              voice: accounts.alertVoice,
              soundStyle: accounts.soundStyle,
              voiceEn: accounts.voiceEn,
              voiceKn: accounts.voiceKn,
              visitorControls: accounts.visitorControls,
            }}
          />
        </AstryxShell>
      </div></div>
    </>
  );
}

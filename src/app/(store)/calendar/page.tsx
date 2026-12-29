import type { Metadata } from "next";
import { PageBanner } from "@/components/banners/PageBanner";
import { EnquiryForm } from "@/components/EnquiryForm";
import { TripsCatalogClient } from "@/components/TripsCatalogClient";
import { seoMetadata } from "@/lib/page-seo";
import { rowTiming } from "@/lib/card-looks";
import { getPublishedTripsWithDetails, getSiteSettings } from "@/lib/data/repository";
import { jsonLdText, pageBreadcrumb } from "@/lib/seo";

// Same data and refresh rhythm as /trips: rebuilt at most every 5 minutes and right after bookings
// or Admin edits, so seats and prices here always match the trip list.
export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  return seoMetadata({
    title: "Trip Calendar: Road Trips from Bangalore",
    description: "All open dates of Sanchari Trips' small-group road trips from Bengaluru on one calendar: trips leaving each day, lowest price, seats left. Tap a date to book.",
    path: "/calendar",
  });
}

export default async function CalendarPage() {
  const [{ trips }, { settings }] = await Promise.all([getPublishedTripsWithDetails(), getSiteSettings()]);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(pageBreadcrumb("Calendar", "/calendar")) }} />
      <PageBanner
        page="trips"
        scene="trips"
        width="6xl"
        compact
        eyebrow="Departure calendar"
        title="Pick a day, see who's going"
        subtitle="This month and the next two: how many trips leave each day, the lowest price and seats left. Tap a date to see its trips and book."
      />
      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
        <h2 className="sr-only">Departure calendar</h2>
        <TripsCatalogClient
          trips={trips}
          categories={settings.homePage.categories}
          timing={rowTiming(settings.cardLooks)}
          layout={settings.cardLooks.layouts.tripsPage}
          soonLayout={settings.cardLooks.layouts.soon}
          initialView="calendar"
        />
        <div id="ask" className="mx-auto max-w-2xl scroll-mt-24">
          <EnquiryForm />
        </div>
      </div>
    </>
  );
}

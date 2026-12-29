import type { Metadata } from "next";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageCanvas } from "@/components/PageCanvas";
import { getPublishedTripsWithDetails, getSiteSettings } from "@/lib/data/repository";
import { seoMetadata } from "@/lib/page-seo";
import { breadcrumbJsonLd, clip, jsonLdText, sameTripSlug } from "@/lib/seo";
import { siteVideos, videoJsonLd } from "@/lib/site-videos";

export const revalidate = 3600; // edits refresh pages on demand (refreshStorefront); this is only a safety net

const allVideos = async () => siteVideos((await getSiteSettings()).settings.blogPosts ?? []);

export async function generateStaticParams() {
  return (await allVideos()).map((v) => ({ slug: v.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const v = (await allVideos()).find((x) => x.slug === slug);
  if (!v) notFound();
  // "Video: " keeps this page apart from the story or trip with the same name.
  const title = `Video: ${v.title}`;
  return seoMetadata({
    title,
    absoluteTitle: title.length > 43,
    description: clip(`Watch: ${v.description} A short film by Sanchari Trips, small-group road trips from Bengaluru.`),
    path: `/videos/${v.slug}`,
    image: { url: v.poster, alt: v.title },
  });
}

/** Watch page: the video is the main thing, first on the page, at its real size without a tap. */
export default async function WatchPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const videos = await allVideos();
  const v = videos.find((x) => x.slug === slug);
  if (!v) notFound();
  const trip = v.tripSlug ? (await getPublishedTripsWithDetails()).trips.find((t) => sameTripSlug(t.trip.slug, v.tripSlug))?.trip ?? null : null;
  const crumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Trip videos", path: "/videos" },
    { name: v.title, path: `/videos/${v.slug}` },
  ]);
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-4 sm:px-6 sm:py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(videoJsonLd(v)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(crumbs) }} />
      <PageCanvas theme="blog" />
      <video
        controls
        playsInline
        preload="metadata"
        poster={v.poster}
        aria-label={v.description}
        width={v.vertical ? 720 : 1280}
        height={v.vertical ? 1280 : 720}
        className={`mx-auto block rounded-3xl bg-forest-900 object-contain shadow-xl ${v.vertical ? "aspect-[9/16] h-[68vh] max-h-[760px] w-auto max-w-full" : "aspect-video h-auto w-full"}`}
      >
        <source src={v.src} type={/\.webm(?:[?#]|$)/i.test(v.src) ? "video/webm" : "video/mp4"} />
      </video>
      <header className="space-y-2">
        <h1 className="font-display text-3xl leading-tight font-semibold text-forest-900 sm:text-4xl">{v.title}</h1>
        <p className="text-base leading-relaxed text-stone-600 sm:text-lg">{v.description}</p>
      </header>
      <div className="flex flex-wrap gap-3">
        <Link href={trip ? `/trips/${trip.slug}` : "/trips"} className="btn-sunset inline-flex min-h-12 items-center gap-2 px-6 text-base">
          <span>{trip ? "See this trip" : "See trips and dates"}</span> <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        {v.more && (
          <Link href={v.more.href} className="btn-quiet inline-flex min-h-12 items-center px-5 text-base">
            {v.more.label}
          </Link>
        )}
      </div>
      <nav aria-labelledby="more-videos" className="space-y-1 border-t border-stone-200 pt-5">
        <h2 id="more-videos" className="font-display text-xl font-semibold text-forest-900">More trip videos</h2>
        <ul>
          {videos.filter((x) => x.slug !== v.slug).slice(0, 8).map((x) => (
            <li key={x.slug}>
              <Link href={`/videos/${x.slug}`} className="inline-flex min-h-11 items-center font-semibold text-forest-900 hover:text-copper-700 hover:underline">{x.title}</Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

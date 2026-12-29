import type { Metadata } from "next";
import { Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { PageCanvas } from "@/components/PageCanvas";
import { getSiteSettings } from "@/lib/data/repository";
import { isOptimizableImage } from "@/lib/media";
import { seoMetadata } from "@/lib/page-seo";
import { PAGE_SEO, jsonLdText, pageBreadcrumb } from "@/lib/seo";
import { siteVideos } from "@/lib/site-videos";

export const revalidate = 3600; // edits refresh pages on demand (refreshStorefront); this is only a safety net

export const generateMetadata = (): Promise<Metadata> => seoMetadata(PAGE_SEO.videos);

/** All trip videos, each linking to its own watch page. */
export default async function VideosPage() {
  const { settings } = await getSiteSettings();
  const videos = siteVideos(settings.blogPosts ?? []);
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 sm:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(pageBreadcrumb("Trip videos", "/videos")) }} />
      <PageCanvas theme="blog" />
      <header className="max-w-2xl space-y-2">
        <h1 className="font-display text-3xl leading-tight font-semibold text-forest-900 sm:text-4xl">Trip videos from Karnataka</h1>
        <p className="text-base leading-relaxed text-stone-600">Short films from our road trips out of Bengaluru. Tap one to watch it.</p>
      </header>
      <ul className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
        {videos.map((v) => (
          <li key={v.slug}>
            <Link href={`/videos/${v.slug}`} className="group block">
              <span className="relative block aspect-[3/4] overflow-hidden rounded-3xl bg-forest-900 shadow-lg">
                <Image src={v.poster} alt="" fill sizes="(min-width: 1024px) 280px, 50vw" unoptimized={!isOptimizableImage(v.poster)} className="object-cover transition duration-500 group-hover:scale-105" />
                <span aria-hidden="true" className="absolute inset-0 m-auto flex h-14 w-14 items-center justify-center rounded-full bg-cream-50/90 text-forest-900 shadow-md">
                  <Play className="h-6 w-6 translate-x-0.5" />
                </span>
              </span>
              <span className="mt-2 block font-display text-lg leading-snug font-semibold text-forest-900 group-hover:text-copper-700">{v.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

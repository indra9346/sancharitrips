import { visiblePosts, type BlogPost } from "@/lib/blog";
import { absoluteUrl } from "@/lib/seo";
import { TRIP_REELS } from "@/lib/trip-reels";

/**
 * Every video with its own watch page (/videos/<slug>). Google indexes a video only on a page whose
 * main content is that one video, so each trip reel and each story film gets one. Decorative films
 * (festival strips, banners) have no watch page and carry a noindex header (next.config.ts).
 */
export interface SiteVideo {
  slug: string;
  title: string;
  description: string;
  src: string;
  poster: string;
  /** Length in seconds; null when not known (films uploaded in Admin). */
  seconds: number | null;
  vertical: boolean;
  /** YYYY-MM-DD */
  uploadDate: string;
  /** The trip in the video, when it is on sale. */
  tripSlug: string | null;
  /** Where to read more about the place or the story. */
  more: { href: string; label: string } | null;
}

/** Length of the built-in story film. */
const KNOWN_SECONDS: Record<string, number> = { "/media/blog/sanchari-weekend-live.mp4": 45 };

export function siteVideos(posts: BlogPost[]): SiteVideo[] {
  const reels: SiteVideo[] = TRIP_REELS.map((r) => ({ slug: r.slug, title: r.title, description: r.description, src: r.src, poster: r.poster, seconds: r.seconds, vertical: true, uploadDate: r.uploadDate, tripSlug: r.tripSlug, more: r.more }));
  const taken = new Set(reels.map((r) => r.slug));
  // A video needs its own picture to be listed by Google.
  const films: SiteVideo[] = visiblePosts(posts)
    .filter((p) => p.videoUrl && p.posterUrl && !taken.has(p.id))
    .map((p) => ({ slug: p.id, title: p.title, description: p.excerpt || p.title, src: p.videoUrl, poster: p.posterUrl, seconds: KNOWN_SECONDS[p.videoUrl] ?? null, vertical: false, uploadDate: p.publishedOn, tripSlug: p.tripSlug, more: { href: `/blog/${p.id}`, label: "Read the story" } }));
  return [...reels, ...films];
}

export function videoJsonLd(v: SiteVideo) {
  const page = absoluteUrl(`/videos/${v.slug}`);
  return {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    "@id": `${page}#video`,
    name: v.title,
    description: v.description,
    thumbnailUrl: [absoluteUrl(v.poster)],
    contentUrl: absoluteUrl(v.src),
    url: page,
    mainEntityOfPage: page,
    uploadDate: `${v.uploadDate}T12:00:00+05:30`,
    ...(v.seconds && { duration: `PT${v.seconds}S` }),
    inLanguage: "en-IN",
    publisher: { "@id": absoluteUrl("/#business") },
  };
}

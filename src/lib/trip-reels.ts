import type { TripReel } from "@/components/home/TripReels";

/**
 * Short UGC-style reels made from real Sanchari trip photos (owner uploads) and copyright-safe
 * footage, 26 Nov 2026 (build files: schoolERP/sanchari-promo/v1/ugc). Silent; no prices, dates or
 * seat counts in them, so they do not go out of date. Files live in public/media/ugc.
 */
export const TRIP_REELS: (TripReel & { slug: string; uploadDate: string; tripSlug: string | null; more: { href: string; label: string } | null })[] = [
  {
    slug: "two-days-in-chikmagalur",
    src: "/media/ugc/sanchari-reel-1.mp4",
    tripSlug: null,
    more: { href: "/karnataka/chikkamagaluru", label: "Places to visit in Chikkamagaluru" },
    poster: "/media/ugc/sanchari-reel-1.webp",
    title: "Two days in Chikmagalur",
    description: "From Bangalore traffic to a coffee estate stay in Chikmagalur, estate breakfast, and home by Sunday.",
    seconds: 15,
    uploadDate: "2026-11-26",
  },
  {
    slug: "kumara-parvatha-trek",
    src: "/media/ugc/sanchari-reel-2.mp4",
    tripSlug: "kumara-parvatha-trek-1-day-group-trip-from-bengaluru-sanchari-micro-trips",
    more: { href: "/karnataka/treks-peaks", label: "More treks in Karnataka" },
    poster: "/media/ugc/sanchari-reel-2.webp",
    title: "Kumara Parvatha trek",
    description: "An early forest trail, a steep climb and the view from the top of Kumara Parvatha in the Western Ghats.",
    seconds: 13,
    uploadDate: "2026-11-26",
  },
  {
    slug: "murudeshwara-by-the-sea",
    src: "/media/ugc/sanchari-reel-3.mp4",
    tripSlug: "murudeshwara",
    more: { href: "/karnataka/uttara-kannada", label: "Places to visit in Uttara Kannada" },
    poster: "/media/ugc/sanchari-reel-3.webp",
    title: "Murudeshwara by the sea",
    description: "A road trip from Bangalore to the coast: Murudeshwara's temple tower and the giant Shiva statue by the sea.",
    seconds: 12,
    uploadDate: "2026-11-26",
  },
];

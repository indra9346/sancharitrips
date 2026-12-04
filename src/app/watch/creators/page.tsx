import type { Metadata } from "next";
import { CreatorAdPlayer } from "./CreatorAdPlayer";

/**
 * Shareable video page for the Creator Programme ads: the link to send on WhatsApp / Instagram.
 * A video file cannot hold a tappable link, so this page plays the ad full screen and any tap on
 * it (or the Apply button, which also appears at the end) opens /creators.
 *   /watch/creators        actors version (with sound)
 *   /watch/creators?v=a    designed version (no people, silent)
 */
export const metadata: Metadata = {
  title: "Sanchari Creators: watch and apply",
  description: "Creators get ₹1,000–₹1,500 off a small-group road trip from Bengaluru. Watch the 30-second ad and apply.",
  alternates: { canonical: "/watch/creators" },
  robots: { index: false, follow: true },
  openGraph: {
    title: "Sanchari Creators: watch and apply",
    description: "₹1,000–₹1,500 off a small-group road trip for creators. Tap to watch and apply.",
    url: "/watch/creators",
    type: "video.other",
    images: [{ url: "/media/creators/creators-share.jpg", width: 1200, height: 630, alt: "Sanchari Creators ad" }],
    videos: [{ url: "/media/creators/creators-ad-b.mp4", type: "video/mp4", width: 720, height: 1280 }],
  },
  twitter: { card: "summary_large_image", images: ["/media/creators/creators-share.jpg"] },
};

export default async function WatchCreatorsPage({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const { v } = await searchParams;
  const designed = v === "a";
  return (
    <CreatorAdPlayer
      src={designed ? "/media/creators/creators-ad-a.mp4" : "/media/creators/creators-ad-b.mp4"}
      poster={designed ? "/media/creators/creators-ad-a.webp" : "/media/creators/creators-ad-b.webp"}
      hasSound={!designed}
    />
  );
}

import type { BlogPost } from "@/lib/blog";
import { tripBookingLink } from "@/lib/page-link";
import { sameTripSlug } from "@/lib/seo";

/** Where a tap on a story's cover goes: the owner's link, else its live trip's booking box, else nowhere. */
export function blogCoverLink(post: Pick<BlogPost, "bannerLink" | "tripSlug">, liveSlugs: readonly string[]): string | null {
  if (post.bannerLink) return post.bannerLink;
  const slug = post.tripSlug ? liveSlugs.find((s) => sameTripSlug(s, post.tripSlug)) : undefined;
  return slug ? tripBookingLink(slug) : null;
}

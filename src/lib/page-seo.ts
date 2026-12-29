import type { Metadata } from "next";
import { getSiteSettings } from "@/lib/data/repository";
import { pageMetadata, type PageMetadataInput } from "@/lib/seo";

/**
 * pageMetadata with the owner's own words on top (Admin → SEO & Google tag). The owner's title is
 * used exactly as typed, without " | Sanchari Trips" added; the canonical address never changes.
 */
export async function seoMetadata(input: PageMetadataInput): Promise<Metadata> {
  const { settings } = await getSiteSettings();
  const own = settings.seo?.pages[input.path];
  if (!own) return pageMetadata(input);
  return pageMetadata({
    ...input,
    ...(own.title && { title: own.title, absoluteTitle: true, ogTitle: own.title }),
    ...(own.description && { description: own.description, ogDescription: own.description }),
  });
}

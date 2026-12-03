import { ExternalLink, Star } from "lucide-react";
import type { GoogleReviewSection } from "@/lib/home-content";

/**
 * "Review us on Google": opens the Business Profile's own write-a-review page in a new tab.
 * No stars, counts or quotes are shown here (the site has none it could prove); Google shows the
 * real ones. Hidden when the owner switches it off or the link is not a Google link.
 */
export function GoogleReviewBox({ section, compact = false }: { section: GoogleReviewSection; compact?: boolean }) {
  if (!section.reviewUrl) return null;
  return (
    <div className={`tile tile-sunset flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between ${compact ? "p-5" : "p-6 sm:p-8"}`}>
      <div className="space-y-1.5">
        {section.eyebrow && <p className="text-xs font-semibold uppercase tracking-wide text-copper-700">{section.eyebrow}</p>}
        <h2 className={`font-display font-semibold text-forest-900 ${compact ? "text-xl" : "text-2xl sm:text-3xl"}`}>{section.title}</h2>
        {section.body && <p className="max-w-xl text-sm leading-relaxed text-stone-700">{section.body}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-3">
        <a href={section.reviewUrl} target="_blank" rel="noopener noreferrer" className="btn-ocean min-h-11 px-5 text-sm">
          <Star className="h-4 w-4" aria-hidden="true" />
          {section.buttonLabel}
          <ExternalLink className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
          <span className="sr-only"> (opens Google in a new tab)</span>
        </a>
        {section.readReviewsUrl && section.readButtonLabel.trim() && (
          <a
            href={section.readReviewsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-forest-900/25 bg-white/70 px-5 text-sm font-semibold text-forest-900 hover:bg-white"
          >
            {section.readButtonLabel}
            <ExternalLink className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
            <span className="sr-only"> (opens Google in a new tab)</span>
          </a>
        )}
      </div>
    </div>
  );
}

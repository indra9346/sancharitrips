"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";
import { cssUrl, emblemUrl, garlandArt } from "@/lib/festival-art";
import { showsOn, stripFiles, type FestivalTheme } from "@/lib/festival-theme";
import { FestivalPicture } from "./FestivalPicture";
import { useLiveTheme } from "./useLiveTheme";

/** The theme's colours for the festival styles in globals.css. */
export function festivalVars(t: Pick<FestivalTheme, "colors" | "emblem" | "emblemUrl" | "topbar">): CSSProperties {
  const emblem = emblemUrl(t, 128);
  const still = stripFiles(t.topbar).still;
  return { "--fest-from": t.colors.from, "--fest-to": t.colors.to, "--fest-accent": t.colors.accent, ...(emblem ? { "--fest-emblem": cssUrl(emblem) } : {}), ...(still ? { "--fest-still": cssUrl(still) } : {}) } as CSSProperties;
}

function Go({ href, className, children }: { href: string; className: string; children: React.ReactNode }) {
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}

/** One theme's banner. Admin shows this very component as its preview. */
export function FestivalBannerCard({ theme, phone = false }: { theme: FestivalTheme; phone?: boolean }) {
  const b = theme.banner;
  const has = Boolean(b.media.url);
  const garland = garlandArt(theme.decor.garland === "custom" ? "none" : theme.decor.garland, theme.colors, "");
  const emblem = emblemUrl(theme, 256);
  const lift = phone ? "" : "sm:";
  const words = (
    <div className="relative space-y-3 text-white">
      {b.badge && <p className="inline-block rounded-full bg-white px-3 py-1 text-xs font-bold text-[color:var(--fest-from)]">{b.badge}</p>}
      {b.title && <h2 className={`font-display text-[1.75rem] leading-[1.12] font-semibold text-white ${phone ? "" : "sm:text-4xl"}`}>{b.title}</h2>}
      {b.text && <p className="max-w-xl text-[0.95rem] leading-relaxed text-white/95">{b.text}</p>}
      {b.buttonLabel && b.buttonUrl && (
        <div className="pt-1.5">
          <Go href={b.buttonUrl} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-[color:var(--fest-from)] shadow-lg transition hover:bg-white/90">
            {b.buttonLabel}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Go>
        </div>
      )}
    </div>
  );

  // A finished design: shown whole, never cropped, and the picture itself is the link.
  if (b.layout === "poster" && has) {
    const shape = (r: number | null, d: number) => ({ aspectRatio: String(r ?? d) });
    const phoneShape = shape(b.media.phoneRatio ?? b.media.ratio, 16 / 9);
    const picture = b.media.phoneUrl ? (
      <>
        <div className={`relative w-full ${phone ? "" : "sm:hidden"}`} style={phoneShape}>
          <FestivalPicture media={b.media} fit="contain" phoneOnly />
        </div>
        {!phone && (
          <div className="relative w-full max-sm:hidden" style={shape(b.media.ratio, 3)}>
            <FestivalPicture media={{ ...b.media, phoneUrl: "" }} fit="contain" sizes="(max-width: 1152px) 100vw, 1152px" />
          </div>
        )}
      </>
    ) : (
      <div className="relative w-full" style={shape(b.media.ratio, 16 / 9)}>
        <FestivalPicture media={b.media} fit="contain" sizes="(max-width: 1152px) 100vw, 1152px" />
      </div>
    );
    return (
      <div className="fest-frame overflow-hidden rounded-3xl" style={festivalVars(theme)}>
        {b.buttonUrl && !/youtu/.test(b.media.url) ? (
          <Go href={b.buttonUrl} className="block">
            {picture}
            <span className="sr-only">{b.buttonLabel || b.title}</span>
          </Go>
        ) : (
          picture
        )}
      </div>
    );
  }

  return (
    <div className="fest-banner relative isolate overflow-hidden rounded-3xl" style={festivalVars(theme)}>
      {b.buttonUrl && !/youtu/.test(b.media.url) && (
        <Go href={b.buttonUrl} className="absolute inset-0 z-[1]">
          <span className="sr-only">{b.buttonLabel || b.title}</span>
        </Go>
      )}
      {b.layout === "cover" && has && (
        <div className="absolute inset-0 -z-10">
          <FestivalPicture media={b.media} sizes="(max-width: 1152px) 100vw, 1152px" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[linear-gradient(100deg,color-mix(in_srgb,var(--fest-from)_92%,transparent)_0%,color-mix(in_srgb,var(--fest-from)_62%,transparent)_48%,transparent_100%)] max-sm:bg-[linear-gradient(180deg,color-mix(in_srgb,var(--fest-from)_38%,transparent)_0%,color-mix(in_srgb,var(--fest-from)_92%,transparent)_70%)]" />
        </div>
      )}
      {garland && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 bg-repeat-x"
          style={{ height: garland.height, backgroundImage: cssUrl(garland.tile), backgroundSize: `${garland.width}px ${garland.height}px` }}
        />
      )}
      <div className={`relative grid items-center gap-6 px-6 pt-16 pb-8 ${phone ? "" : "sm:px-10 sm:pt-20 sm:pb-10"} ${b.layout === "beside" || !has ? (phone ? "" : "md:grid-cols-[1.15fr_0.85fr]") : ""}`}>
        {b.layout === "cover" && has ? <div className={`${phone ? "pt-32" : "max-sm:pt-32"} ${lift}max-w-xl`}>{words}</div> : words}
        {b.layout !== "cover" && has && (
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl ring-4 ring-white/25">
            <FestivalPicture media={b.media} sizes="(max-width: 768px) 100vw, 480px" />
          </div>
        )}
        {!has && emblem && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={emblem} alt="" aria-hidden="true" className={`pointer-events-none justify-self-center drop-shadow-xl ${phone ? "hidden" : "h-56 w-56 object-contain max-md:hidden"}`} />
        )}
      </div>
    </div>
  );
}

/**
 * The live theme's banner. `place="home"` sits under the first screen of the home page; `place="page"`
 * sits above the footer of the other pages the owner picked.
 */
export function FestivalBanner({ themes, builtAt, place }: { themes: FestivalTheme[]; builtAt: number; place: "home" | "page" }) {
  const pathname = usePathname();
  const theme = useLiveTheme(themes, builtAt);
  if (!theme || !theme.banner.show || !showsOn(theme.banner.where, pathname, theme.pages) || (pathname === "/") !== (place === "home")) return null;
  return (
    <section aria-label={theme.name} className={`mx-auto max-w-6xl px-4 sm:px-6 ${place === "home" ? "mt-8 sm:mt-10" : "my-10"}`}>
      <FestivalBannerCard theme={theme} />
    </section>
  );
}

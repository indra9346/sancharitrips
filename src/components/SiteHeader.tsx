"use client";

import { Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { FestivalStrip } from "@/components/festival/FestivalStrip";
import { LanguageToggle } from "@/components/i18n/LanguageToggle";
import type { FestivalTheme } from "@/lib/festival-theme";

const NAV_LINKS = [
  { href: "/trips", label: "Explore Trips" },
  { href: "/calendar", label: "Calendar" },
  { href: "/trips?mode=private", label: "Private 6-Seat" },
  { href: "/safety", label: "Safety & Comfort" },
  { href: "/blog", label: "Blog" },
  { href: "/my-trips", label: "My Trips" },
  { href: "/policies", label: "Policies" },
  { href: "/faqs", label: "FAQs" },
];

/** `festival`: its film moves behind the bar (Admin → Festival themes → Top bar). */
export function SiteHeader({ isDemoMode, festival }: { isDemoMode: boolean; festival: { themes: FestivalTheme[]; builtAt: number } }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    // Phones and tablets: a near-solid bar (a blur behind a sticky bar is redrawn on every scroll
    // frame and makes phone scrolling stutter). Large screens keep the frosted look.
    // "site-header": lifted above the offer pop-up while it is open (globals.css), so the logo,
    // menu and language switch always work.
    <header className="site-header sticky top-0 z-40 border-b border-stone-200/70 bg-[#fffefc]/95 lg:bg-white/80 lg:backdrop-blur-md lg:supports-[backdrop-filter]:bg-white/70">
      {isDemoMode && (
        <div className="bg-ocean px-4 py-1.5 text-center text-xs text-white/90">
          <span className="font-semibold text-saffron-500">Preview mode:</span> sample itineraries
          until the Supabase database is connected.
        </div>
      )}

      {/* Fits a 320 px phone without sideways scrolling (tighter gaps and padding below 640 px). */}
      <FestivalStrip {...festival}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-4 sm:px-6 xl:max-w-7xl xl:gap-3">
        {/* The logo always goes to the home page; on the home page itself it glides back to the top. */}
        <Link prefetch={false}
          href="/"
          onClick={(e) => {
            setMenuOpen(false);
            if (pathname === "/" && !window.location.search && !window.location.hash) {
              e.preventDefault();
              const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
              window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
            }
          }}
          className="site-logo fest-plate group flex shrink-0 items-center gap-2 whitespace-nowrap sm:gap-3"
          aria-label="Sanchari Micro Trips — home"
        >
          <Image
            src="/brand/sanchari-mark-tight.png"
            alt=""
            width={514}
            height={614}
            sizes="48px"
            priority
            className="site-logo-mark h-11 w-auto transition-transform duration-300 group-hover:-rotate-6 min-[380px]:h-12 sm:h-[52px]"
          />
          {/* The logo's own lettering (the official artwork, not typed text). */}
          <Image
            src="/brand/sanchari-wordmark.png"
            alt="Sanchari Micro Trips"
            width={112}
            height={38}
            priority
            data-no-translate
            className="site-logo-word h-[33px] w-auto min-[380px]:h-[37px] sm:h-[42px]"
          />
        </Link>

        <nav aria-label="Primary navigation" className="fest-plate hidden shrink-0 items-center gap-0.5 xl:flex 2xl:gap-1">
          {NAV_LINKS.map((item, i) => {
            const active = pathname === item.href.split("?")[0] && !item.href.includes("?");
            return (
              <Link prefetch={false}
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                style={{ ["--i" as string]: i }}
                className={`nav-link whitespace-nowrap rounded-full px-2.5 py-2 text-[13px] font-medium transition-colors 2xl:px-3 2xl:text-sm ${
                  active
                    ? "bg-forest-900/8 text-forest-900"
                    : "text-ink-900/80 hover:bg-lagoon-100 hover:text-forest-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden shrink-0 items-center gap-2 xl:flex">
          <LanguageToggle />
          <Link prefetch={false} href="/trips" className="btn-sunset nav-cta whitespace-nowrap px-5 py-2.5 text-sm">
            Grab your seat
          </Link>
        </div>

        <LanguageToggle className="ml-auto xl:hidden" />

        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex items-center justify-center rounded-xl border border-stone-200 bg-white p-2 text-forest-900 xl:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      </FestivalStrip>

      {menuOpen && (
        <nav aria-label="Mobile navigation" className="border-t border-stone-200 bg-white px-4 py-4 xl:hidden">
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <li key={item.href}>
                <Link prefetch={false}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="block rounded-xl px-3 py-2.5 text-sm font-medium text-ink-900 hover:bg-lagoon-100"
                >
                  {item.label}
                </Link>
              </li>
            ))}
            <li className="pt-2">
              <Link prefetch={false} href="/trips" onClick={() => setMenuOpen(false)} className="btn-sunset w-full px-5 py-3 text-sm">
                Grab your seat
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}

"use client";

import { ArrowRight, BellRing, CalendarCheck, Compass, MessageCircle, Ticket } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const BAR =
  "fixed inset-x-0 bottom-0 z-[50] border-t border-stone-200 bg-[#fffefc]/97 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_-18px_rgb(13_95_107/0.45)] lg:hidden";
const TAB = "flex min-h-[3.9rem] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold";

/** A trip's own page: /trips/<slug> (it carries its own bar with the price and "Book"). */
const isTripPage = (pathname: string) => /^\/trips\/[^/]+\/?$/.test(pathname);

/**
 * Phones and tablets: Explore, Book now and My Trips stay one thumb away at the bottom of every
 * store page. Trip pages show TripBookBar instead. The page keeps room for the bar (globals.css,
 * .store-shell) and the floating chat guide sits just above it.
 */
export function MobileBar({ whatsappUrl: _whatsappUrl }: { whatsappUrl: string | null }) {
  void _whatsappUrl; // WhatsApp stays in the floating button above the bar.
  const pathname = usePathname() ?? "";
  const [pick, setPick] = useState<{ place: string; href: string } | null>(null);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem("s_pick");
      if (saved) setPick(JSON.parse(saved));
    } catch {
      /* nothing saved */
    }
    const onPick = (e: Event) => setPick((e as CustomEvent<{ place: string; href: string }>).detail);
    window.addEventListener("sanchari:pick", onPick);
    return () => window.removeEventListener("sanchari:pick", onPick);
  }, []);
  if (isTripPage(pathname)) return null;
  const on = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const tone = (active: boolean) => (active ? "text-copper-700" : "text-forest-900");

  return (
    <nav aria-label="Quick actions" data-mobile-bar-root="" className={BAR}>
      <ul className="mx-auto grid max-w-xl grid-cols-3">
        <li>
          <Link href="/trips" aria-current={on("/trips") ? "page" : undefined} className={`${TAB} ${tone(on("/trips"))}`}>
            <Compass className="h-5 w-5" aria-hidden="true" />
            Explore
          </Link>
        </li>
        <li className="flex items-start justify-center">
          {/* The main action, raised in the middle: books the trip showing in the home page's
              "Upcoming trips" box (its place is named here), or opens the calendar of dates. */}
          <Link href={pick?.href ?? "/calendar"} aria-current={!pick && on("/calendar") ? "page" : undefined} className="bar-book" aria-label={pick ? `Book now: ${pick.place}` : "Book now"}>
            {/* A temple gateway (gopuram): stepped tower, finial on top; always the same size. */}
            <span className="bar-book-shape" aria-hidden="true" />
            <span className="bar-book-text">
              <CalendarCheck className="h-[18px] w-[18px]" aria-hidden="true" />
              <span>Book now</span>
              <span key={pick?.place ?? "-"} className="bar-book-place">
                {pick?.place ?? "Pick a date"}
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/my-trips" aria-current={on("/my-trips") ? "page" : undefined} className={`${TAB} ${tone(on("/my-trips"))}`}>
            <Ticket className="h-5 w-5" aria-hidden="true" />
            My Trips
          </Link>
        </li>
      </ul>
    </nav>
  );
}

/**
 * The bottom bar on a trip page: the next date, its price and seats left, WhatsApp, and one
 * button that takes the visitor to the booking box. While the booking box itself is on screen
 * the button is not repeated. A trip with no date open offers "Notify me" instead.
 */
export function TripBookBar({
  whatsappUrl,
  priceLabel,
  dateLabel,
  seatsLabel = null,
  fewSeats = false,
  canBook,
}: {
  whatsappUrl: string | null;
  /** "From ₹4,999" */
  priceLabel: string;
  /** "4–5 Dec", or null when no date is open. */
  dateLabel: string | null;
  /** "4 of 6 seats open" */
  seatsLabel?: string | null;
  fewSeats?: boolean;
  canBook: boolean;
}) {
  const [bookOnScreen, setBookOnScreen] = useState(false);

  useEffect(() => {
    const book = document.getElementById("book");
    if (!book) return;
    const root = document.documentElement;
    const io = new IntersectionObserver(
      ([e]) => {
        const on = Boolean(e?.isIntersecting);
        setBookOnScreen(on);
        // The chat and WhatsApp buttons step aside so they never cover the booking form's buttons.
        if (on) root.dataset.bookOpen = "true";
        else delete root.dataset.bookOpen;
      },
      { rootMargin: "0px 0px -35% 0px" }
    );
    io.observe(book);
    return () => {
      io.disconnect();
      delete root.dataset.bookOpen;
    };
  }, []);

  return (
    // While the booking form is on screen it has its own total and Continue button: this bar slides away.
    <nav aria-label="Book this trip" data-mobile-bar-root="" aria-hidden={bookOnScreen || undefined} inert={bookOnScreen || undefined} className={`${BAR} transition-transform duration-300 ${bookOnScreen ? "translate-y-full" : ""}`}>
      <div className="mx-auto flex min-h-[3.9rem] max-w-xl items-center gap-2 px-3 py-1.5" data-testid="trip-book-bar">
        <div className="min-w-0 flex-1 leading-tight">
          <p className="text-base font-bold text-forest-900">{priceLabel}</p>
          {dateLabel && <p className="mt-0.5 text-xs font-semibold text-ink-900">{dateLabel}</p>}
          {seatsLabel && <p className={`text-[11px] font-bold ${fewSeats ? "text-copper-700" : "text-[#12603e]"}`}>{seatsLabel}</p>}
        </div>
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Ask on WhatsApp"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#128c4a]/40 text-[#128c4a]"
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
          </a>
        )}
        {canBook ? (
          <a
            href="#book"
            aria-hidden={bookOnScreen}
            tabIndex={bookOnScreen ? -1 : 0}
            className={`btn-sunset min-h-12 shrink-0 gap-1.5 px-5 text-sm transition-opacity min-[380px]:px-6 ${bookOnScreen ? "pointer-events-none opacity-0" : "opacity-100"}`}
          >
            Book now
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </a>
        ) : (
          <a href="#ask" className="btn-ocean min-h-12 shrink-0 gap-2 px-4 text-sm">
            <BellRing className="h-4 w-4" aria-hidden="true" />
            Notify me
          </a>
        )}
      </div>
    </nav>
  );
}

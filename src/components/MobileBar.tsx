"use client";

import { ArrowRight, BellRing, Compass, MessageCircle, Ticket } from "lucide-react";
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
          <Link prefetch={false} href="/trips" aria-current={on("/trips") ? "page" : undefined} className={`${TAB} ${tone(on("/trips"))}`}>
            <Compass className="h-5 w-5" aria-hidden="true" />
            Explore
          </Link>
        </li>
        <li className="relative">
          {/* The main action, raised in the middle: books the trip showing in the home page's
              "Upcoming trips" box (its place is named here), or opens the calendar of dates. */}
          <Link prefetch={false}
            href={pick ? pick.href.replace(/#.*$/, "") : "/calendar"}
            aria-current={!pick && on("/calendar") ? "page" : undefined}
            className="bar-book"
            aria-label={pick ? `Book now: ${pick.place}` : "Book now"}
            onPointerDown={() => navigator.vibrate?.(12)}
          >
            <BookNowFace place={pick?.place ?? "Pick a date"} />
          </Link>
        </li>
        <li>
          <Link prefetch={false} href="/my-trips" aria-current={on("/my-trips") ? "page" : undefined} className={`${TAB} ${tone(on("/my-trips"))}`}>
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

/*
 * The glossy 3D button (made in Google Flow, letters removed) with live text on top, in the
 * image's own 994 × 619 grid: "BOOK NOW" bends along the top of the orange panel and the
 * place from the home board sits inside the curved panel. Both are puffy 3D letters:
 * a deep extruded edge, a gradient face and a shine line.
 */
function BookNowFace({ place }: { place: string }) {
  // Long names shrink to stay inside the panel (its curve is ~650 units wide).
  const size = Math.min(96, Math.round(690 / Math.max(1, place.length * 0.58)));
  return (
    <svg className="bar-book-face" viewBox="0 0 994 619" aria-hidden="true" focusable="false">
      <defs>
        <path id="bb-top" d="M150 205 Q497 285 844 205" />
        <path id="bb-mid" d="M175 366 Q497 448 819 366" />
        <linearGradient id="bb-white" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#f3f7f7" />
          <stop offset="1" stopColor="#c9dadb" />
        </linearGradient>
        <linearGradient id="bb-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff4d6" />
          <stop offset="0.5" stopColor="#ffd27a" />
          <stop offset="1" stopColor="#f0a53a" />
        </linearGradient>
        <filter id="bb-soft" x="-10%" y="-30%" width="120%" height="160%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      <g className="bar-book-word" fontWeight="900" textAnchor="middle" fontSize="118" letterSpacing="3">
        <text fill="rgb(0 30 36 / 0.55)" filter="url(#bb-soft)" transform="translate(0 14)"><textPath href="#bb-top" startOffset="50%">Book now</textPath></text>
        {[9, 7, 5, 3].map((d) => (
          <text key={d} fill={d > 5 ? "#5d7f83" : "#93b0b3"} transform={`translate(0 ${d})`}><textPath href="#bb-top" startOffset="50%">Book now</textPath></text>
        ))}
        <text fill="url(#bb-white)" stroke="#ffffff" strokeWidth="2"><textPath href="#bb-top" startOffset="50%">Book now</textPath></text>
        <text fill="none" stroke="rgb(255 255 255 / 0.9)" strokeWidth="3" transform="translate(0 -3)" style={{ clipPath: "inset(0 0 62% 0)" }}><textPath href="#bb-top" startOffset="50%">Book now</textPath></text>
      </g>

      <g key={place} className="bar-book-name" fontWeight="800" textAnchor="middle" fontSize={size} letterSpacing="1">
        <text fill="rgb(0 0 0 / 0.6)" filter="url(#bb-soft)" transform="translate(0 10)"><textPath href="#bb-mid" startOffset="50%">{place}</textPath></text>
        {[6, 4, 2].map((d) => (
          <text key={d} fill={d > 3 ? "#8a4a06" : "#b8690f"} transform={`translate(0 ${d})`}><textPath href="#bb-mid" startOffset="50%">{place}</textPath></text>
        ))}
        <text fill="url(#bb-gold)"><textPath href="#bb-mid" startOffset="50%">{place}</textPath></text>
      </g>
    </svg>
  );
}

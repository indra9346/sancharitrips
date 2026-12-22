"use client";

import { DateAlerts, type AlertSettings } from "@/components/DateAlerts";
import "@/styles/my-trips.css";
import { AlertCircle, ArrowRight, CalendarPlus, Check, CheckCircle2, ChevronDown, Clock, Lock, LogOut, Megaphone, MessageCircle, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BookingLookupClient } from "@/components/BookingLookupClient";
import { formatINR } from "@/lib/currency";
import type { AccountTrip, AccountView, TripGroup, TripStage } from "@/lib/customer-accounts";
import { addDaysISO } from "@/lib/dates";
import { istTodayISO } from "@/lib/departure-rules";
import { daysBetween, formatTripDates, formatTripDay } from "@/lib/trip-dates";

const FIELD =
  "mt-1.5 block min-h-12 w-full rounded-xl border border-stone-300 bg-white px-3.5 text-base text-ink-900 placeholder:text-stone-600/70 focus:border-forest-800";

const GOOD = "bg-[#dcf3e3] text-[#12603e]";
const WAIT = "bg-[#fff0cc] text-[#8a5200]";
const QUIET = "bg-stone-200 text-ink-900";
const STAGE: Record<TripStage, { label: string; tone: string; help: string }> = {
  pay_now: { label: "Waiting for payment", tone: WAIT, help: "Your seats are held for a short time. Open the trip to pay." },
  checking: { label: "Payment being checked", tone: WAIT, help: "Your seats are held while our team checks the payment." },
  pay_again: { label: "Payment not found", tone: "bg-red-100 text-red-900", help: "We could not find your payment. Open the trip to check the UPI reference." },
  advance_paid: { label: "Advance paid", tone: GOOD, help: "Your seats are booked. Pay the balance before the due date." },
  confirmed: { label: "Confirmed", tone: GOOD, help: "You are all set for this trip." },
  completed: { label: "Completed", tone: QUIET, help: "Thank you for travelling with us." },
  cancel_requested: { label: "Cancellation requested", tone: WAIT, help: "Our team is reviewing your request." },
  cancelled: { label: "Cancelled", tone: QUIET, help: "This booking was cancelled." },
  refunded: { label: "Refunded", tone: QUIET, help: "This booking was refunded." },
  lapsed: { label: "Not completed", tone: QUIET, help: "No payment reached us in time, so the seats were released." },
};

const TABS: { key: "all" | TripGroup; label: string }[] = [
  { key: "all", label: "All" },
  { key: "upcoming", label: "Upcoming" },
  { key: "completed", label: "Completed" },
  { key: "closed", label: "Cancelled" },
];

type Result = { account: AccountView | null } | { error: string; closed?: boolean };

async function callAccount(init?: RequestInit): Promise<Result> {
  try {
    const res = await fetch("/api/account", { cache: "no-store", ...init });
    const json = await res.json();
    return res.ok ? { account: json.account ?? null } : { error: json.error || "Something went wrong. Please try again.", closed: res.status === 403 };
  } catch {
    return { error: "Network problem. Please check your connection and try again." };
  }
}
const post = (action: "sign_in" | "unlock" | "stop_alert", value: string) =>
  callAccount({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, value }) });

export function MyTripsClient({
  booked,
  allowPhone,
  allowEmail,
  welcomeNote,
  whatsappNumber,
  alertSettings,
}: {
  /** Set when the customer arrives straight from a booking. */
  booked: string | null;
  allowPhone: boolean;
  allowEmail: boolean;
  welcomeNote: string;
  whatsappNumber: string;
  alertSettings: AlertSettings;
}) {
  // undefined = still loading, null = signed out
  const [account, setAccount] = useState<AccountView | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"all" | TripGroup>("all");
  const [openKey, setOpenKey] = useState<string | null>(booked);
  const [refreshing, setRefreshing] = useState(false);
  // Only the newest answer counts: a slow refresh must never bring back an account just signed out of.
  const request = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++request.current;
    const r = await callAccount();
    if (id !== request.current) return;
    if ("error" in r) {
      setError(r.error);
      // Switched off or paused: nothing from before stays on screen.
      if (r.closed) setAccount(undefined);
      return;
    }
    setError(null);
    setAccount(r.account);
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(first);
  }, [refresh]);

  // Keep the status current: when the customer comes back to this tab, and every minute while a payment is being checked.
  const checking = Boolean(account?.trips.some((t) => t.stage === "checking" || t.stage === "pay_now"));
  const signedIn = Boolean(account);
  useEffect(() => {
    if (!signedIn) return;
    const onShow = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onShow);
    const timer = checking ? window.setInterval(onShow, 60_000) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", onShow);
      window.clearInterval(timer);
    };
  }, [signedIn, checking, refresh]);

  const accept = (next: AccountView | null) => {
    request.current += 1;
    setError(null);
    setAccount(next);
  };

  async function signOut() {
    const r = await callAccount({ method: "DELETE" });
    if ("error" in r) return setError(r.error);
    accept(null);
    setOpenKey(null);
    setTab("all");
  }

  if (account === undefined) {
    return error ? (
      <div role="alert" className="space-y-3 rounded-2xl border border-red-300 bg-red-50 p-5 text-sm text-red-900">
        <p>{error}</p>
        <button type="button" onClick={() => void refresh()} className="btn-quiet min-h-11 px-5 text-sm">
          Try again
        </button>{" "}
        <button type="button" onClick={() => void signOut()} className="btn-quiet min-h-11 px-5 text-sm">
          Use another phone or email
        </button>
      </div>
    ) : (
      <p role="status" className="rounded-2xl bg-white/70 p-5 text-sm text-stone-600">
        Loading your trips…
      </p>
    );
  }

  if (account === null) return <SignIn booked={booked} allowPhone={allowPhone} allowEmail={allowEmail} onSignedIn={accept} />;

  const justBooked = booked ? account.trips.find((t) => t.bookingReference === booked) : undefined;
  const shown = account.trips.filter((t) => tab === "all" || t.group === tab);
  const count = (g: TripGroup) => account.trips.filter((t) => t.group === g).length;
  const locked = account.trips.filter((t) => !t.unlocked).length;

  return (
    <div className="space-y-6">
      {justBooked && <BookedMessage trip={justBooked} note={welcomeNote} />}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold text-forest-900">
            {account.firstName ? (
              <>
                <span>Hello,</span> <span data-no-translate>{account.firstName}</span>
              </>
            ) : (
              "Your trips"
            )}
          </h2>
          <p className="text-sm text-ink-900/80">
            <span>Signed in with</span> <span data-no-translate>{account.signedInAs}</span>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              await refresh();
              setRefreshing(false);
            }}
            className="btn-quiet min-h-11 px-4 text-sm"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" /> Refresh
          </button>
          <button type="button" onClick={() => void signOut()} className="btn-quiet min-h-11 px-4 text-sm">
            <LogOut className="h-4 w-4" aria-hidden="true" /> Sign out
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {error}
        </p>
      )}

      {account.messages.map((m) => (
        <p key={m} className="flex items-start gap-2 whitespace-pre-line rounded-2xl border border-stone-200 bg-white p-4 text-sm text-ink-900">
          <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-copper-600" aria-hidden="true" /> <span>{m}</span>
        </p>
      ))}

      <DateAlerts
        alerts={account.alerts ?? []}
        settings={alertSettings}
        onStop={async (tripId) => {
          const r = await post("stop_alert", tripId);
          if ("error" in r) setError(r.error);
          else accept(r.account);
        }}
      />

      {locked > 0 && <Unlock with={account.unlockWith} onUnlocked={accept} />}

      <div role="group" aria-label="Filter trips" className="flex gap-2 overflow-x-auto pb-1">
        {TABS.filter((t) => t.key === "all" || count(t.key) > 0).map((t) => (
          <button
            key={t.key}
            type="button"
            aria-pressed={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold ${
              tab === t.key ? "border-forest-900 bg-forest-900 text-cream-50" : "border-stone-300 bg-white text-forest-900 hover:border-forest-900"
            }`}
          >
            <span>{t.label}</span> <span>{t.key === "all" ? account.trips.length : count(t.key)}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-stone-200 bg-white p-6 text-center">
          <p className="text-sm text-stone-600">No trips to show here yet.</p>
          <Link href="/trips" className="btn-sunset min-h-12 px-6 text-sm">
            Explore trips
          </Link>
        </div>
      ) : (
        <ul className="space-y-7">
          {shown.map((t, i) => (
            <TripItem
              index={i}
              key={t.key}
              trip={t}
              open={openKey === t.key && t.unlocked}
              onToggle={() => setOpenKey((k) => (k === t.key ? null : t.key))}
              onChanged={() => void refresh()}
              whatsappNumber={whatsappNumber}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function BookedMessage({ trip, note }: { trip: AccountTrip; note: string }) {
  const sure = trip.stage === "confirmed" || trip.stage === "advance_paid";
  if (!sure && trip.stage !== "checking") return null;
  return (
    <div className="tk-win rounded-3xl bg-ocean p-5 text-white sm:p-8">
      {CONFETTI.map((c, i) => (
        <span key={i} aria-hidden="true" className="tk-bit" style={{ left: `${c.left}%`, background: c.colour, ["--x" as string]: `${c.drift}px`, ["--t" as string]: `${c.time}ms`, ["--d" as string]: `${c.delay}ms` }} />
      ))}
      <div className="relative grid items-center gap-6 md:grid-cols-[1fr_17rem]">
        <div role="status" className="space-y-2">
          <CheckCircle2 className="h-9 w-9" aria-hidden="true" />
          <h2 className="font-display text-3xl leading-tight font-semibold">{sure ? "Booking successful" : "Booking received successfully"}</h2>
          <p className="text-sm text-white/90">
            {sure ? "Your seats are confirmed." : "Your seats are held while our team checks the payment. This page will show Confirmed once it is done."}
          </p>
          <p className="text-sm text-white/90">Come back any time with the phone number or email you booked with. No password needed.</p>
          {note && <p className="text-sm font-semibold">{note}</p>}
        </div>
        <div className="tk-pass rounded-2xl bg-[#fffefc] p-4 text-ink-900">
          <p className="text-xs text-stone-600">Booking ID</p>
          <p className="font-mono text-2xl font-bold text-forest-900" data-no-translate>{trip.bookingReference}</p>
          <p className="mt-2 font-display text-base leading-snug font-semibold">{trip.tripTitle}</p>
          <p className="text-sm text-stone-600">{formatTripDates(trip.startDate, trip.endDate)}</p>
          <div className="tk-bars mt-3" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

/** Fixed, hand-spread pieces (no randomness while rendering). */
const CONFETTI = Array.from({ length: 34 }, (_, i) => ({
  left: (i * 37) % 100,
  drift: ((i * 53) % 120) - 60,
  time: 2200 + ((i * 211) % 1600),
  delay: 500 + ((i * 97) % 900),
  colour: ["#ff8a3d", "#ffd27a", "#7fe0d0", "#fffefc"][i % 4],
}));

function SignIn({ booked, allowPhone, allowEmail, onSignedIn }: { booked: string | null; allowPhone: boolean; allowEmail: boolean; onSignedIn: (a: AccountView | null) => void }) {
  const label = allowPhone && allowEmail ? "Phone number or email" : allowPhone ? "Phone number" : "Email";
  return (
    <div className="card-theme theme-brand mx-auto max-w-lg space-y-5 p-5 pt-6 sm:p-7 sm:pt-8">
      <div>
        <h2 className="font-display text-2xl font-semibold text-forest-900">See all your trips</h2>
        <p className="mt-1 text-sm text-ink-900/80">
          {booked ? "Your booking is saved. Enter the details you booked with to open it." : "Use what you gave when booking. Your account is already there: no sign-up, password or code."}
        </p>
      </div>
      <OneField
        label={label}
        placeholder={allowPhone ? "98765 43210" : "you@example.com"}
        inputMode={allowPhone && !allowEmail ? "tel" : allowEmail && !allowPhone ? "email" : "text"}
        autoComplete={allowPhone && !allowEmail ? "tel" : allowEmail && !allowPhone ? "email" : "username"}
        button="Open My Trips"
        onSubmit={(v) => post("sign_in", v)}
        onDone={onSignedIn}
      />
      <p className="text-sm text-stone-600">
        <span>Not booked yet?</span>{" "}
        <Link href="/trips" className="font-semibold text-forest-900 underline">
          Explore trips
        </Link>
      </p>
    </div>
  );
}

const UNLOCK_TEXT = {
  email: { label: "Email you booked with", placeholder: "you@example.com" },
  phone: { label: "Phone number you booked with", placeholder: "98765 43210" },
  reference: { label: "Booking ID", placeholder: "SAN-A1B2C3" },
} as const;

function Unlock({ with: kind, onUnlocked }: { with: AccountView["unlockWith"]; onUnlocked: (a: AccountView | null) => void }) {
  const text = UNLOCK_TEXT[kind];
  return (
    <div className="space-y-3 rounded-2xl border border-saffron-500/50 bg-[#fff7e6] p-4 sm:p-5">
      <p className="flex items-center gap-2 font-semibold text-forest-900">
        <Lock className="h-4 w-4 shrink-0" aria-hidden="true" /> Open full details
      </p>
      <p className="text-sm text-ink-900/80">
        To keep travellers&apos; details private on a new device, add one more thing from your booking. You can also enter a booking ID.
      </p>
      <OneField key={kind} label={text.label} placeholder={text.placeholder} button="Open details" onSubmit={(v) => post("unlock", v)} onDone={onUnlocked} />
    </div>
  );
}

function OneField({
  label,
  placeholder,
  button,
  inputMode,
  autoComplete = "off",
  onSubmit,
  onDone,
}: {
  label: string;
  placeholder: string;
  button: string;
  inputMode?: "tel" | "email" | "text";
  autoComplete?: string;
  onSubmit: (value: string) => Promise<Result>;
  onDone: (a: AccountView | null) => void;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const r = await onSubmit(value);
        setBusy(false);
        if ("error" in r) setError(r.error);
        else onDone(r.account);
      }}
    >
      <label className="block text-sm font-medium">
        {label}
        <input required value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} inputMode={inputMode} autoComplete={autoComplete} autoCapitalize="none" spellCheck={false} maxLength={160} className={FIELD} />
      </label>
      {error && (
        <p role="alert" className="flex items-start gap-2 text-sm text-red-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> <span>{error}</span>
        </p>
      )}
      <button type="submit" disabled={busy} className="btn-ocean min-h-12 w-full px-6 text-sm sm:w-auto">
        {busy ? "Please wait…" : button}
      </button>
    </form>
  );
}

/** Booked → payment → traveller details → trip. */
function Progress({ trip }: { trip: AccountTrip }) {
  const paid = ["advance_paid", "confirmed", "completed"].includes(trip.stage);
  const steps = [
    { label: "Booked", done: true },
    { label: trip.stage === "checking" ? "Payment being checked" : "Payment", done: paid },
    { label: "Traveller details", done: trip.travellersMissing === 0 },
    { label: "Trip day", done: trip.stage === "completed" },
  ];
  // The car waits at the last step in a row that is done.
  const firstOpen = steps.findIndex((s) => !s.done);
  const at = ((firstOpen === -1 ? steps.length : firstOpen) - 1) / (steps.length - 1);
  return (
    <div>
    <div className="tk-road" aria-hidden="true">
      <svg viewBox="0 0 48 22" className="tk-car" style={{ ["--at" as string]: `${at * 100}%` }}>
        <path fill="currentColor" d="M3 15v-4q0-2 3-2.600l6-1.400q5-5 11-5h8q6 0 10 5l2 2q3 1 3 4v2q0 2-2 2H5q-2 0-2-2z" />
        <path fill="#e9f6f8" d="M14 7.500q4-3.500 9-3.500v4H14zM25 4h6q4 0 7 4H25z" />
        <circle cx="13" cy="17" r="4" fill="#1d2624" /><circle cx="37" cy="17" r="4" fill="#1d2624" />
        <circle cx="13" cy="17" r="1.600" fill="#cfd8d5" /><circle cx="37" cy="17" r="1.600" fill="#cfd8d5" />
      </svg>
    </div>
    <ol className="mt-2 grid grid-cols-4 gap-1" aria-label="Booking progress">
      {steps.map((s) => (
        <li key={s.label} className="space-y-1.5 text-center text-xs">
          <span className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full ${s.done ? "bg-forest-900 text-cream-50" : "border-2 border-stone-300 bg-white text-stone-500"}`}>
            {s.done ? <Check className="h-4 w-4" aria-hidden="true" /> : <Clock className="h-3.5 w-3.5" aria-hidden="true" />}
          </span>
          <span className={`block ${s.done ? "font-semibold text-forest-900" : "text-stone-600"}`}>{s.label}</span>
          <span className="sr-only">{s.done ? "Done" : "Not done yet"}</span>
        </li>
      ))}
    </ol>
    </div>
  );
}

/** Turns the ticket towards a mouse pointer. Touch screens and "reduce motion" keep it flat. */
function tilt(e: React.PointerEvent<HTMLDivElement>) {
  if (e.pointerType !== "mouse" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const el = e.currentTarget;
  const box = el.getBoundingClientRect();
  const x = (e.clientX - box.left) / box.width;
  const y = (e.clientY - box.top) / box.height;
  el.dataset.tilting = "true";
  el.style.setProperty("--ry", `${((x - 0.5) * 9).toFixed(2)}deg`);
  el.style.setProperty("--rx", `${((0.5 - y) * 7).toFixed(2)}deg`);
  el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
  el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
}
function settle(e: React.PointerEvent<HTMLDivElement>) {
  const el = e.currentTarget;
  el.dataset.tilting = "false";
  el.style.setProperty("--rx", "0deg");
  el.style.setProperty("--ry", "0deg");
}

function saveToCalendar(trip: AccountTrip) {
  const day = (iso: string) => iso.replace(/-/g, "");
  const esc = (s: string) => s.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, " ");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sanchari Trips//My Trips//EN",
    "BEGIN:VEVENT",
    `UID:${trip.bookingReference}@sancharitrips.com`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
    `DTSTART;VALUE=DATE:${day(trip.startDate)}`,
    `DTEND;VALUE=DATE:${day(addDaysISO(trip.endDate, 1))}`,
    `SUMMARY:${esc(trip.tripTitle)}`,
    `DESCRIPTION:Booking ${trip.bookingReference}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${trip.bookingReference}.ics`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function countdown(trip: AccountTrip): string | null {
  if (trip.group !== "upcoming") return null;
  const days = daysBetween(istTodayISO(), trip.startDate);
  if (days > 1) return `${days} days to go`;
  if (days === 1) return "Tomorrow";
  return days === 0 ? "Today" : "On the trip now";
}

function TripItem({ index, trip, open, onToggle, onChanged, whatsappNumber }: { index: number; trip: AccountTrip; open: boolean; onToggle: () => void; onChanged: () => void; whatsappNumber: string }) {
  const stage = STAGE[trip.stage];
  const active = trip.group === "upcoming" && trip.stage !== "cancel_requested";
  const soon = countdown(trip);
  const help = whatsappNumber && trip.bookingReference ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(`Hi, I need help with my booking ${trip.bookingReference}.`)}` : null;
  return (
    <li>
      <div className="tk-scene" style={{ ["--i" as string]: Math.min(index, 6) }}>
      <div className="tk" data-quiet={trip.group === "closed"} onPointerMove={tilt} onPointerLeave={settle}>
      <div className="tk-body">
        <div className="tk-photo h-40 bg-forest-900 md:h-auto">
          {trip.tripImageUrl && (
            // Decoration beside the title; any address the owner saved works, so not next/image.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={trip.tripImageUrl} alt="" loading="lazy" className="absolute inset-0" />
          )}
        </div>
        <div className="min-w-0 space-y-4 p-4 sm:p-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${stage.tone}`}>{stage.label}</span>
              {soon && <span className="text-sm font-semibold text-copper-700">{soon}</span>}
            </div>
            <h3 className="font-display text-xl leading-snug font-semibold text-forest-900">{trip.tripTitle}</h3>
            <p className="text-sm text-ink-900/80">{formatTripDates(trip.startDate, trip.endDate, { weekday: true })}</p>
          </div>

          <p className="text-sm text-ink-900/80">{stage.help}</p>
          {trip.stage === "advance_paid" && trip.balanceDueAt && (
            <p className="text-sm font-semibold text-copper-700">{`Balance due by ${formatTripDay(trip.balanceDueAt.slice(0, 10))}`}</p>
          )}
          {active && <Progress trip={trip} />}

          <div className="flex flex-wrap gap-2">
            {trip.unlocked && (
              <button type="button" aria-expanded={open} onClick={onToggle} className="btn-ocean min-h-11 px-5 text-sm">
                {open ? "Hide details" : trip.stage === "pay_now" ? "Pay now" : active && trip.travellersMissing > 0 ? "Add traveller details" : "View details"}
                <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
              </button>
            )}
            {trip.unlocked && (trip.stage === "confirmed" || trip.stage === "advance_paid") && (
              <button type="button" onClick={() => saveToCalendar(trip)} className="btn-quiet min-h-11 px-4 text-sm">
                <CalendarPlus className="h-4 w-4" aria-hidden="true" /> Add to calendar
              </button>
            )}
            {help && trip.group === "upcoming" && (
              <a href={help} target="_blank" rel="noopener noreferrer" className="btn-quiet min-h-11 px-4 text-sm">
                <MessageCircle className="h-4 w-4" aria-hidden="true" /> Get help
              </a>
            )}
            {trip.group !== "upcoming" && trip.tripSlug && (
              <Link href={`/trips/${trip.tripSlug}`} className="btn-quiet min-h-11 px-4 text-sm">
                Book again <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
        <div className="tk-stub flex flex-col justify-between gap-4 p-4 sm:p-5">
          <dl className="grid grid-cols-3 gap-3 text-sm md:grid-cols-1">
            <div>
              <dt className="text-xs text-stone-600">Seats</dt>
              <dd className="font-semibold">{trip.bookingMode === "private_vehicle" ? "Whole car" : trip.seats}</dd>
            </div>
            <div>
              <dt className="text-xs text-stone-600">Paid</dt>
              <dd className="font-semibold">{formatINR(trip.paidPaise)}</dd>
            </div>
            <div>
              <dt className="text-xs text-stone-600">{trip.refundedPaise > 0 ? "Refunded" : active ? "Still to pay" : "Total"}</dt>
              <dd className="font-semibold">{formatINR(trip.refundedPaise > 0 ? trip.refundedPaise : active ? trip.duePaise : trip.totalPaise)}</dd>
            </div>
          </dl>
          <div>
            {trip.bookingReference && (
              <>
                <p className="text-xs text-stone-600">Booking ID</p>
                <p className="font-mono text-base font-bold text-forest-900" data-no-translate>{trip.bookingReference}</p>
              </>
            )}
            <div className="tk-bars mt-2" aria-hidden="true" />
          </div>
        </div>
      </div>
      <div className="tk-shine" aria-hidden="true" />
      </div>
      </div>
      {open && trip.bookingReference && trip.email && (
        <div className="mt-4">
          <BookingLookupClient embedded initialRef={trip.bookingReference} initialEmail={trip.email} onChanged={onChanged} />
        </div>
      )}
    </li>
  );
}

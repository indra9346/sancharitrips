"use client";

import { ArrowRight, CheckCircle2, MessageCircle, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { cssUrl, emblemUrl, fallingPieces, garlandArt } from "@/lib/festival-art";
import { popupDue, popupEnquiryMessage, type FestivalTheme } from "@/lib/festival-theme";
import { festivalVars } from "./FestivalBanner";
import { FestivalPicture } from "./FestivalPicture";

const SEEN = (id: string) => `festival-popup:${id}`;
const FIELD = "mt-1 block w-full min-h-12 rounded-xl border border-stone-300 bg-white px-3.5 text-base text-ink-900 placeholder:text-stone-500 focus:border-[color:var(--fest-from)] focus:outline-2 focus:outline-offset-1 focus:outline-[color:var(--fest-from)]";
const LABEL = "text-sm font-semibold text-ink-900";

/** The card itself. Admin shows this very component as its preview (`preview` sends nothing). */
export function FestivalPopupCard({
  theme,
  whatsappUrl,
  onClose,
  onSent,
  closeRef,
  titleId,
  preview = false,
}: {
  theme: FestivalTheme;
  whatsappUrl: string | null;
  onClose: () => void;
  onSent?: () => void;
  closeRef?: React.RefObject<HTMLButtonElement | null>;
  titleId: string;
  preview?: boolean;
}) {
  const p = theme.popup;
  const [fullName, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [people, setPeople] = useState("");
  const [dates, setDates] = useState("");
  const [website, setWebsite] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const garland = garlandArt(theme.decor.garland === "custom" ? "none" : theme.decor.garland, theme.colors, "");
  const emblem = emblemUrl(theme, 128);
  const dots = fallingPieces(theme.decor.falling === "custom" ? "none" : theme.decor.falling, theme.colors, "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (preview || busy) return;
    const digits = phone.replace(/\D/g, "").replace(/^(91|0)(?=[6-9]\d{9}$)/, "");
    if (fullName.trim().length < 2) return setError("Enter your name.");
    if (!/^[6-9]\d{9}$/.test(digits)) return setError("Enter a 10-digit Indian mobile number.");
    setBusy(true);
    setError(null);
    try {
      const size = Number(people);
      const res = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "general",
          fullName,
          phone: digits,
          email: "",
          tripId: null,
          preferredDates: dates,
          groupSize: people.trim() && size >= 1 && size <= 60 ? Math.round(size) : null,
          message: popupEnquiryMessage(theme.name, chosen),
          website,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return setError(json.error || "Could not send. Please WhatsApp us instead.");
      setSent(true);
      onSent?.();
      trackEvent("generate_lead", { source: "festival_popup", theme: theme.id });
    } catch {
      setError("Network problem — please try again.");
    } finally {
      setBusy(false);
    }
  }

  const goClass = "fest-go inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-full px-6 text-base font-bold text-white shadow-lg transition disabled:opacity-70";
  return (
    <div className="bg-[#fffefc]" style={festivalVars(theme)}>
      <div className={`fest-head relative overflow-hidden px-5 text-white sm:px-7 ${p.media.url ? "pb-5" : "pt-14 pb-6"}`}>
        {p.media.url && (
          <div className="relative -mx-5 mb-4 aspect-[16/9] sm:-mx-7">
            <FestivalPicture media={p.media} sizes="(min-width: 640px) 480px, 100vw" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-[linear-gradient(180deg,transparent,var(--fest-from))]" />
          </div>
        )}
        {!p.media.url &&
          dots.length > 0 &&
          [6, 21, 44, 63, 82, 93].map((x, i) => (
            <i key={x} aria-hidden="true" className="absolute block bg-contain bg-no-repeat opacity-45" style={{ left: `${x}%`, top: `${[58, 30, 78, 40, 66, 24][i]}%`, width: 12 + (i % 3) * 4, height: 12 + (i % 3) * 4, backgroundImage: cssUrl(dots[i % dots.length]) }} />
          ))}
        {garland && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 bg-repeat-x" style={{ height: garland.height, backgroundImage: cssUrl(garland.tile), backgroundSize: `${garland.width}px ${garland.height}px` }} />
        )}
        <div className="relative flex items-end justify-between gap-3">
          <div className="min-w-0 space-y-2.5">
            {p.badge && <p className="inline-block rounded-full bg-white px-3 py-1 text-xs font-bold text-[color:var(--fest-from)]">{p.badge}</p>}
            <h2 id={titleId} className="font-display text-[1.75rem] leading-[1.12] font-semibold text-white">
              {p.title}
            </h2>
          </div>
          {emblem && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={emblem} alt="" aria-hidden="true" className="pointer-events-none h-20 w-20 shrink-0 object-contain drop-shadow-lg" />
          )}
        </div>
        {p.text && <p className="relative mt-2 text-[0.95rem] leading-relaxed text-white/95">{p.text}</p>}
        <button ref={closeRef} type="button" aria-label="Close" onClick={onClose} className="absolute top-3 right-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-ink-900 shadow">
          <X className="h-4.5 w-4.5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-7">
        {sent ? (
          <div role="status" className="flex items-start gap-3 py-2">
            <CheckCircle2 className="mt-0.5 h-7 w-7 shrink-0 text-forest-700" aria-hidden="true" />
            <div>
              <p className="font-display text-xl font-semibold text-ink-900">{p.thanksTitle}</p>
              {p.thanksText && <p className="mt-1 text-sm leading-relaxed text-stone-600">{p.thanksText}</p>}
            </div>
          </div>
        ) : p.form ? (
          <form onSubmit={submit} noValidate className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={LABEL}>Your name</span>
                <input className={FIELD} value={fullName} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={120} required />
              </label>
              <label className="block">
                <span className={LABEL}>Mobile number</span>
                <input className={FIELD} value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" maxLength={16} required />
              </label>
              {p.askPeople && (
                <label className="block">
                  <span className={LABEL}>How many people?</span>
                  <input className={FIELD} value={people} onChange={(e) => setPeople(e.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={2} />
                </label>
              )}
              {p.askDates && (
                <label className="block">
                  <span className={LABEL}>Which dates?</span>
                  <input className={FIELD} value={dates} onChange={(e) => setDates(e.target.value)} maxLength={120} />
                </label>
              )}
            </div>
            {p.chips.length > 0 && (
              <fieldset>
                <legend className={LABEL}>{p.chipsLabel}</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {p.chips.map((c) => {
                    const on = chosen.includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setChosen((x) => (on ? x.filter((y) => y !== c) : [...x, c]))}
                        className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition ${on ? "border-[color:var(--fest-from)] bg-[color:var(--fest-from)] text-white" : "border-stone-300 bg-white text-ink-900 hover:border-[color:var(--fest-from)]"}`}
                      >
                        {c}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {/* Real people never see or fill this. */}
            <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0" />
            {error && (
              <p role="alert" className="rounded-xl bg-[#fdecec] px-3 py-2 text-sm font-semibold text-[#9b1c1c]">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className={goClass}>
              {busy ? "Sending…" : p.buttonLabel}
            </button>
          </form>
        ) : p.buttonUrl.startsWith("/") ? (
          <Link href={p.buttonUrl} onClick={onClose} className={goClass}>
            {p.buttonLabel}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        ) : (
          <a href={p.buttonUrl} target="_blank" rel="noopener noreferrer" onClick={onClose} className={goClass}>
            {p.buttonLabel}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        )}

        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm font-semibold">
          {p.whatsapp && whatsappUrl && (
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-[#12603e] underline-offset-4 hover:underline">
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>{p.whatsappLabel}</span>
            </a>
          )}
          {p.linkLabel && p.linkUrl && (
            <Link href={p.linkUrl} onClick={onClose} className="inline-flex min-h-11 items-center gap-1 text-ink-900 underline-offset-4 hover:underline">
              <span>{p.linkLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
          <button type="button" onClick={onClose} className="min-h-11 text-stone-600 underline-offset-4 hover:underline">
            {sent ? "Close" : p.laterLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Shows the theme's pop-up once it is due. It waits for the owner's delay, never opens over the
 * booking form, typing, the chat guide or another dialog, and while it is waiting or open the offer
 * pop-up holds back (html[data-fest-popup], see PromoPopup), so a visitor never gets two at once.
 */
export function FestivalPopup({ theme, whatsappUrl }: { theme: FestivalTheme; whatsappUrl: string | null }) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  const { delaySeconds, repeat } = theme.popup;

  useEffect(() => {
    let seen: string | null;
    try {
      seen = localStorage.getItem(SEEN(theme.id));
      // "Every visit" means once per visit, not on every page of it.
      if (repeat === "visit" && sessionStorage.getItem(SEEN(theme.id))) return;
    } catch {
      return; // storage blocked: don't risk showing it on every page
    }
    if (!popupDue(repeat, seen, Date.now())) return;
    const root = document.documentElement;
    root.dataset.festPopup = "true";
    let timer = 0;
    const show = () => {
      if (window.location.hash === "#book" || document.activeElement?.matches("input, textarea, select") || document.querySelector('[data-chat-window], [role="dialog"][aria-modal="true"]')) {
        timer = window.setTimeout(show, 8000);
        return;
      }
      setOpen(true);
      try {
        localStorage.setItem(SEEN(theme.id), String(Date.now()));
        sessionStorage.setItem(SEEN(theme.id), "1");
      } catch {
        /* ignore */
      }
    };
    timer = window.setTimeout(show, delaySeconds * 1000);
    return () => {
      window.clearTimeout(timer);
      delete root.dataset.festPopup;
    };
  }, [theme.id, delaySeconds, repeat]);

  useEffect(() => {
    if (!open) return;
    const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setOpen(false);
      if (e.key !== "Tab" || !cardRef.current) return;
      // Keep the keyboard inside the pop-up while it is open.
      const items = [...cardRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([tabindex="-1"])')];
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;
  const close = () => setOpen(false);
  return (
    <div className="fixed inset-0 z-[96] flex items-end justify-center sm:items-center sm:p-4" role="presentation">
      <div aria-hidden="true" className="promo-backdrop absolute inset-0 bg-[#07251f]/60" onClick={close} />
      <div ref={cardRef} role="dialog" aria-modal="true" aria-labelledby={titleId} data-festival-popup className="promo-sheet relative max-h-[calc(100svh-1rem)] w-full max-w-lg overflow-x-hidden overflow-y-auto rounded-t-3xl shadow-2xl sm:max-h-[calc(100svh-2rem)] sm:rounded-3xl">
        <FestivalPopupCard
          theme={theme}
          whatsappUrl={whatsappUrl}
          onClose={close}
          closeRef={closeRef}
          titleId={titleId}
          onSent={() => {
            try {
              localStorage.setItem(SEEN(theme.id), "sent");
            } catch {
              /* ignore */
            }
          }}
        />
      </div>
    </div>
  );
}

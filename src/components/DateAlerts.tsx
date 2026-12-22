"use client";

import { BellRing, CalendarCheck, Hourglass, Volume2, VolumeX, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatINR } from "@/lib/currency";
import { alertSeenKey, voiceLine, type DateAlert, type SoundStyle } from "@/lib/date-alerts";
import { formatTripDates } from "@/lib/trip-dates";

export interface AlertSettings {
  sound: boolean;
  voice: boolean;
  soundStyle: SoundStyle;
  voiceEn: string;
  voiceKn: string;
  visitorControls: boolean;
}

const SEEN = "sanchari-alerts-seen";
const PREFS = "sanchari-alert-prefs";
type Prefs = { sound: boolean; voice: boolean };

const readSeen = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN) || "[]") as string[]);
  } catch {
    return new Set();
  }
};

/** A short tone made in the browser (no sound file to download). */
function chime(style: SoundStyle): Promise<void> {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return Promise.resolve();
  const ctx = new AC();
  const notes: Record<SoundStyle, [number, number][]> = {
    chime: [
      [880, 0],
      [1318.5, 0.16],
      [1760, 0.32],
    ],
    bell: [
      [659.3, 0],
      [987.8, 0.28],
    ],
    soft: [
      [523.3, 0],
      [659.3, 0.2],
    ],
  };
  return ctx.resume().then(
    () =>
      new Promise<void>((done) => {
        const t0 = ctx.currentTime + 0.02;
        for (const [hz, at] of notes[style]) {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = style === "soft" ? "sine" : "triangle";
          o.frequency.value = hz;
          g.gain.setValueAtTime(0.0001, t0 + at);
          g.gain.exponentialRampToValueAtTime(style === "soft" ? 0.12 : 0.2, t0 + at + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + (style === "bell" ? 1.1 : 0.7));
          o.connect(g).connect(ctx.destination);
          o.start(t0 + at);
          o.stop(t0 + at + 1.2);
        }
        window.setTimeout(() => {
          void ctx.close();
          done();
        }, 1300);
      })
  );
}

/** Says the line in Kannada when the page is in Kannada (and the device has a Kannada voice), else in English. */
function speak(textEn: string, textKn: string) {
  if (!("speechSynthesis" in window)) return;
  const kn = document.documentElement.lang === "kn";
  const voices = window.speechSynthesis.getVoices();
  const knVoice = voices.find((v) => v.lang.toLowerCase().startsWith("kn"));
  const enVoice = voices.find((v) => v.lang === "en-IN") ?? voices.find((v) => v.lang.startsWith("en"));
  const useKn = kn && Boolean(knVoice);
  const u = new SpeechSynthesisUtterance(useKn ? textKn : textEn);
  u.lang = useKn ? "kn-IN" : "en-IN";
  const v = useKn ? knVoice : enVoice;
  if (v) u.voice = v;
  u.rate = 0.98;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

/**
 * My Trips → "My date alerts": every trip this visitor asked to be told about (Notify me). Waiting
 * trips say so; a trip with a date open turns green with the date, seats, price and a Book button,
 * and the first time this browser sees that opening it plays a chime and speaks one line (sound and
 * voice from Admin → Customers; visitors may switch them off here). Browsers allow sound only after
 * a tap on the page, so when it is blocked a "Play the alert" button appears instead.
 */
export function DateAlerts({ alerts, settings, onStop }: { alerts: DateAlert[]; settings: AlertSettings; onStop: (tripId: string) => Promise<void> }) {
  // Read once when the panel opens (it only ever renders in the browser, after sign-in).
  const [prefs, setPrefs] = useState<Prefs>(() => {
    try {
      const p = typeof window === "undefined" ? {} : (JSON.parse(localStorage.getItem(PREFS) || "{}") as Partial<Prefs>);
      return { sound: p.sound !== false, voice: p.voice !== false };
    } catch {
      return { sound: true, voice: true };
    }
  });
  const [blocked, setBlocked] = useState<DateAlert | null>(null);
  const [stopping, setStopping] = useState<string | null>(null);
  const played = useRef(false);


  const soundOn = settings.sound && (!settings.visitorControls || prefs.sound);
  const voiceOn = settings.voice && (!settings.visitorControls || prefs.voice);

  async function announce(a: DateAlert): Promise<boolean> {
    try {
      if (soundOn) await chime(settings.soundStyle);
      if (voiceOn) speak(voiceLine(settings.voiceEn, a.tripTitle), voiceLine(settings.voiceKn, a.tripTitle));
      return true;
    } catch {
      return false;
    }
  }

  // New openings: announce once per opening in this browser.
  useEffect(() => {
    if (played.current) return;
    const seen = readSeen();
    const fresh = alerts.filter((a) => a.open && !seen.has(alertSeenKey(a)));
    if (fresh.length === 0) return;
    played.current = true;
    const mark = () => {
      for (const a of fresh) seen.add(alertSeenKey(a));
      try {
        localStorage.setItem(SEEN, JSON.stringify([...seen].slice(-200)));
      } catch {
        /* ignore */
      }
    };
    if (!soundOn && !voiceOn) return mark();
    const probe = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const allowed = probe.state === "running";
    void probe.close();
    if (allowed || !soundOn) {
      void announce(fresh[0]).then(mark);
    } else {
      window.setTimeout(() => setBlocked(fresh[0]), 0);
      mark();
    }
    // Run once with the first list; later refreshes do not repeat the sound.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alerts]);

  const save = (next: Prefs) => {
    setPrefs(next);
    try {
      localStorage.setItem(PREFS, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  if (alerts.length === 0) return null;
  return (
    <section aria-labelledby="date-alerts" className="space-y-3 rounded-3xl border border-[#b9e3c6] bg-[linear-gradient(160deg,#f2fbf5,#fffefc)] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="date-alerts" className="inline-flex items-center gap-2 font-display text-xl font-semibold text-forest-900">
          <BellRing className="h-5 w-5 text-copper-600" aria-hidden="true" />
          My date alerts
        </h2>
        {settings.visitorControls && (settings.sound || settings.voice) && (
          <div role="group" aria-label="Alert sound" className="flex flex-wrap gap-2">
            {settings.sound && (
              <button type="button" aria-pressed={prefs.sound} onClick={() => save({ ...prefs, sound: !prefs.sound })} className="btn-quiet min-h-10 px-3 text-xs">
                {prefs.sound ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
                {prefs.sound ? "Sound on" : "Sound off"}
              </button>
            )}
            {settings.voice && (
              <button type="button" aria-pressed={prefs.voice} onClick={() => save({ ...prefs, voice: !prefs.voice })} className="btn-quiet min-h-10 px-3 text-xs">
                {prefs.voice ? "Voice on" : "Voice off"}
              </button>
            )}
          </div>
        )}
      </div>

      {blocked && (
        <button
          type="button"
          onClick={() => {
            void announce(blocked);
            setBlocked(null);
          }}
          className="btn-sunset min-h-11 w-full px-4 text-sm"
        >
          <BellRing className="h-4 w-4" aria-hidden="true" /> New dates are open: play the alert
        </button>
      )}

      <ul className="space-y-2.5">
        {alerts.map((a) => (
          <li key={a.tripId} className={`space-y-2.5 rounded-2xl border p-3 ${a.open ? "border-[#8fd3a8] bg-white shadow-[0_8px_20px_-14px_rgb(18_96_62/0.6)]" : "border-stone-200 bg-white/80"}`}>
            <div className="flex items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.imageUrl} alt="" loading="lazy" className="h-14 w-20 shrink-0 rounded-xl object-cover sm:h-16 sm:w-24" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-display text-base leading-snug font-semibold text-forest-900">{a.tripTitle}</p>
                {a.open ? (
                  <p className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#dcf3e3] px-2.5 py-0.5 text-xs font-bold text-[#12603e]">
                    <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" /> New dates open
                  </p>
                ) : (
                  <p className="text-xs font-semibold text-stone-600">Waiting for new dates</p>
                )}
              </div>
              <button
                type="button"
                disabled={stopping === a.tripId}
                onClick={async () => {
                  setStopping(a.tripId);
                  await onStop(a.tripId);
                  setStopping(null);
                }}
                aria-label={`Stop the alerts for ${a.tripTitle}`}
                title="Stop these alerts"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-stone-600 hover:bg-stone-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {a.open && a.next ? (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <p className="text-sm text-ink-900">
                  <span className="font-semibold">{formatTripDates(a.next.startDate, a.next.endDate)}</span> · <span>{a.next.seatsLabel}</span> · <span>{`From ${formatINR(a.fromPaise)}`}</span>
                </p>
                <Link href={`/trips/${a.tripSlug}?date=${a.next.departureId}#book`} className="btn-sunset min-h-11 whitespace-nowrap px-6 text-sm">
                  Book now
                </Link>
              </div>
            ) : (
              <p className="flex items-start gap-1.5 text-sm text-stone-600">
                <Hourglass className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> We tell you here and on WhatsApp the moment a date opens.
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

"use client";

import { MessageCircle } from "lucide-react";
import { createContext, useContext } from "react";

type Pause = { whatsappUrl: string | null };
const PauseContext = createContext<Pause | null>(null);

/** Set by the store layout while online booking and the forms are closed (lib/maintenance.ts). */
export function BookingPauseProvider({ paused, whatsappUrl, children }: { paused: boolean; whatsappUrl: string | null; children: React.ReactNode }) {
  return <PauseContext.Provider value={paused ? { whatsappUrl } : null}>{children}</PauseContext.Provider>;
}

export const useBookingPause = () => useContext(PauseContext);

/** The same WhatsApp chat, with a first message about this trip. */
function chatLink(url: string, about?: string): string {
  if (!about) return url;
  return `${url.split("?")[0]}?text=${encodeURIComponent(`Hi Sanchari team, I would like to book ${about}.`)}`;
}

/** Stands where a form would be: the form needs the database, WhatsApp does not. */
export function PausedCard({ pause, about, title, compact = false }: { pause: Pause; about?: string; title: string; compact?: boolean }) {
  return (
    <div data-paused-card="" className={`rounded-3xl border border-stone-200 bg-white shadow-[var(--shadow-soft)] ${compact ? "p-4" : "p-6"}`}>
      <h2 className="font-display text-xl font-semibold text-forest-900">{title}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-stone-600">Message us on WhatsApp and our team will plan the date and seats with you.</p>
      {pause.whatsappUrl && (
        <a href={chatLink(pause.whatsappUrl, about)} target="_blank" rel="noopener noreferrer" className="btn-sunset mt-4 min-h-12 w-full px-5 text-base">
          <MessageCircle className="h-5 w-5" aria-hidden="true" /> <span>WhatsApp us</span>
        </a>
      )}
    </div>
  );
}

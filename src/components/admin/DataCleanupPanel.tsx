"use client";

import { AlertTriangle, BellRing, CheckCircle2, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Kind = "expired_bookings" | "past_empty_dates" | "old_enquiries" | "old_audit";
type Item = { kind: Kind; count: number; alert: boolean };

const INFO: Record<Kind, { title: string; why: string; safe: string }> = {
  expired_bookings: {
    title: "Unpaid expired bookings",
    why: "Bookings that were started but never paid, so the seats went back on sale.",
    safe: "Only bookings with nothing paid and no payment record are removed.",
  },
  past_empty_dates: {
    title: "Past dates with no bookings",
    why: "Trip dates that have ended without a single booking. They are never shown on the website.",
    safe: "Dates with any booking or waitlist are always kept.",
  },
  old_enquiries: {
    title: "Closed enquiries older than 6 months",
    why: "Questions from the website that were answered and closed long ago.",
    safe: "Open enquiries and anything newer than 6 months stay.",
  },
  old_audit: {
    title: "Old audit log entries",
    why: "The audit log records every change made in Admin. Old entries are rarely needed.",
    safe: "Only entries older than the period you pick are removed; recent ones always stay, and the clean-up itself is recorded.",
  },
};
const KEEP = [
  { days: 90, label: "3 months" },
  { days: 180, label: "6 months" },
  { days: 365, label: "12 months" },
] as const;

/**
 * Admin → Server details → Data clean-up. Shows what can safely be removed (a red "Alert" when it
 * has piled up), and removes it after a confirmation. Only the owner can delete; staff see counts.
 */
export function DataCleanupPanel({ isOwner }: { isOwner: boolean }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [keep, setKeep] = useState<number>(180);
  const [busy, setBusy] = useState<Kind | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/admin/cleanup?keep=${keep}`, { cache: "no-store" });
      const j = (await r.json()) as { items?: Item[]; error?: string };
      if (!r.ok || !j.items) throw new Error(j.error || "Could not check the data.");
      setItems(j.items);
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : "Could not check the data." });
    }
  }, [keep]);
  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  async function clean(it: Item) {
    const info = INFO[it.kind];
    const extra = it.kind === "old_audit" ? ` (older than ${KEEP.find((k) => k.days === keep)?.label})` : "";
    if (!window.confirm(`Delete ${it.count} ${info.title.toLowerCase()}${extra}?\n\n${info.safe}\n\nThis cannot be undone.`)) return;
    setBusy(it.kind);
    setNote(null);
    try {
      const r = await fetch("/api/admin/cleanup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: it.kind, keep, confirm: "DELETE" }) });
      const j = (await r.json()) as { deleted?: number; error?: string };
      if (!r.ok) throw new Error(j.error || "Could not clean up.");
      setNote({ ok: true, text: `Removed ${j.deleted ?? 0}. The clean-up is recorded in the audit log.` });
      await load();
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : "Could not clean up." });
    } finally {
      setBusy(null);
    }
  }

  const alerts = items?.filter((i) => i.alert).length ?? 0;

  return (
    <section aria-labelledby="cleanup-card" className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="cleanup-card" className="inline-flex items-center gap-2 font-display text-xl font-semibold text-ink-900">
            <Trash2 className="h-5 w-5 text-forest-700" aria-hidden="true" /> Data clean-up
            {alerts > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#fde3e6] px-2 py-0.5 text-xs font-bold text-[#a3263a]">
                <BellRing className="h-3 w-3" aria-hidden="true" /> {alerts} {alerts === 1 ? "alert" : "alerts"}
              </span>
            )}
          </h2>
          <p className="mt-1 text-sm text-stone-600">Keeps the database tidy and fast. Paid bookings, payments, trips and open dates are never touched.</p>
        </div>
        <button type="button" onClick={() => void load()} className="btn-quiet min-h-10 px-4 text-sm">
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Check again
        </button>
      </div>

      {note && (
        <p role={note.ok ? "status" : "alert"} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${note.ok ? "bg-[#dcf3e3] text-[#12603e]" : "bg-[#fde3e6] text-[#a3263a]"}`}>
          {note.ok ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : <AlertTriangle className="h-4 w-4" aria-hidden="true" />} {note.text}
        </p>
      )}

      {items === null ? (
        <p className="text-sm text-stone-600">Checking…</p>
      ) : (
        <ul className="space-y-2">
          {items.map((it) => {
            const info = INFO[it.kind];
            return (
              <li key={it.kind} className={`rounded-xl border px-3 py-3 ${it.alert ? "border-[#f3b8c0] bg-[#fff6f7]" : "border-stone-200 bg-[#fafaf8]"}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-ink-900">
                      {info.title}
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${it.count === 0 ? "bg-[#dcf3e3] text-[#12603e]" : it.alert ? "bg-[#fde3e6] text-[#a3263a]" : "bg-[#fff1d6] text-[#8a5a00]"}`}>
                        {it.count === 0 ? "Nothing to clean" : `${it.count.toLocaleString("en-IN")} can go`}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-stone-600">
                      {info.why} {info.safe}
                    </p>
                    {it.kind === "old_audit" && (
                      <label className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-ink-900">
                        Keep the last
                        <select value={keep} onChange={(e) => setKeep(Number(e.target.value))} className="min-h-9 rounded-lg border border-stone-300 bg-white px-2 text-sm">
                          {KEEP.map((k) => (
                            <option key={k.days} value={k.days}>
                              {k.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                  {isOwner && it.count > 0 && (
                    <button type="button" disabled={busy !== null} onClick={() => void clean(it)} className="btn-quiet min-h-10 px-4 text-sm text-[#a3263a] disabled:opacity-50">
                      <Trash2 className="h-4 w-4" aria-hidden="true" /> {busy === it.kind ? "Deleting…" : `Delete ${it.count.toLocaleString("en-IN")}`}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!isOwner && <p className="text-xs text-stone-600">Only the owner can delete. Ask the owner to run a clean-up.</p>}
    </section>
  );
}

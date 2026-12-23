"use client";

import { Button } from "@astryxdesign/core/Button";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { AlertTriangle, CheckCircle2, Construction, CreditCard, Database, ExternalLink, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Notice, useAdminContent } from "@/components/admin/kit";
import { localISODate } from "@/lib/dates";
import { FREE_LIMITS, PRO_LIMITS, mergeHosting, nextRenewal, usageShare, type HostingSettings } from "@/lib/hosting";
import { MAX_MAINTENANCE_MESSAGE, MAX_MAINTENANCE_TITLE, backLine, type MaintenanceMode, type MaintenanceSettings } from "@/lib/maintenance";

type Editor = ReturnType<typeof useAdminContent>;
type Health = { ok: boolean; ms: number; quota?: boolean; message?: string; at: number; rows?: { label: string; count: number }[] } | null;

/**
 * Admin → Overview → Database & hosting. Checks every few minutes that Supabase answers (red
 * warning when it does not), shows the usage the owner last read in Supabase against the plan's
 * limits, the monthly renewal, and opens Supabase's own usage and billing pages in one tap.
 */
export function HostingCard({ editor, canEdit, refreshTick = 0 }: { editor: Editor; canEdit: boolean; refreshTick?: number }) {
  const saved = useMemo(() => mergeHosting((editor.content?.settings as { hosting?: unknown } | undefined)?.hosting), [editor.content]);
  const [draft, setDraft] = useState<HostingSettings | null>(null);
  const h = draft ?? saved;
  const [health, setHealth] = useState<Health>(null);
  const [storage, setStorage] = useState<{ bytes: number; files: number; at: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  /** When each backup copy was last saved (lib/data/backup.ts). */
  const [backup, setBackup] = useState<{ configured: boolean; copies: { name: string; savedAt: string | null }[] } | null>(null);
  useEffect(() => {
    let live = true;
    void fetch("/api/admin/backup", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => live && j && setBackup(j))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [refreshTick]);

  const check = useCallback(async (withStorage = false) => {
    try {
      const r = await fetch(`/api/admin/health${withStorage ? "?storage=1" : ""}`, { cache: "no-store" });
      if (r.status === 403) return setHealth({ ok: false, ms: 0, message: "Could not check: please sign in to Admin again.", at: Date.now() });
      const j = (await r.json()) as { ok: boolean; ms: number; quota?: boolean; message?: string; rows?: { label: string; count: number }[]; storage?: { bytes: number; files: number } | null };
      setHealth({ ok: Boolean(j.ok), ms: Number(j.ms) || 0, quota: Boolean(j.quota), message: j.message || "Supabase answered with an error.", at: Date.now(), rows: j.rows });
      if (j.storage) setStorage({ ...j.storage, at: Date.now() });
    } catch {
      setHealth({ ok: false, ms: 0, message: "Could not reach the website's server.", at: Date.now() });
    }
  }, []);
  useEffect(() => {
    // Live: the first check adds up storage; then every minute while this tab is open (count-only requests).
    const first = window.setTimeout(() => void check(true), 0);
    const every = window.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
    };
  }, [check]);
  // Admin's Refresh button checks Supabase again too.
  useEffect(() => {
    if (!refreshTick) return;
    const t = window.setTimeout(() => void check(true), 0);
    return () => window.clearTimeout(t);
  }, [refreshTick, check]);

  const L = h.plan === "pro" ? PRO_LIMITS : FREE_LIMITS;
  const share = usageShare(h);
  const today = localISODate();
  const renew = nextRenewal(h.renewDay, today);
  const daysLeft = renew ? Math.round((Date.parse(renew) - Date.parse(today)) / 86_400_000) : null;
  const liveStorage = storage ? storage.bytes / 1024 ** 3 / L.storageGb : share.storage;
  const worst = Math.max(share.egress, share.database, liveStorage);
  const edit = (patch: Partial<HostingSettings>) => {
    setNotice(null);
    setDraft({ ...h, ...patch });
  };

  const m = h.maintenance;
  const editNotice = (patch: Partial<MaintenanceSettings>) => edit({ maintenance: { ...m, ...patch } });

  async function save() {
    setBusy(true);
    const r = await editor.save("settings.save", { key: "hosting", value: { ...h, checkedOn: h.checkedOn || today } });
    setBusy(false);
    if (r.ok) {
      setDraft(null);
      setNotice({ kind: "ok", text: "Saved." });
    } else setNotice({ kind: "error", text: r.error });
  }

  const bar = (label: string, used: number, limit: number, unit: string, part: number) => (
    <div key={label}>
      <div className="flex justify-between text-xs font-semibold text-ink-900">
        <span>{label}</span>
        <span className={part >= 0.8 ? "text-[#a3263a]" : "text-stone-600"}>
          {used} / {limit} {unit}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-200">
        <div className={`h-full rounded-full ${part >= 0.8 ? "bg-[#c8264f]" : part >= 0.6 ? "bg-[#e8a20c]" : "bg-[#1f8a5b]"}`} style={{ width: `${Math.min(100, Math.round(part * 100))}%` }} />
      </div>
    </div>
  );

  return (
    <section aria-labelledby="hosting-card" className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="hosting-card" className="inline-flex items-center gap-2 font-display text-xl font-semibold text-ink-900">
            <Database className="h-5 w-5 text-forest-700" aria-hidden="true" /> Database &amp; hosting (Supabase)
          </h2>
          <p className="mt-1 text-sm text-stone-600">Trips, dates, bookings and Admin all load from Supabase. If its plan limit runs out, they stop loading.</p>
        </div>
        <Button variant="secondary" label="Check now" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void check(true)} />
      </div>

      {health === null ? (
        <p className="text-sm text-stone-600">Checking Supabase…</p>
      ) : health.ok ? (
        <p className="flex items-center gap-2 rounded-xl bg-[#dcf3e3] px-3 py-2 text-sm font-semibold text-[#12603e]">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Supabase is answering ({health.ms} ms). Checked {new Date(health.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}.
        </p>
      ) : (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-[#fde3e6] px-3 py-2 text-sm font-semibold text-[#a3263a]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {health.message} {health.quota ? "Upgrade the plan in Supabase to bring the website back." : "If this stays, open Supabase to check."}
        </p>
      )}

      {health?.ok && health.rows && (
        <div>
          <p className="text-xs font-semibold text-stone-600">Live from the database (updates every minute while Admin is open)</p>
          <ul className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {health.rows.map((r) => (
              <li key={r.label} className="rounded-xl border border-stone-200 bg-[#fafaf8] px-3 py-2">
                <span className="block font-display text-lg font-semibold text-forest-900">{r.count.toLocaleString("en-IN")}</span>
                <span className="block text-xs text-stone-600">{r.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {worst >= 0.8 && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-[#f3c0c9] bg-[#fff8f8] px-3 py-2 text-sm font-semibold text-[#a3263a]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {`You have used ${Math.round(worst * 100)}% of the ${h.plan === "pro" ? "Pro" : "free"} plan. Pay for Pro before it runs out.`}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-3">
        {bar("Egress (data sent)", h.egressGb, L.egressGb, "GB", share.egress)}
        {bar("Database size", h.databaseMb, L.databaseMb, "MB", share.database)}
        {storage
          ? bar("File storage (live)", Math.round((storage.bytes / 1024 ** 3) * 100) / 100, L.storageGb, "GB", storage.bytes / 1024 ** 3 / L.storageGb)
          : bar("File storage", h.storageGb, L.storageGb, "GB", share.storage)}
      </div>
      <p className="text-xs text-stone-600">
        {storage ? `File storage is live: ${storage.files} files in the media library. ` : ""}
        {h.checkedOn ? `Egress and database size as you read them in Supabase on ${h.checkedOn}.` : "Type egress and database size from Supabase's usage page below and save."} Only Supabase can measure those two; update them when you check Supabase.
      </p>

      <div className="space-y-1.5 rounded-xl border border-stone-200 bg-white p-3 text-sm">
        <p className="flex items-center gap-2 font-semibold text-ink-900">
          <Database className="h-4 w-4 text-forest-900" aria-hidden="true" /> Automatic backup (Vercel)
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${h.backupAuto ? "bg-[#dcf3e3] text-[#12603e]" : "bg-stone-200 text-stone-600"}`}>{h.backupAuto ? "On" : "Off"}</span>
        </p>
        <p className="text-xs text-stone-600">
          If Supabase stops answering (for example when its plan limit blocks the project), the website shows the last good copy of trips, dates, prices, offers and settings, and tells visitors that booking is paused and to WhatsApp you. It switches back to Supabase by itself the moment Supabase answers. Bookings, My Trips and Admin always need Supabase.
        </p>
        {backup && (
          <ul className="text-xs text-ink-900">
            {backup.configured
              ? backup.copies.map((c) => (
                  <li key={c.name}>
                    {`${{ trips: "Trips and dates", settings: "Website settings", promotions: "Offers" }[c.name] ?? c.name}: `}
                    {c.savedAt ? `saved ${new Date(c.savedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : "not saved yet (saved when Supabase next answers)"}
                  </li>
                ))
              : "The backup storage is not connected on this copy of the site."}
          </ul>
        )}
      </div>

      <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-3 text-sm">
        <p className="flex flex-wrap items-center gap-2 font-semibold text-ink-900">
          <Construction className="h-4 w-4 text-forest-900" aria-hidden="true" /> Maintenance notice
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${saved.maintenance.mode === "on" ? "bg-[#fde3e6] text-[#a3263a]" : saved.maintenance.mode === "auto" ? "bg-[#dcf3e3] text-[#12603e]" : "bg-stone-200 text-stone-600"}`}>
            {{ auto: "Automatic", on: "Showing now", off: "Off" }[saved.maintenance.mode]}
          </span>
        </p>
        <p className="text-xs text-stone-600">
          Automatic: the notice appears by itself when Supabase stops answering and leaves by itself, within about 5 minutes, once it answers again. It is a small strip under the menu; trips stay open to browse, and trip pages take bookings over WhatsApp.
        </p>
        {canEdit && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Selector
              label="When to show it"
              value={m.mode}
              onChange={(v) => editNotice({ mode: v as MaintenanceMode })}
              options={[
                { value: "auto", label: "Automatically, when Supabase stops (recommended)" },
                { value: "on", label: "Show it now" },
                { value: "off", label: "Never show it" },
              ]}
            />
            <div>
              <label htmlFor="maintenance-back" className="block text-sm font-medium text-ink-900">Back by (leave empty to hide)</label>
              <input
                id="maintenance-back"
                type="date"
                value={m.backBy}
                onChange={(e) => editNotice({ backBy: e.target.value })}
                className="mt-1 min-h-10 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
              />
              <p className="mt-1 text-xs text-stone-600">{m.backBy ? `Visitors read: ${backLine(m.backBy)}` : "No day is shown."}</p>
            </div>
            <TextInput label="Heading" value={m.title} onChange={(v) => editNotice({ title: v.slice(0, MAX_MAINTENANCE_TITLE) })} />
            <TextArea label="Message" rows={2} value={m.message} onChange={(v) => editNotice({ message: v.slice(0, MAX_MAINTENANCE_MESSAGE) })} />
            {m.mode === "on" && (
              <Switch
                label="Also pause online booking"
                description="Bookings and enquiries go to your WhatsApp while the notice shows."
                value={m.pauseBooking}
                onChange={(v) => editNotice({ pauseBooking: v })}
              />
            )}
            <div className="flex items-end gap-3 sm:col-span-2">
              <Button variant="primary" label={busy ? "Saving…" : "Save notice"} isDisabled={busy || !draft} onClick={() => void save()} />
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <a href={`${h.orgUrl}/usage`} target="_blank" rel="noopener noreferrer" className="btn-quiet min-h-11 px-4 text-sm">
          <ExternalLink className="h-4 w-4" aria-hidden="true" /> See usage in Supabase
        </a>
        <a href={`${h.orgUrl}/billing`} target="_blank" rel="noopener noreferrer" className="btn-sunset min-h-11 px-5 text-sm">
          <CreditCard className="h-4 w-4" aria-hidden="true" /> {h.plan === "pro" ? "Pay or manage the plan" : "Upgrade to Pro ($25 a month)"}
        </a>
      </div>
      <p className="text-xs text-stone-600">
        Supabase takes payment on its own billing page by card, in US dollars (about ₹2,100–2,500 a month with exchange and bank charges). You can also add credit there to cover several months.
        {renew && daysLeft !== null && ` Next renewal: ${renew} (${daysLeft === 0 ? "today" : `in ${daysLeft} ${daysLeft === 1 ? "day" : "days"}`}).`}
      </p>

      {canEdit && (
        <details className="rounded-xl border border-stone-200 bg-[#fafaf8] p-3">
          <summary className="cursor-pointer text-sm font-semibold text-ink-900">Update the numbers and plan</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Selector label="Plan" value={h.plan} onChange={(v) => edit({ plan: v as HostingSettings["plan"] })} options={[{ value: "free", label: "Free (5 GB egress)" }, { value: "pro", label: "Pro, $25 a month (250 GB egress)" }]} />
            <Selector
              label="Renewal day each month"
              value={String(h.renewDay)}
              onChange={(v) => edit({ renewDay: Number(v) })}
              options={[{ value: "0", label: "Not set" }, ...Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: `Day ${i + 1}` }))]}
            />
            <NumberInput label="Egress used (GB)" value={h.egressGb} min={0} step={0.01} onChange={(v) => edit({ egressGb: Number(v) || 0, checkedOn: today })} />
            <NumberInput label="Database size (MB)" value={h.databaseMb} min={0} step={1} onChange={(v) => edit({ databaseMb: Number(v) || 0, checkedOn: today })} />
            <NumberInput label="File storage (GB)" value={h.storageGb} min={0} step={0.01} onChange={(v) => edit({ storageGb: Number(v) || 0, checkedOn: today })} />
            <TextInput label="Your Supabase organisation link" value={h.orgUrl} onChange={(v) => edit({ orgUrl: v.trim().replace(/\/+(usage|billing)?\/?$/, "") })} />
            <Selector
              label="When Supabase fails"
              value={h.backupAuto ? "on" : "off"}
              onChange={(v) => edit({ backupAuto: v === "on" })}
              options={[
                { value: "on", label: "Show the backup copy automatically (recommended)" },
                { value: "off", label: "Show nothing from the backup" },
              ]}
            />
          </div>
          <div className="mt-3 flex items-center gap-3">
            <Button variant="primary" label={busy ? "Saving…" : "Save"} isDisabled={busy || !draft} onClick={() => void save()} />
          </div>
        </details>
      )}
      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
    </section>
  );
}

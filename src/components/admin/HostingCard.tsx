"use client";

import { Button } from "@astryxdesign/core/Button";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Activity, AlertTriangle, ArrowDownUp, CalendarClock, CheckCircle2, Clock, Construction, Cpu, CreditCard, Database, ExternalLink, Globe, HardDrive, RefreshCw, Server, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Notice, useAdminContent } from "@/components/admin/kit";
import { localISODate } from "@/lib/dates";
import { daysUntil, mergeHosting, rupeesWithGst, urgency, type HostingSettings, type ServerBilling } from "@/lib/hosting";
import { MAX_MAINTENANCE_MESSAGE, MAX_MAINTENANCE_TITLE, backLine, type MaintenanceMode, type MaintenanceSettings } from "@/lib/maintenance";

type Editor = ReturnType<typeof useAdminContent>;
type ServerInfo = {
  memory: { totalMb: number; freeMb: number } | null;
  disk: { totalGb: number; freeGb: number } | null;
  backup: { lastAt: string; files: number; sizeMb: number } | null;
  cpu?: { load1: number; load5: number; load15: number; cores: number } | null;
  uptimeHours?: number | null;
  network?: { sentMb: number; receivedMb: number } | null;
  siteUptimeHours?: number;
};
type Health = { ok: boolean; ms: number; quota?: boolean; message?: string; at: number; rows?: { label: string; count: number }[] } | null;

/** AWS pages the owner pays and checks on (all need the owner's AWS sign-in). */
const AWS = {
  billing: "https://console.aws.amazon.com/billing/home",
  bills: "https://console.aws.amazon.com/billing/home#/bills",
  payment: "https://console.aws.amazon.com/billing/home#/paymentpreferences/paymentmethods",
  server: "https://lightsail.aws.amazon.com/ls/webapp/ap-south-1/instances/sanchari-db/metrics",
  domain: "https://dcc.godaddy.com/control/portfolio/sancharitrips.com/settings",
};

const tone = { ok: "bg-[#dcf3e3] text-[#12603e]", soon: "bg-[#fff1d6] text-[#8a5a00]", now: "bg-[#fde3e6] text-[#a3263a]" } as const;
const fmtDay = (d: string) => new Date(`${d}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
const inDays = (n: number) => (n === 0 ? "today" : n > 0 ? `in ${n} ${n === 1 ? "day" : "days"}` : `${-n} ${n === -1 ? "day" : "days"} ago`);

/**
 * Admin → Server details: the database (Supabase) and the AWS server, each on its own. Checks every minute that Supabase answers (red
 * warning when it does not), shows the usage the owner last read in Supabase against the plan's
 * limits, the monthly renewal, and opens Supabase's own usage and billing pages in one tap.
 */
export function HostingCard({ editor, canEdit, refreshTick = 0 }: { editor: Editor; canEdit: boolean; refreshTick?: number }) {
  const saved = useMemo(() => mergeHosting((editor.content?.settings as { hosting?: unknown } | undefined)?.hosting), [editor.content]);
  const [draft, setDraft] = useState<HostingSettings | null>(null);
  const h = draft ?? saved;
  const [health, setHealth] = useState<Health>(null);
  const [server, setServer] = useState<ServerInfo | null>(null);
  const [storage, setStorage] = useState<{ bytes: number; files: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const check = useCallback(async (full = false) => {
    try {
      const r = await fetch(`/api/admin/health${full ? "?storage=1" : ""}`, { cache: "no-store" });
      if (r.status === 403) return setHealth({ ok: false, ms: 0, message: "Could not check: please sign in to Admin again.", at: Date.now() });
      const j = (await r.json()) as { ok: boolean; ms: number; quota?: boolean; message?: string; rows?: { label: string; count: number }[]; storage?: { bytes: number; files: number } | null; server?: ServerInfo | null };
      setHealth({ ok: Boolean(j.ok), ms: Number(j.ms) || 0, message: j.message || "The database answered with an error.", at: Date.now(), rows: j.rows });
      if (j.storage) setStorage(j.storage);
      if (j.server) setServer(j.server);
    } catch {
      setHealth({ ok: false, ms: 0, message: "Could not reach the website's server.", at: Date.now() });
    }
  }, []);
  useEffect(() => {
    const first = window.setTimeout(() => void check(true), 0);
    const every = window.setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
    };
  }, [check]);
  useEffect(() => {
    if (!refreshTick) return;
    const t = window.setTimeout(() => void check(true), 0);
    return () => window.clearTimeout(t);
  }, [refreshTick, check]);

  const today = localISODate();
  const s = h.server;
  const freeDays = daysUntil(s.freePlanEnds, today);
  const domainDays = daysUntil(s.domainRenews, today);
  const monthlyInr = rupeesWithGst(s.monthlyUsd);
  const backupHours = server?.backup ? (Date.now() - Date.parse(server.backup.lastAt)) / 3_600_000 : null;
  const edit = (patch: Partial<HostingSettings>) => {
    setNotice(null);
    setDraft({ ...h, ...patch });
  };
  const editServer = (patch: Partial<ServerBilling>) => edit({ server: { ...s, ...patch } });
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

  const planStep = s.paidPlan
    ? { level: "ok" as const, badge: "Paid plan on", text: `Your AWS account is on a paid plan. Each month AWS sends a bill of about ₹${monthlyInr.toLocaleString("en-IN")} ($${s.monthlyUsd} + 18% GST).` }
    : freeDays !== null && freeDays < 0
      ? { level: "now" as const, badge: "Free plan ended", text: "The free plan has ended. Upgrade to a paid plan now, or AWS may close the account and the website with it." }
      : { level: urgency(freeDays), badge: freeDays === null ? "Free credit" : `Free: ${inDays(freeDays ?? 0)}`, text: `$${s.creditUsd} free credit pays the server until ${fmtDay(s.freePlanEnds)}. Before that day, tap "Upgrade to paid plan" so the website keeps running.` };

  // Advice: every reading turned into an alert with what to do (most urgent first).
  const advice: { level: "now" | "soon"; text: string; fix: string; link?: { href: string; label: string } }[] = [];
  if (health && !health.ok) advice.push({ level: "now", text: "The database is not answering.", fix: "Tap Check now in a minute. If it stays red, open Server graphs and reboot the server from Lightsail, or call your developer." });
  else if (health?.ok && health.ms > 800) advice.push({ level: "soon", text: `The database is slow (${health.ms} ms).`, fix: "Usually the server is short of memory: see the memory advice below." });
  if (server?.memory) {
    const free = server.memory.freeMb / server.memory.totalMb;
    if (free < 0.25)
      advice.push({
        level: free < 0.1 ? "now" : "soon",
        text: `Memory is ${free < 0.1 ? "almost full" : "running low"}: ${(server.memory.freeMb / 1024).toFixed(1)} GB free of ${(server.memory.totalMb / 1024).toFixed(1)} GB.`,
        fix: "The website and the database share 2 GB. Keeping it lean: run Data clean-up below, and keep photos and videos small. If it stays low or the site feels slow, move to the next Lightsail plan (4 GB, about $24 a month) from the AWS server page.",
        link: { href: AWS.server, label: "Open the AWS server" },
      });
  }
  if (server?.disk && server.disk.freeGb < 10) advice.push({ level: server.disk.freeGb < 5 ? "now" : "soon", text: `Disk space is low: ${server.disk.freeGb} GB free.`, fix: "Delete unused photos and videos in Media library and run Data clean-up below. If still low, add storage in Lightsail." });
  if (server?.cpu && server.cpu.load5 / server.cpu.cores > 0.6) advice.push({ level: server.cpu.load5 / server.cpu.cores > 0.9 ? "now" : "soon", text: "The server's processor is busy.", fix: "Check Server graphs for a spike. A steady high load means the plan is too small: move to the next Lightsail plan." , link: { href: AWS.server, label: "Server graphs" } });
  if (server && !server.backup) advice.push({ level: "now", text: "No nightly backup found.", fix: "Ask your developer to check the backup job on the server today." });
  else if (backupHours !== null && backupHours > 36) advice.push({ level: "now", text: "The last backup is more than a day old.", fix: "Ask your developer to check the nightly backup job." });
  if (!s.paidPlan && freeDays !== null && freeDays <= 30) advice.push({ level: freeDays <= 7 ? "now" : "soon", text: freeDays < 0 ? "The AWS free plan has ended." : `The AWS free credit ends ${inDays(freeDays)}.`, fix: "Upgrade to the paid plan and add a payment method (UPI, card or net banking) so the website keeps running.", link: { href: AWS.billing, label: "Upgrade and pay at AWS" } });
  if (!s.domainAutoRenew) advice.push({ level: domainDays !== null && domainDays <= 30 ? "now" : "soon", text: "Domain auto-renew is off.", fix: "Turn on auto-renew for sancharitrips.com at GoDaddy so the website address is never lost.", link: { href: AWS.domain, label: "Open GoDaddy" } });
  advice.sort((a, b) => (a.level === b.level ? 0 : a.level === "now" ? -1 : 1));

  const tile = (icon: ReactNode, label: string, value: string, sub: string, level: "ok" | "soon" | "now" = "ok") => (
    <li className="rounded-xl border border-stone-200 bg-[#fafaf8] px-3 py-2.5">
      <span className="flex items-center gap-1.5 text-xs font-semibold text-stone-600">{icon} {label}</span>
      <span className={`mt-0.5 block font-display text-lg font-semibold ${level === "now" ? "text-[#a3263a]" : level === "soon" ? "text-[#8a5a00]" : "text-forest-900"}`}>{value}</span>
      <span className="block text-xs text-stone-600">{sub}</span>
    </li>
  );

  return (
    <section aria-labelledby="hosting-card" className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="hosting-card" className="inline-flex items-center gap-2 font-display text-xl font-semibold text-ink-900">
            <Server className="h-5 w-5 text-forest-700" aria-hidden="true" /> Website &amp; database server
          </h2>
          <p className="mt-1 text-sm text-stone-600">The website, Admin, bookings and photos all run on your own server at Amazon (AWS), in Mumbai.</p>
        </div>
        <Button variant="secondary" label="Check now" icon={<RefreshCw className="h-4 w-4" />} onClick={() => void check(true)} />
      </div>

      {health !== null && (
        <div className={`space-y-2 rounded-xl border p-3 ${advice.length === 0 ? "border-[#b9e3c6] bg-[#f1faf4]" : advice.some((a) => a.level === "now") ? "border-[#f3b8c0] bg-[#fff6f7]" : "border-[#f1d59a] bg-[#fffaf0]"}`}>
          <p className="flex items-center gap-2 text-sm font-bold text-ink-900">
            {advice.length === 0 ? <CheckCircle2 className="h-4 w-4 text-[#12603e]" aria-hidden="true" /> : <AlertTriangle className="h-4 w-4 text-[#a3263a]" aria-hidden="true" />}
            {advice.length === 0 ? "Advice: nothing needs your attention" : `Advice: ${advice.length} ${advice.length === 1 ? "thing needs" : "things need"} your attention`}
          </p>
          {advice.length > 0 && (
            <ul className="space-y-2">
              {advice.map((a) => (
                <li key={a.text} className="rounded-lg bg-white/80 px-3 py-2 text-sm">
                  <span className={`mr-2 rounded-full px-2 py-0.5 text-xs font-bold ${tone[a.level]}`}>{a.level === "now" ? "Urgent" : "Soon"}</span>
                  <span className="font-semibold text-ink-900">{a.text}</span>
                  <span className="mt-1 block text-stone-700">{a.fix}</span>
                  {a.link && (
                    <a href={a.link.href} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex min-h-9 items-center gap-1 font-semibold text-copper-700 hover:underline">
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> {a.link.label}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <h3 className="flex items-center gap-2 border-t border-stone-200 pt-4 font-display text-lg font-semibold text-ink-900">
        <Database className="h-4 w-4 text-forest-700" aria-hidden="true" /> Database (Supabase, on your AWS server)
      </h3>
      {health === null ? (
        <p className="text-sm text-stone-600">Checking the server…</p>
      ) : health.ok ? (
        <p className="flex items-center gap-2 rounded-xl bg-[#dcf3e3] px-3 py-2 text-sm font-semibold text-[#12603e]">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Everything is working. Database answered in {health.ms} ms · checked {new Date(health.at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}.
        </p>
      ) : (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-[#fde3e6] px-3 py-2 text-sm font-semibold text-[#a3263a]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {health.message} If this stays for more than a few minutes, open the server page below or call your developer.
        </p>
      )}

      {health?.ok && health.rows && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {health.rows.map((r) => (
            <li key={r.label} className="rounded-xl border border-stone-200 bg-[#fafaf8] px-3 py-2">
              <span className="block font-display text-lg font-semibold text-forest-900">{r.count.toLocaleString("en-IN")}</span>
              <span className="block text-xs text-stone-600">{r.label}</span>
            </li>
          ))}
        </ul>
      )}

      {storage && (
        <p className="text-xs text-stone-600">Photos and videos stored: {storage.files.toLocaleString("en-IN")} files · {(storage.bytes / 1024 ** 3).toFixed(2)} GB</p>
      )}

      <h3 className="flex items-center gap-2 border-t border-stone-200 pt-4 font-display text-lg font-semibold text-ink-900">
        <Server className="h-4 w-4 text-forest-700" aria-hidden="true" /> AWS server (Lightsail, Mumbai)
      </h3>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {tile(
          <Cpu className="h-3.5 w-3.5" aria-hidden="true" />,
          "CPU load",
          server?.cpu ? `${Math.min(100, Math.round((server.cpu.load5 / server.cpu.cores) * 100))}%` : "—",
          server?.cpu ? `last 5 min · 1 min ${server.cpu.load1.toFixed(2)} · 15 min ${server.cpu.load15.toFixed(2)} · ${server.cpu.cores} cores` : "Shown when the site runs on the AWS server",
          server?.cpu && server.cpu.load5 / server.cpu.cores > 0.9 ? "now" : server?.cpu && server.cpu.load5 / server.cpu.cores > 0.6 ? "soon" : "ok",
        )}
        {tile(
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />,
          "Server running for",
          server?.uptimeHours != null ? (server.uptimeHours >= 48 ? `${Math.floor(server.uptimeHours / 24)} days` : `${server.uptimeHours} hours`) : "—",
          server?.siteUptimeHours != null ? `website last restarted ${server.siteUptimeHours >= 48 ? `${Math.floor(server.siteUptimeHours / 24)} days` : `${server.siteUptimeHours} hours`} ago` : "",
        )}
        {tile(
          <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />,
          "Website traffic",
          server?.network ? `${(server.network.sentMb / 1024).toFixed(2)} GB sent` : "—",
          server?.network ? `${(server.network.receivedMb / 1024).toFixed(2)} GB received since the website last restarted` : "",
        )}
      </ul>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {tile(
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />,
          "Last nightly backup",
          server?.backup ? new Date(server.backup.lastAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—",
          server?.backup ? `${server.backup.files} days kept · ${server.backup.sizeMb} MB · every night at 2:30 AM` : "Shown when the site runs on the AWS server",
          backupHours !== null && backupHours > 36 ? "now" : "ok",
        )}
        {tile(
          <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />,
          "Disk free",
          server?.disk ? `${server.disk.freeGb} GB` : "—",
          server?.disk ? `of ${server.disk.totalGb} GB${storage ? ` · ${storage.files} photos and videos` : ""}` : "",
          server?.disk && server.disk.freeGb < 5 ? "now" : server?.disk && server.disk.freeGb < 10 ? "soon" : "ok",
        )}
        {tile(
          <Database className="h-3.5 w-3.5" aria-hidden="true" />,
          "Memory free",
          server?.memory ? `${(server.memory.freeMb / 1024).toFixed(1)} GB` : "—",
          server?.memory ? `of ${(server.memory.totalMb / 1024).toFixed(1)} GB` : "",
          server?.memory && server.memory.freeMb / server.memory.totalMb < 0.1 ? "now" : server?.memory && server.memory.freeMb / server.memory.totalMb < 0.25 ? "soon" : "ok",
        )}
      </ul>

      <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-3 text-sm">
        <p className="flex items-center gap-2 font-semibold text-ink-900">
          <CreditCard className="h-4 w-4 text-forest-900" aria-hidden="true" /> Paying for the server
        </p>
        <ol className="space-y-2.5">
          <li className="flex gap-3">
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
            <div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${tone[planStep.level]}`}>{planStep.badge}</span>
              <p className="mt-1 text-ink-900">{planStep.text}</p>
            </div>
          </li>
          <li className="flex gap-3">
            <CreditCard className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
            <div>
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-bold text-stone-700">About ₹{monthlyInr.toLocaleString("en-IN")} a month</span>
              <p className="mt-1 text-ink-900">
                After the free plan, AWS bills ${s.monthlyUsd} a month plus 18% GST. Open &quot;See bills and pay&quot; once a month and pay the bill; India accounts can pay by UPI, card or net banking there. Set a card as the default in &quot;Payment methods&quot; if you prefer automatic payment.
              </p>
            </div>
          </li>
          <li className="flex gap-3">
            <Globe className="mt-0.5 h-4 w-4 shrink-0 text-forest-700" aria-hidden="true" />
            <div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${s.domainAutoRenew ? tone.ok : tone[domainDays === null ? "soon" : urgency(domainDays)]}`}>
                {s.domainAutoRenew ? "Domain auto-renew on" : domainDays === null ? "Domain: auto-renew off" : `Domain renews ${inDays(domainDays)}`}
              </span>
              <p className="mt-1 text-ink-900">
                sancharitrips.com is paid yearly at GoDaddy{s.domainRenews ? ` (next: ${fmtDay(s.domainRenews)})` : ""}. {s.domainAutoRenew ? "It renews by itself." : "Turn on auto-renew there so the website address is never lost."}
              </p>
            </div>
          </li>
        </ol>
        <div className="flex flex-wrap gap-2 pt-1">
          {!s.paidPlan && (
            <a href={AWS.billing} target="_blank" rel="noopener noreferrer" className="btn-sunset min-h-11 px-5 text-sm">
              <CreditCard className="h-4 w-4" aria-hidden="true" /> Upgrade to paid plan
            </a>
          )}
          <a href={AWS.bills} target="_blank" rel="noopener noreferrer" className={`${s.paidPlan ? "btn-sunset px-5" : "btn-quiet px-4"} min-h-11 text-sm`}>
            <ExternalLink className="h-4 w-4" aria-hidden="true" /> See bills and pay
          </a>
          <a href={AWS.payment} target="_blank" rel="noopener noreferrer" className="btn-quiet min-h-11 px-4 text-sm">
            <ExternalLink className="h-4 w-4" aria-hidden="true" /> Payment methods
          </a>
          <a href={AWS.server} target="_blank" rel="noopener noreferrer" className="btn-quiet min-h-11 px-4 text-sm">
            <Activity className="h-4 w-4" aria-hidden="true" /> Server graphs (CPU, traffic)
          </a>
          <a href={AWS.domain} target="_blank" rel="noopener noreferrer" className="btn-quiet min-h-11 px-4 text-sm">
            <ExternalLink className="h-4 w-4" aria-hidden="true" /> Domain at GoDaddy
          </a>
        </div>
        <p className="text-xs text-stone-600">These pages open in Amazon&apos;s and GoDaddy&apos;s own sites and ask for the owner&apos;s sign-in. Rupee amounts are estimates; the bill shows the exact figure.</p>
      </div>

      <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-3 text-sm">
        <p className="flex flex-wrap items-center gap-2 font-semibold text-ink-900">
          <Construction className="h-4 w-4 text-forest-900" aria-hidden="true" /> Maintenance notice
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${saved.maintenance.mode === "on" ? "bg-[#fde3e6] text-[#a3263a]" : saved.maintenance.mode === "auto" ? "bg-[#dcf3e3] text-[#12603e]" : "bg-stone-200 text-stone-600"}`}>
            {{ auto: "Automatic", on: "Showing now", off: "Off" }[saved.maintenance.mode]}
          </span>
        </p>
        <p className="text-xs text-stone-600">
          Automatic: the notice appears by itself when the database stops answering and leaves by itself, within about 5 minutes, once it answers again. It is a small strip under the menu; trips stay open to browse, and trip pages take bookings over WhatsApp.
        </p>
        {canEdit && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Selector
              label="When to show it"
              value={m.mode}
              onChange={(v) => editNotice({ mode: v as MaintenanceMode })}
              options={[
                { value: "auto", label: "Automatically, when the database stops (recommended)" },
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

      {canEdit && (
        <details className="rounded-xl border border-stone-200 bg-[#fafaf8] p-3">
          <summary className="cursor-pointer text-sm font-semibold text-ink-900">Update payment details</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="free-ends" className="block text-sm font-medium text-ink-900">AWS free plan ends</label>
              <input id="free-ends" type="date" value={s.freePlanEnds} onChange={(e) => e.target.value && editServer({ freePlanEnds: e.target.value })} className="mt-1 min-h-10 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm" />
            </div>
            <NumberInput label="Server price a month (US $, before GST)" value={s.monthlyUsd} min={1} step={1} onChange={(v) => editServer({ monthlyUsd: Number(v) || s.monthlyUsd })} />
            <Switch label="Account upgraded to a paid plan" description="Turn on after you tap Upgrade in AWS." value={s.paidPlan} onChange={(v) => editServer({ paidPlan: v })} />
            <div>
              <label htmlFor="domain-renews" className="block text-sm font-medium text-ink-900">Domain renewal day (from GoDaddy)</label>
              <input id="domain-renews" type="date" value={s.domainRenews} onChange={(e) => editServer({ domainRenews: e.target.value })} className="mt-1 min-h-10 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm" />
            </div>
            <Switch label="Domain auto-renew is on at GoDaddy" value={s.domainAutoRenew} onChange={(v) => editServer({ domainAutoRenew: v })} />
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

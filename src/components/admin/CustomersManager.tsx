"use client";

import { Button } from "@astryxdesign/core/Button";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ChevronDown, Download } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Notice, Panel, type useAdminContent } from "@/components/admin/kit";
import { CustomerAccountsForm } from "@/components/admin/SiteContentManager";
import { formatINR } from "@/lib/currency";
import { DEFAULT_CUSTOMER_ACCOUNTS, mergeCustomerAccounts, type CustomerAccountSettings, type TripStage } from "@/lib/customer-accounts";
import {
  canContain,
  emptyProfile,
  GROUP_LEVELS,
  groupPath,
  MAX_BULK_CUSTOMERS,
  MAX_CUSTOMER_MESSAGE,
  MAX_STAFF_NOTE,
  resolveControls,
  type ControlSet,
  type CustomerGroup,
  type CustomerPatch,
  type CustomerSummary,
  type GroupLevel,
} from "@/lib/customer-controls";
import type { StaffRole } from "@/lib/types";

type Data = { customers: CustomerSummary[]; groups: CustomerGroup[] };
type Run = (body: Record<string, unknown>, done: string) => Promise<boolean>;

const LEVEL: Record<GroupLevel, string> = { cluster: "Cluster", team: "Team", group: "Group" };
const STAGE: Record<TripStage, string> = {
  pay_now: "Waiting for payment",
  checking: "Payment to check",
  pay_again: "Payment not found",
  advance_paid: "Advance paid",
  confirmed: "Confirmed",
  completed: "Completed",
  cancel_requested: "Cancellation requested",
  cancelled: "Cancelled",
  refunded: "Refunded",
  lapsed: "Not completed",
};
const DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const TIME = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const day = (iso: string) => DAY.format(new Date(iso));
const SELECT = "min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-ink-900 disabled:opacity-60";
const PAUSED = "rounded-full bg-[#fdecec] px-2.5 py-1 text-xs font-semibold text-[#9b1c1c]";

/** "Cluster › Team › Group" for a menu or a line of text. */
const pathName = (id: string | null, groups: CustomerGroup[]) => groupPath(id, groups).reverse().map((g) => g.name).join(" › ");
const sortedGroups = (groups: CustomerGroup[]) => [...groups].sort((a, b) => pathName(a.id, groups).localeCompare(pathName(b.id, groups)));
/** Bookings that went ahead or still can. */
const active = (c: CustomerSummary) => c.trips.length - c.closed;

/** Admin → Customers: everyone who booked, their trips, and what My Trips shows them. */
export function CustomersManager({ role, editor, refreshTick = 0 }: { role: StaffRole; editor: ReturnType<typeof useAdminContent>; refreshTick?: number }) {
  const [data, setData] = useState<Data | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [tab, setTab] = useState<"customers" | "groups" | "everyone">("customers");
  const canEdit = role === "owner" || role === "ops";
  const site = editor.content ? mergeCustomerAccounts(editor.content.settings.customerAccounts) : DEFAULT_CUSTOMER_ACCOUNTS;

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/customers", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) return setNotice({ kind: "error", text: json.error || "Could not load customers." });
      setData(json as Data);
    } catch {
      setNotice({ kind: "error", text: "Network problem. Customers could not be loaded." });
    }
  }, []);
  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(first);
  }, [load]);
  // Admin's Refresh button: load the list again (unsaved edits elsewhere on the screen stay).
  useEffect(() => {
    if (!refreshTick) return;
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [refreshTick, load]);

  // A confirmation leaves by itself; an error stays until the next action.
  useEffect(() => {
    if (notice?.kind !== "ok") return;
    const t = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const run: Run = async (body, done) => {
    setNotice(null);
    try {
      const res = await fetch("/api/admin/customers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ kind: "error", text: json.error || "Could not save." });
        return false;
      }
      setNotice({ kind: "ok", text: done });
      await load();
      return true;
    } catch {
      setNotice({ kind: "error", text: "Network problem. Check whether it was saved before trying again." });
      return false;
    }
  };

  return (
    <Panel
      title="Customers"
      description="Everyone who booked, their trips and payments, and what My Trips shows them. Nothing here changes a booking, a payment or whether someone can book."
      actions={
        canEdit ? (
          <a href="/api/admin/customers?format=csv" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-stone-300 bg-white px-4 text-sm font-semibold text-forest-900 hover:border-forest-900">
            <Download className="h-4 w-4" aria-hidden="true" /> Download list
          </a>
        ) : undefined
      }
    >
      <div role="group" aria-label="Customer views" className="flex flex-wrap gap-2">
        {(
          [
            ["customers", "Customers"],
            ["groups", "Clusters, teams & groups"],
            ["everyone", "Everyone"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => {
              setTab(key);
              setNotice(null);
            }}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${
              tab === key ? "border-forest-900 bg-forest-900 text-white" : "border-stone-300 bg-white text-forest-900 hover:border-forest-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {!site.enabled && tab !== "everyone" && (
        <Notice kind="error">My Trips is switched off for everyone. Settings here apply once it is on again (Everyone tab).</Notice>
      )}
      {tab === "everyone" ? (
        editor.content ? (
          <CustomerAccountsForm initial={site} editor={editor} canEdit={canEdit && editor.content.editable} />
        ) : (
          <p className="text-sm text-stone-600">Loading…</p>
        )
      ) : !data ? (
        !notice && <p className="text-sm text-stone-600">Loading customers…</p>
      ) : tab === "groups" ? (
        <GroupsTab data={data} site={site} canEdit={canEdit} run={run} />
      ) : (
        <CustomersTab data={data} site={site} canEdit={canEdit} run={run} />
      )}
      {/* Stays in view however long the list is. */}
      {notice && (
        <div className="sticky bottom-3 z-10">
          <Notice kind={notice.kind}>{notice.text}</Notice>
        </div>
      )}
    </Panel>
  );
}

type Show = "all" | "upcoming" | "repeat" | "balance" | "paused" | "never_opened";
const SHOW: [Show, string][] = [
  ["all", "All customers"],
  ["upcoming", "With an upcoming trip"],
  ["repeat", "Booked more than once"],
  ["balance", "Money still to collect"],
  ["paused", "My Trips paused"],
  ["never_opened", "Never opened My Trips"],
];
const PAGE = 50;

interface TabProps {
  data: Data;
  site: CustomerAccountSettings;
  canEdit: boolean;
  run: Run;
}

function CustomersTab({ data, site, canEdit, run }: TabProps) {
  const { customers, groups } = data;
  const [q, setQ] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [inGroup, setInGroup] = useState("any");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const paused = useMemo(
    () => new Set(customers.filter((c) => !resolveControls({ ...site, enabled: true }, c.profile, groups).access).map((c) => c.key)),
    [customers, groups, site]
  );
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const digits = /^[\d\s+()-]+$/.test(s) ? s.replace(/\D/g, "") : "";
    return customers.filter((c) => {
      if (show === "upcoming" && c.upcoming === 0) return false;
      if (show === "repeat" && active(c) < 2) return false;
      if (show === "balance" && c.balancePaise === 0) return false;
      if (show === "paused" && !paused.has(c.key)) return false;
      if (show === "never_opened" && c.profile.lastSeenAt) return false;
      if (inGroup === "none" && c.profile.groupId) return false;
      if (inGroup !== "any" && inGroup !== "none" && !groupPath(c.profile.groupId, groups).some((g) => g.id === inGroup)) return false;
      if (!s) return true;
      if (digits.length >= 3 && c.phone.replace(/\D/g, "").includes(digits)) return true;
      return `${c.name} ${c.emails.join(" ")} ${c.profile.staffNote} ${c.trips.map((t) => `${t.bookingReference} ${t.tripTitle}`).join(" ")}`.toLowerCase().includes(s);
    });
  }, [customers, groups, paused, q, show, inGroup]);

  // Only customers in the filtered list are changed together: one that is filtered out is never included.
  const chosen = rows.filter((c) => picked.has(c.key)).map((c) => c.key);
  const allPicked = rows.length > 0 && chosen.length === rows.length;
  const toggle = (key: string) =>
    setPicked((p) => {
      const next = new Set(p);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const totals: [string, number][] = [
    ["Customers", customers.length],
    ["With an upcoming trip", customers.filter((c) => c.upcoming > 0).length],
    ["Booked more than once", customers.filter((c) => active(c) > 1).length],
    ["Opened My Trips", customers.filter((c) => c.profile.lastSeenAt).length],
    ["Paused", paused.size],
  ];

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {totals.map(([label, n]) => (
          <div key={label} className="flex flex-col justify-between rounded-xl border border-stone-200 bg-white p-3">
            <dt className="text-xs text-stone-600">{label}</dt>
            <dd className="text-xl font-semibold text-forest-900">{n}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px_220px]">
        <TextInput label="Search customers" isLabelHidden type="search" placeholder="Name, phone, email, booking ID or trip" value={q} onChange={setQ} />
        <select aria-label="Show" className={SELECT} value={show} onChange={(e) => setShow(e.target.value as Show)}>
          {SHOW.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select aria-label="Cluster, team or group" className={SELECT} value={inGroup} onChange={(e) => setInGroup(e.target.value)}>
          <option value="any">Any cluster, team or group</option>
          <option value="none">Not in any</option>
          <GroupOptions groups={groups} />
        </select>
      </div>
      {canEdit && rows.length > 0 && (
        <label className="inline-flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5 accent-forest-900"
            checked={allPicked}
            onChange={() => setPicked(allPicked ? new Set() : new Set(rows.map((c) => c.key)))}
          />
          {`Select all ${rows.length} in this list`}
        </label>
      )}
      {canEdit && chosen.length > 0 && <BulkBar keys={chosen} groups={groups} run={run} onDone={() => setPicked(new Set())} />}
      {rows.length === 0 ? (
        <p className="text-sm text-stone-600">{customers.length === 0 ? "No customers yet. They appear here with their first booking." : "No customers match."}</p>
      ) : (
        <ul className="space-y-3">
          {rows.slice(0, limit).map((c) => (
            <li key={c.key} className="rounded-2xl border border-stone-200 bg-white text-sm">
              <div className="flex items-start gap-3 p-4">
                {canEdit && (
                  <input type="checkbox" aria-label={`Select ${c.name}`} className="mt-1 h-5 w-5 shrink-0 accent-forest-900" checked={picked.has(c.key)} onChange={() => toggle(c.key)} />
                )}
                <button
                  type="button"
                  aria-expanded={open === c.key}
                  onClick={() => setOpen(open === c.key ? null : c.key)}
                  className="flex min-w-0 flex-1 items-start justify-between gap-3 text-left"
                >
                  <span className="min-w-0 space-y-0.5">
                    <span className="block break-words font-semibold text-forest-900">{c.name}</span>
                    <span className="block break-words text-stone-600">
                      {c.phone}, {c.emails.join(", ")}
                    </span>
                    <span className="block text-stone-600">
                      {c.upcoming} upcoming, {c.completed} completed, {c.closed} cancelled or not completed. Paid {formatINR(c.paidPaise)}
                      {c.balancePaise > 0 && <strong className="text-copper-600">, {formatINR(c.balancePaise)} to collect</strong>}
                    </span>
                    {c.profile.groupId && <span className="block text-stone-600">{pathName(c.profile.groupId, groups)}</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {paused.has(c.key) && <span className={PAUSED}>Paused</span>}
                    <ChevronDown className={`h-5 w-5 text-stone-600 ${open === c.key ? "rotate-180" : ""}`} aria-hidden="true" />
                  </span>
                </button>
              </div>
              {open === c.key && <CustomerDetail c={c} groups={groups} site={site} canEdit={canEdit} run={run} />}
            </li>
          ))}
        </ul>
      )}
      {rows.length > limit && <Button variant="secondary" label={`Show more (${rows.length - limit} left)`} onClick={() => setLimit((n) => n + PAGE)} />}
    </div>
  );
}

function GroupOptions({ groups }: { groups: CustomerGroup[] }) {
  return sortedGroups(groups).map((g) => (
    <option key={g.id} value={g.id}>
      {pathName(g.id, groups)}
    </option>
  ));
}

function BulkBar({ keys, groups, run, onDone }: { keys: string[]; groups: CustomerGroup[]; run: Run; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [group, setGroup] = useState("");
  const n = `${keys.length} customer${keys.length === 1 ? "" : "s"}`;
  const apply = async (patch: CustomerPatch, done: string) => {
    setBusy(true);
    const ok = await run({ action: "update", keys, patch }, done);
    setBusy(false);
    if (ok) onDone();
  };
  if (keys.length > MAX_BULK_CUSTOMERS) return <Notice kind="error">{`Choose at most ${MAX_BULK_CUSTOMERS} customers at a time.`}</Notice>;
  return (
    <div className="space-y-3 rounded-2xl border border-forest-900 bg-lagoon-100 p-4 text-sm">
      <p className="font-semibold text-forest-900">{n} selected</p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:w-64">
          <select aria-label="Move to" className={SELECT} value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">Move to…</option>
            <option value="none">Not in any group</option>
            <GroupOptions groups={groups} />
          </select>
        </div>
        <Button variant="primary" label="Move" isDisabled={busy || !group} onClick={() => void apply({ groupId: group === "none" ? null : group }, `${n} moved.`)} />
        <Button
          variant="secondary"
          label="Pause My Trips"
          isDisabled={busy}
          onClick={() => window.confirm(`Pause My Trips for ${n}? Their bookings stay as they are.`) && void apply({ access: false }, `My Trips paused for ${n}.`)}
        />
        <Button variant="secondary" label="Turn My Trips on" isDisabled={busy} onClick={() => void apply({ access: true }, `My Trips is on for ${n}.`)} />
        <Button
          variant="secondary"
          label="Follow group settings"
          isDisabled={busy}
          onClick={() => window.confirm(`Clear the customer's own switches for ${n}, so their group decides?`) && void apply({ access: null, showClosed: null, changeRequests: null }, `${n} now follow their group.`)}
        />
        <Button
          variant="secondary"
          label="Sign out everywhere"
          isDisabled={busy}
          onClick={() => window.confirm(`Sign ${n} out on every device?`) && void apply({ signOut: true }, `${n} signed out on every device.`)}
        />
      </div>
    </div>
  );
}

const FIELDS = [
  ["access", "My Trips", "On", "Paused"],
  ["showClosed", "Cancelled and lapsed bookings", "Shown", "Hidden"],
  ["changeRequests", "Cancel and reschedule requests online", "Allowed", "Not allowed"],
] as const;

/** The three switches and the message. An empty switch follows the level above, and says what that gives. */
function ControlFields({
  value,
  inherited,
  disabled,
  onChange,
}: {
  value: ControlSet;
  inherited: ReturnType<typeof resolveControls>;
  disabled: boolean;
  onChange: (v: ControlSet) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-3">
        {FIELDS.map(([key, label, yes, no]) => (
          <label key={key} className="flex flex-col justify-end text-sm font-semibold text-ink-900">
            {label}
            <select
              className={`${SELECT} mt-1.5 font-normal`}
              disabled={disabled}
              value={value[key] === null ? "" : String(value[key])}
              onChange={(e) => onChange({ ...value, [key]: e.target.value === "" ? null : e.target.value === "true" })}
            >
              <option value="">{`${inherited[key] ? yes : no} (same as ${inherited.from[key]})`}</option>
              <option value="true">{yes}</option>
              <option value="false">{no}</option>
            </select>
          </label>
        ))}
      </div>
      <TextArea label="Message in My Trips (optional)" rows={2} isDisabled={disabled} value={value.message} onChange={(v) => onChange({ ...value, message: v })} />
      {value.message.trim().length > MAX_CUSTOMER_MESSAGE && <Notice kind="error">{`Keep the message under ${MAX_CUSTOMER_MESSAGE} characters.`}</Notice>}
    </div>
  );
}

function CustomerDetail({ c, groups, site, canEdit, run }: { c: CustomerSummary; groups: CustomerGroup[]; site: CustomerAccountSettings; canEdit: boolean; run: Run }) {
  const p = c.profile;
  return (
    <div className="space-y-5 border-t border-stone-200 p-4">
      <p className="text-stone-600">
        {p.lastSeenAt
          ? `Last opened My Trips ${TIME.format(new Date(p.lastSeenAt))}. Signed in with phone or email ${p.signInCount} time${p.signInCount === 1 ? "" : "s"}.`
          : "Has not opened My Trips yet."}
        {c.refundedPaise > 0 && ` Refunded ${formatINR(c.refundedPaise)}.`}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-left">
          <thead className="text-xs text-stone-600">
            <tr>
              {["Booking", "Trip", "Starts", "Seats", "Status", "Paid / total"].map((h) => (
                <th key={h} className="py-1 pr-3 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {c.trips.map((t) => (
              <tr key={t.bookingReference} className="border-t border-stone-200">
                <td className="py-2 pr-3 font-mono">{t.bookingReference}</td>
                <td className="py-2 pr-3">{t.tripTitle}</td>
                <td className="whitespace-nowrap py-2 pr-3">{day(t.startDate)}</td>
                <td className="py-2 pr-3">{t.seats}</td>
                <td className="py-2 pr-3">{STAGE[t.stage]}</td>
                <td className="whitespace-nowrap py-2">
                  {formatINR(t.paidPaise)} / {formatINR(t.totalPaise)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* A saved change (here or from the bulk bar) reopens the form with the saved values. */}
      <CustomerForm
        key={JSON.stringify([p.groupId, p.access, p.showClosed, p.changeRequests, p.message, p.staffNote])}
        c={c}
        groups={groups}
        site={site}
        canEdit={canEdit}
        run={run}
      />
    </div>
  );
}

function CustomerForm({ c, groups, site, canEdit, run }: { c: CustomerSummary; groups: CustomerGroup[]; site: CustomerAccountSettings; canEdit: boolean; run: Run }) {
  const p = c.profile;
  const [f, setF] = useState<ControlSet>({ access: p.access, showClosed: p.showClosed, changeRequests: p.changeRequests, message: p.message });
  const [groupId, setGroupId] = useState(p.groupId);
  const [staffNote, setStaffNote] = useState(p.staffNote);
  const [busy, setBusy] = useState(false);
  const inherited = resolveControls({ ...site, enabled: true }, { ...emptyProfile(c.key), groupId }, groups);
  const send = async (patch: CustomerPatch, done: string) => {
    setBusy(true);
    await run({ action: "update", keys: [c.key], patch }, done);
    setBusy(false);
  };
  return (
    <div className="space-y-4">
      <label className="block text-sm font-semibold text-ink-900">
        Cluster, team or group
        <select className={`${SELECT} mt-1.5 font-normal`} disabled={!canEdit} value={groupId ?? ""} onChange={(e) => setGroupId(e.target.value || null)}>
          <option value="">Not in any</option>
          <GroupOptions groups={groups} />
        </select>
      </label>
      <ControlFields value={f} inherited={inherited} disabled={!canEdit} onChange={setF} />
      <TextArea label="Staff note (customers never see it)" rows={2} isDisabled={!canEdit} value={staffNote} onChange={setStaffNote} />
      {staffNote.trim().length > MAX_STAFF_NOTE && <Notice kind="error">{`Keep the note under ${MAX_STAFF_NOTE} characters.`}</Notice>}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" label="Save customer" isLoading={busy} onClick={() => void send({ ...f, groupId, staffNote }, `${c.name} saved.`)} />
          <Button
            variant="secondary"
            label="Sign out everywhere"
            isDisabled={busy}
            onClick={() => window.confirm(`Sign ${c.name} out on every device?`) && void send({ signOut: true }, `${c.name} signed out on every device.`)}
          />
        </div>
      )}
    </div>
  );
}

const NEW_GROUP: CustomerGroup = { id: "", name: "", level: "group", parentId: null, access: null, showClosed: null, changeRequests: null, message: "" };

function GroupsTab({ data, site, canEdit, run }: TabProps) {
  const { customers, groups } = data;
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm text-stone-600">
        A cluster holds teams and groups, and a team holds groups. A setting on a cluster reaches everyone inside it, unless their team, their group or the customer has its own.
      </p>
      {groups.length === 0 && <p className="text-sm text-stone-600">No clusters, teams or groups yet.</p>}
      <ul className="space-y-2">
        {sortedGroups(groups).map((g) => {
          const people = customers.filter((c) => groupPath(c.profile.groupId, groups).some((x) => x.id === g.id));
          const on = resolveControls({ ...site, enabled: true }, { ...emptyProfile(""), groupId: g.id }, groups).access;
          return (
            <li key={g.id} style={{ marginLeft: `${(groupPath(g.id, groups).length - 1) * 16}px` }} className="rounded-2xl border border-stone-200 bg-white text-sm">
              <button type="button" aria-expanded={open === g.id} onClick={() => setOpen(open === g.id ? null : g.id)} className="flex w-full items-center justify-between gap-3 p-4 text-left">
                <span className="min-w-0">
                  <span className="block break-words font-semibold text-forest-900">{g.name}</span>
                  <span className="block text-stone-600">
                    {LEVEL[g.level]}, {people.length} customer{people.length === 1 ? "" : "s"}, {people.reduce((n, c) => n + c.upcoming, 0)} upcoming, paid{" "}
                    {formatINR(people.reduce((n, c) => n + c.paidPaise, 0))}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {!on && <span className={PAUSED}>Paused</span>}
                  <ChevronDown className={`h-5 w-5 text-stone-600 ${open === g.id ? "rotate-180" : ""}`} aria-hidden="true" />
                </span>
              </button>
              {open === g.id && <GroupForm key={JSON.stringify(g)} group={g} groups={groups} site={site} canEdit={canEdit} run={run} onClose={() => setOpen(null)} />}
            </li>
          );
        })}
      </ul>
      {canEdit &&
        (open === "new" ? (
          <div className="rounded-2xl border border-forest-900 bg-white text-sm">
            <GroupForm group={NEW_GROUP} groups={groups} site={site} canEdit run={run} onClose={() => setOpen(null)} />
          </div>
        ) : (
          <Button variant="primary" label="Add cluster, team or group" onClick={() => setOpen("new")} />
        ))}
    </div>
  );
}

function GroupForm({ group, groups, site, canEdit, run, onClose }: { group: CustomerGroup; groups: CustomerGroup[]; site: CustomerAccountSettings; canEdit: boolean; run: Run; onClose: () => void }) {
  const [f, setF] = useState(group);
  const [busy, setBusy] = useState(false);
  const isNew = group.id === "";
  const parents = groups.filter((g) => g.id !== group.id && canContain(g.level, f.level));
  const inherited = resolveControls({ ...site, enabled: true }, { ...emptyProfile(""), groupId: f.parentId }, groups);
  return (
    <div className="space-y-4 border-t border-stone-200 p-4 first:border-t-0">
      <div className="grid gap-3 md:grid-cols-3">
        <TextInput label="Name" placeholder="Koramangala office" value={f.name} isDisabled={!canEdit} onChange={(v) => setF({ ...f, name: v })} />
        <label className="text-sm font-semibold text-ink-900">
          Level
          <select
            className={`${SELECT} mt-1.5 font-normal`}
            disabled={!canEdit}
            value={f.level}
            onChange={(e) => {
              const level = e.target.value as GroupLevel;
              const parent = groups.find((g) => g.id === f.parentId);
              setF({ ...f, level, parentId: parent && canContain(parent.level, level) ? f.parentId : null });
            }}
          >
            {GROUP_LEVELS.map((l) => (
              <option key={l} value={l}>
                {LEVEL[l]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold text-ink-900">
          Inside
          <select className={`${SELECT} mt-1.5 font-normal`} disabled={!canEdit || f.level === "cluster"} value={f.parentId ?? ""} onChange={(e) => setF({ ...f, parentId: e.target.value || null })}>
            <option value="">On its own</option>
            {sortedGroups(groups)
              .filter((g) => parents.includes(g))
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {pathName(g.id, groups)}
                </option>
              ))}
          </select>
        </label>
      </div>
      <ControlFields value={f} inherited={inherited} disabled={!canEdit} onChange={(v) => setF({ ...f, ...v })} />
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            label={isNew ? "Add" : "Save"}
            isLoading={busy}
            onClick={async () => {
              setBusy(true);
              const ok = await run({ action: "save_group", group: { ...f, id: f.id || null } }, `${f.name.trim()} saved.`);
              setBusy(false);
              if (ok && isNew) onClose();
            }}
          />
          {isNew ? (
            <Button variant="secondary" label="Cancel" onClick={onClose} />
          ) : (
            <Button
              variant="secondary"
              label="Delete"
              isDisabled={busy}
              onClick={async () => {
                if (!window.confirm(`Delete ${group.name}?`)) return;
                setBusy(true);
                await run({ action: "delete_group", id: group.id }, `${group.name} deleted.`);
                setBusy(false);
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

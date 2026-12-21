"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { DateTimeField, MoneyField, Notice, Panel, rupees, useAdminContent } from "@/components/admin/kit";
import type { AdminDepartureRow } from "@/lib/data/admin-content";
import { dateStatuses, departureCodeAgrees, seatSummary, suggestedDepartureCode, type DateStatusKey } from "@/lib/trip-facts";
import { scheduleWarnings, summarizeDates, type ScheduleDate } from "@/lib/schedule-guard";
import { addDaysISO, istInstant, localISODate, tripEndDate } from "@/lib/dates";
import type { DepartureType } from "@/lib/types";

type Editor = ReturnType<typeof useAdminContent>;

const TYPE_LABEL: Record<DepartureType, string> = {
  open_batch: "Open batch",
  women_only: "Women only",
  private_charter: "Private charter",
};

type BadgeVariant = "success" | "info" | "warning" | "error" | "neutral";

/** The same status words the website shows. Sold out and Filling fast follow the seats by themselves. */
function rowBadges(d: { status: string; seatsRemaining: number; isConfirmed: boolean }): { label: string; variant: BadgeVariant }[] {
  if (d.status === "cancelled") return [{ label: "Cancelled", variant: "error" }];
  if (d.status === "completed") return [{ label: "Completed", variant: "neutral" }];
  const look: Record<DateStatusKey, BadgeVariant> = { available: "success", confirmed: "info", filling_fast: "warning", sold_out: "neutral" };
  return dateStatuses(d).map((s) => ({ label: s.label, variant: look[s.key] }));
}

interface DepForm {
  id?: string;
  tripId: string;
  departureCode: string;
  startDate: string;
  endDate: string;
  maxCapacity: number;
  minOccupancy: number;
  departureType: DepartureType;
  bookingCutoffAt: string;
  preferenceDeadlineAt: string;
  priceOverridePaise: number | null;
  /** Optional crossed-out price for this date (blank = the trip's own offer price). Display only. */
  offerPricePaise: number | null;
  isPublished: boolean;
  /** "Confirmed departure" badge, set by hand. */
  isConfirmed: boolean;
}

/**
 * Default deadlines: bookings close 2 days before at 6 PM, comfort requests 3 days before. For a trip
 * that starts sooner than that, bookings stay open until the night before (midnight at the latest),
 * so any date from tomorrow on can be booked as soon as it is saved.
 */
export function defaultsFor(startDate: string, durationDays: number, now: number = Date.now()) {
  const steps = [istInstant(addDaysISO(startDate, -2), "18:00"), istInstant(addDaysISO(startDate, -1), "18:00"), istInstant(addDaysISO(startDate, -1), "22:00")];
  const enough = now + 2 * 60 * 60 * 1000;
  const bookingCutoffAt = steps.find((t) => Date.parse(t) > enough) ?? istInstant(startDate, "00:00");
  const usualRequests = istInstant(addDaysISO(startDate, -3), "18:00");
  return {
    endDate: tripEndDate(startDate, durationDays),
    bookingCutoffAt,
    preferenceDeadlineAt: Date.parse(usualRequests) > now ? usualRequests : bookingCutoffAt,
  };
}

export function suggestCode(slug: string, startDate: string): string {
  const letters = slug.replace(/[^a-z]/g, "").slice(0, 3).toUpperCase() || "TRP";
  const [, m, d] = startDate.split("-").map(Number);
  const mon = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"][m - 1] ?? "XXX";
  return `SAN-${letters}-${mon}${String(d).padStart(2, "0")}`;
}

export function DeparturesManager({ editor, onSeatOverride }: { editor: Editor; onSeatOverride: (body: Record<string, unknown>, ok: string) => Promise<void> }) {
  const { content } = editor;
  const [tripFilter, setTripFilter] = useState("all");
  const [showPast, setShowPast] = useState(false);
  const [editing, setEditing] = useState<DepForm | null>(null);
  const [bulk, setBulk] = useState<{ busy: boolean; notice: { kind: "ok" | "error"; text: string } | null }>({ busy: false, notice: null });
  const canEdit = Boolean(content?.editable && (content.actorRole === "owner" || content.actorRole === "ops"));

  const rows = useMemo(() => {
    if (!content) return [];
    const today = localISODate();
    const confirmed = new Set((content.settings as { confirmedDepartures?: string[] }).confirmedDepartures ?? []);
    return content.trips
      .flatMap((b) =>
        b.departures.map((d) => ({
          ...d,
          tripTitle: b.trip.title,
          tripSlug: b.trip.slug,
          durationDays: b.trip.durationDays,
          basePricePaise: b.trip.basePricePaise,
          tripOfferPricePaise: b.trip.offerPricePaise ?? null,
          tripPublished: b.trip.isPublished,
          isConfirmed: confirmed.has(d.departureId),
          seatsRemaining: Math.max(0, d.maxCapacity - d.seatsTaken),
        }))
      )
      .filter((d) => tripFilter === "all" || d.tripId === tripFilter)
      .filter((d) => showPast || d.endDate >= today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [content, tripFilter, showPast]);

  // Every date of every trip, for the notes on price and minimum.
  const allDates = useMemo<(ScheduleDate & { tripPublished: boolean })[]>(
    () =>
      (content?.trips ?? []).flatMap((b) =>
        b.departures.map((d) => ({
          departureId: d.departureId,
          tripId: d.tripId,
          tripTitle: b.trip.title,
          departureCode: d.departureCode,
          startDate: d.startDate,
          endDate: d.endDate,
          isPublished: d.isPublished,
          status: d.status,
          maxCapacity: d.maxCapacity,
          seatsTaken: d.seatsTaken,
          minOccupancy: d.minOccupancy,
          priceOverridePaise: d.priceOverridePaise,
          tripPublished: b.trip.isPublished,
        }))
      ),
    [content]
  );
  // The summary line counts exactly the rows listed below it (same trip filter, same past/future choice).
  const summary = useMemo(() => summarizeDates(rows, localISODate()), [rows]);

  if (!content) return <p className="text-sm text-stone-600">Loading dates…</p>;

  function newForm(): DepForm {
    const trip = content!.trips.find((t) => t.trip.id === tripFilter)?.trip ?? content!.trips[0]?.trip;
    const start = addDaysISO(localISODate(), 21);
    return {
      tripId: trip?.id ?? "",
      departureCode: trip ? suggestCode(trip.slug, start) : "",
      startDate: start,
      maxCapacity: 6,
      minOccupancy: 3,
      departureType: "open_batch",
      priceOverridePaise: null,
      offerPricePaise: null,
      isPublished: true,
      isConfirmed: false,
      ...defaultsFor(start, trip?.durationDays ?? 3),
    };
  }

  const hidden = rows.filter((d) => !d.isPublished && d.startDate > localISODate() && !["cancelled", "completed"].includes(d.status));
  async function showAllHidden() {
    if (hidden.length === 0) return;
    setBulk({ busy: true, notice: null });
    const r = await editor.save("departure.publish", { ids: hidden.map((d) => d.departureId), isPublished: true });
    setBulk({ busy: false, notice: r.ok ? { kind: "ok", text: r.message } : { kind: "error", text: r.error } });
  }

  return (
    <div className="space-y-5">
      <Panel
        title="Dates & seats"
        description="Each date is one car with up to 6 seats. Any number of trips can run on the same days: dates may overlap and need no gap. Seats per car can't go below seats already taken; dates with bookings can be cancelled but not deleted."
        actions={canEdit && <Button variant="primary" label="Add date" icon={<Plus className="h-4 w-4" />} onClick={() => setEditing(newForm())} />}
      >
        {!content.editable && <Banner status="warning" title="Preview mode is read-only" collapsible={false} />}
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-64">
            <Selector
              label="Trip"
              value={tripFilter}
              onChange={setTripFilter}
              options={[{ value: "all", label: "All trips" }, ...content.trips.map((t) => ({ value: t.trip.id, label: t.trip.title }))]}
            />
          </div>
          <Switch label="Show past dates" value={showPast} onChange={setShowPast} />
        </div>
        {rows.length > 0 && (
          <p className="text-sm text-stone-700" aria-live="polite" data-testid="dates-summary">
            <strong>{summary.total}</strong> date{summary.total === 1 ? "" : "s"} · <strong>{summary.shown}</strong> shown on the website ·{" "}
            <strong>{summary.hidden}</strong> hidden · <strong>{summary.full}</strong> full · <strong>{summary.seatsOpen}</strong> seat
            {summary.seatsOpen === 1 ? "" : "s"} open on upcoming live dates
          </p>
        )}

        {canEdit && hidden.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-lagoon-100/60 px-4 py-3">
            <p className="min-w-0 flex-[1_1_16rem] text-sm text-ink-900">
              <strong>{hidden.length}</strong> upcoming {hidden.length === 1 ? "date is" : "dates are"} hidden{tripFilter === "all" ? "" : " for this trip"}. Switch “On website” on in a row, or show
              them all at once.
            </p>
            <Button size="sm" variant="primary" label={`Show all ${hidden.length} on the website`} isLoading={bulk.busy} onClick={() => void showAllHidden()} />
          </div>
        )}
        {bulk.notice && <Notice kind={bulk.notice.kind}>{bulk.notice.text}</Notice>}

        {editing && (
          <DepartureForm
            key={editing.id ?? "new"}
            initial={editing}
            trips={content.trips.map((t) => t.trip)}
            allDates={allDates}
            editor={editor}
            onClose={() => setEditing(null)}
            row={editing.id ? rows.find((r) => r.departureId === editing.id) ?? null : null}
          />
        )}

        {rows.length === 0 ? (
          <p className="text-sm text-stone-600">No dates yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-cream-100 text-xs uppercase tracking-wider text-stone-600">
                <tr>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Trip</th>
                  <th className="px-3 py-2.5">Seats</th>
                  <th className="px-3 py-2.5">Bookings</th>
                  <th className="px-3 py-2.5">Price</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {rows.map((d) => (
                  <DepartureRowView
                    key={d.departureId}
                    d={d}
                    canEdit={canEdit}
                    editor={editor}
                    onEdit={() =>
                      setEditing({
                        id: d.departureId,
                        tripId: d.tripId,
                        departureCode: d.departureCode,
                        startDate: d.startDate,
                        endDate: d.endDate,
                        maxCapacity: d.maxCapacity,
                        minOccupancy: d.minOccupancy,
                        departureType: d.departureType,
                        bookingCutoffAt: d.bookingCutoffAt,
                        preferenceDeadlineAt: d.preferenceDeadlineAt,
                        priceOverridePaise: d.priceOverridePaise,
                        offerPricePaise: d.offerPricePaise,
                        isPublished: d.isPublished,
                        isConfirmed: d.isConfirmed,
                      })
                    }
                    onSeatOverride={onSeatOverride}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

function DepartureRowView({
  d,
  canEdit,
  editor,
  onEdit,
  onSeatOverride,
}: {
  d: AdminDepartureRow & { tripTitle: string; basePricePaise: number; tripOfferPricePaise: number | null; tripPublished: boolean; isConfirmed: boolean; seatsRemaining: number };
  canEdit: boolean;
  editor: Editor;
  onEdit: () => void;
  onSeatOverride: (body: Record<string, unknown>, ok: string) => Promise<void>;
}) {
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const live = d.status !== "cancelled" && d.status !== "completed";

  async function flip(action: "departure.publish" | "departure.confirm", data: Record<string, unknown>) {
    setBusy(true);
    const r = await editor.save(action, data);
    setBusy(false);
    setNotice(r.ok ? { kind: "ok", text: r.message } : { kind: "error", text: r.error });
  }

  const fmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

  async function setStatus(status: "cancelled" | "open" | "completed") {
    const prompts = {
      cancelled: `Cancel ${d.departureCode}? Unpaid holds end now; ${d.paidBookingCount} paid booking(s) will need a refund or another date.\n\nReason (shown in the audit log):`,
      open: `Reopen ${d.departureCode} for booking? Reason:`,
      completed: `Mark ${d.departureCode} as completed? Reason:`,
    };
    const reason = window.prompt(prompts[status]);
    if (reason === null) return;
    const r = await editor.save("departure.status", { id: d.departureId, status, reason });
    setNotice(r.ok ? { kind: "ok", text: r.message } : { kind: "error", text: r.error });
  }

  async function remove() {
    if (!window.confirm(`Delete ${d.departureCode}? (Only possible because nobody has booked it.)`)) return;
    const r = await editor.save("departure.delete", { id: d.departureId });
    setNotice(r.ok ? { kind: "ok", text: r.message } : { kind: "error", text: r.error });
  }

  async function seat(action: "block_seat" | "release_block") {
    const reason = window.prompt(
      action === "block_seat"
        ? "Block 1 seat (e.g. for a guide or an offline booking). Reason, at least 8 characters:"
        : "Release 1 blocked seat. Reason, at least 8 characters:"
    );
    if (!reason) return;
    await onSeatOverride(
      { kind: "seat_override", payload: { departureId: d.departureId, action, seatsDelta: 1, reason } },
      action === "block_seat" ? `${d.departureCode}: 1 seat blocked.` : `${d.departureCode}: 1 seat released.`
    );
    await editor.reload();
  }

  return (
    <>
      <tr className="align-top">
        <td className="px-3 py-3">
          <p className="font-semibold text-ink-900">
            {fmt(d.startDate)} – {fmt(d.endDate)}
          </p>
          <p className="font-mono text-xs text-stone-600">{d.departureCode}</p>
          {/* A code that names another day than the trip's own date confuses customers and staff. */}
          {departureCodeAgrees(d.departureCode, d.startDate) === false && (
            <p className="mt-1 max-w-[15rem] rounded-lg bg-[#fff0cc] px-2 py-1 text-xs leading-snug font-semibold text-[#8a5200]">
              Code names another day. Rename it to {suggestedDepartureCode(d.departureCode, d.startDate) ?? "match the start date"} (Edit). Until then the
              website hides this code.
            </p>
          )}
          {!d.isPublished && !canEdit && <Badge variant="neutral" label="Hidden" />}
        </td>
        <td className="px-3 py-3">
          <p className="text-ink-900">{d.tripTitle}</p>
          <p className="text-xs text-stone-600">{TYPE_LABEL[d.departureType]}</p>
        </td>
        <td className="px-3 py-3">
          <p className="font-semibold text-ink-900">
            {d.seatsTaken} / {d.maxCapacity}
          </p>
          <p className="text-xs text-stone-600">{seatSummary(d).label}</p>
          <p className="text-xs text-stone-600">min {d.minOccupancy} to run</p>
        </td>
        <td className="px-3 py-3">
          <p className="text-ink-900">{d.bookingCount}</p>
          <p className="text-xs text-stone-600">{d.paidBookingCount} paid</p>
        </td>
        <td className="px-3 py-3">
          {(() => {
            const charged = d.priceOverridePaise ?? d.basePricePaise;
            const strike = d.offerPricePaise ?? d.tripOfferPricePaise;
            return strike !== null && strike > charged ? (
              <p className="text-xs text-stone-500 line-through">{rupees(strike)}</p>
            ) : null;
          })()}
          {rupees(d.priceOverridePaise ?? d.basePricePaise)}
          {d.priceOverridePaise !== null && d.priceOverridePaise !== d.basePricePaise && (
            <p className="text-xs text-copper-700">differs from trip price {rupees(d.basePricePaise)}</p>
          )}
        </td>
        <td className="px-3 py-3">
          <div className="flex flex-col items-start gap-1.5">
            {rowBadges(d).map((b) => (
              <Badge key={b.label} variant={b.variant} label={b.label} />
            ))}
            {canEdit && live && (
              <>
                <Switch
                  label="On website"
                  value={d.isPublished}
                  isDisabled={busy}
                  onChange={(v) => void flip("departure.publish", { ids: [d.departureId], isPublished: v })}
                />
                <Switch label="Confirmed" value={d.isConfirmed} isDisabled={busy} onChange={(v) => void flip("departure.confirm", { id: d.departureId, isConfirmed: v })} />
              </>
            )}
            {d.isPublished && !d.tripPublished && <p className="max-w-[12rem] text-xs font-semibold text-[#8a5200]">The trip itself is hidden: switch it on under Trips.</p>}
          </div>
        </td>
        <td className="px-3 py-3">
          {canEdit && (
            <div className="flex flex-wrap justify-end gap-1.5">
              <Button size="sm" label="Edit" onClick={onEdit} />
              {d.status !== "cancelled" && d.status !== "completed" && (
                <>
                  <Button size="sm" variant="ghost" label="Block seat" onClick={() => void seat("block_seat")} />
                  <Button size="sm" variant="ghost" label="Release seat" onClick={() => void seat("release_block")} />
                  <Button size="sm" variant="destructive" label="Cancel date" onClick={() => void setStatus("cancelled")} />
                </>
              )}
              {d.status === "cancelled" && <Button size="sm" label="Reopen" onClick={() => void setStatus("open")} />}
              {d.status !== "completed" && d.status !== "cancelled" && d.endDate < localISODate() && (
                <Button size="sm" label="Mark completed" onClick={() => void setStatus("completed")} />
              )}
              {d.bookingCount === 0 && <Button size="sm" variant="ghost" label="Delete" onClick={() => void remove()} />}
            </div>
          )}
        </td>
      </tr>
      {notice && (
        <tr>
          <td colSpan={7} className="px-3 pb-3">
            <Notice kind={notice.kind}>{notice.text}</Notice>
          </td>
        </tr>
      )}
    </>
  );
}

function DepartureForm({
  initial,
  trips,
  allDates,
  editor,
  onClose,
  row,
}: {
  initial: DepForm;
  trips: { id: string; title: string; slug: string; durationDays: number; basePricePaise: number; offerPricePaise?: number | null }[];
  allDates: (ScheduleDate & { tripPublished: boolean })[];
  editor: Editor;
  onClose: () => void;
  row: AdminDepartureRow | null;
}) {
  const [f, setF] = useState<DepForm>(initial);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const trip = trips.find((t) => t.id === f.tripId);
  const set = <K extends keyof DepForm>(k: K, v: DepForm[K]) => setF((x) => ({ ...x, [k]: v }));

  const charged = f.priceOverridePaise ?? trip?.basePricePaise ?? 0;
  const offerError = f.offerPricePaise !== null && f.offerPricePaise <= charged;
  const warnings = scheduleWarnings(
    {
      departureId: f.id,
      tripId: f.tripId,
      startDate: f.startDate,
      endDate: f.endDate,
      isPublished: f.isPublished && (trips.find((t) => t.id === f.tripId) ? true : false),
      status: row?.status ?? "open",
      maxCapacity: f.maxCapacity,
      seatsTaken: row?.seatsTaken ?? 0,
      minOccupancy: f.minOccupancy,
      priceOverridePaise: f.priceOverridePaise,
    },
    allDates,
    trip?.basePricePaise ?? null
  );

  async function save() {
    if (offerError) {
      return setNotice({ kind: "error", text: `Offer price must be higher than this date's seat price (${rupees(charged)}), or left empty.` });
    }
    setBusy(true);
    const r = await editor.save("departure.save", f);
    setBusy(false);
    if (!r.ok) return setNotice({ kind: "error", text: r.error });
    setNotice({ kind: "ok", text: r.message });
    onClose();
  }

  return (
    <div className="rounded-2xl border border-forest-800/30 bg-cream-100/70 p-4 sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-display text-lg font-semibold text-forest-900">{f.id ? `Edit ${initial.departureCode}` : "Add a date"}</h3>
        <Button size="sm" variant="ghost" label="Close" onClick={onClose} />
      </div>
      {row && row.seatsTaken > 0 && (
        <div className="mb-4">
          <Banner
            status="info"
            title={`${row.seatsTaken} seat(s) already taken or held on this date`}
            description="Seats per car can't go below that. Bookings keep the price they were made at."
            collapsible={false}
          />
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        <Selector
          label="Trip"
          value={f.tripId}
          isDisabled={Boolean(row && row.bookingCount > 0)}
          options={trips.map((t) => ({ value: t.id, label: t.title }))}
          onChange={(tripId) => {
            const t = trips.find((x) => x.id === tripId);
            setF((x) => ({
              ...x,
              tripId,
              ...(x.id ? {} : { departureCode: t ? suggestCode(t.slug, x.startDate) : x.departureCode, ...defaultsFor(x.startDate, t?.durationDays ?? 3) }),
            }));
          }}
        />
        <div className="space-y-2">
          <TextInput
            label="Code"
            description="Shown to customers and on receipts. Keep its month and day the same as the start date."
            value={f.departureCode}
            onChange={(v) => set("departureCode", v.toUpperCase())}
          />
          {departureCodeAgrees(f.departureCode, f.startDate) === false && (
            <div className="space-y-1.5 rounded-xl bg-[#fff0cc] p-2.5 text-xs font-semibold text-[#8a5200]">
              <p>This code names another day than the start date.</p>
              {suggestedDepartureCode(f.departureCode, f.startDate) && (
                <Button
                  size="sm"
                  label={`Use ${suggestedDepartureCode(f.departureCode, f.startDate)}`}
                  onClick={() => set("departureCode", suggestedDepartureCode(f.departureCode, f.startDate) ?? f.departureCode)}
                />
              )}
            </div>
          )}
        </div>
        <Selector
          label="Type"
          value={f.departureType}
          options={(Object.keys(TYPE_LABEL) as DepartureType[]).map((k) => ({ value: k, label: TYPE_LABEL[k] }))}
          onChange={(v) => set("departureType", v as DepartureType)}
        />
        <label className="block text-sm">
          <span className="font-semibold text-ink-900">Start date</span>
          <input
            type="date"
            value={f.startDate}
            onChange={(e) => {
              const startDate = e.target.value;
              setF((x) => ({
                ...x,
                startDate,
                ...(x.id ? {} : { ...defaultsFor(startDate, trip?.durationDays ?? 3), departureCode: trip ? suggestCode(trip.slug, startDate) : x.departureCode }),
              }));
            }}
            className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm">
          <span className="font-semibold text-ink-900">Return date</span>
          <input
            type="date"
            value={f.endDate}
            min={f.startDate}
            onChange={(e) => set("endDate", e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
          />
        </label>
        <MoneyField
          label="Special price per seat (₹)"
          description={trip ? `Empty = trip price ${rupees(trip.basePricePaise)}` : undefined}
          paise={f.priceOverridePaise}
          isOptional
          onChange={(p) => set("priceOverridePaise", p)}
        />
        <div>
          <MoneyField
            label="Offer price (₹) — shown crossed out"
            description={`Optional, this date only. Empty = the trip's ${trip?.offerPricePaise ? rupees(trip.offerPricePaise) : "own (none set)"}. Customers always pay the price per seat.`}
            paise={f.offerPricePaise}
            isOptional
            onChange={(p) => set("offerPricePaise", p && p > 0 ? p : null)}
          />
          {offerError && (
            <p role="alert" className="mt-1 text-xs font-semibold text-red-700">
              Must be higher than this date&apos;s seat price ({rupees(charged)}), or left empty.
            </p>
          )}
        </div>
        <NumberInput label="Seats in the car" value={f.maxCapacity} onChange={(v) => set("maxCapacity", Math.round(v))} />
        <NumberInput label="Minimum to run" value={f.minOccupancy} onChange={(v) => set("minOccupancy", Math.round(v))} />
        <div className="self-end pb-1">
          <Switch label="Show on website" value={f.isPublished} onChange={(v) => set("isPublished", v)} />
        </div>
        <div className="self-end pb-1">
          <Switch
            label="Confirmed departure"
            description="Shows the “Confirmed departure” badge. “Filling fast” (2 seats or fewer) and “Sold out” appear by themselves."
            value={f.isConfirmed}
            onChange={(v) => set("isConfirmed", v)}
          />
        </div>
        <DateTimeField label="Bookings close" description="Must be before the start date." value={f.bookingCutoffAt} onChange={(v) => set("bookingCutoffAt", v)} />
        <DateTimeField
          label="Comfort-request deadline"
          description="Same-gender / women-only requests decided by then."
          value={f.preferenceDeadlineAt}
          onChange={(v) => set("preferenceDeadlineAt", v)}
        />
      </div>
      {warnings.length > 0 && (
        <div className="mt-4 rounded-xl bg-[#fff0cc] p-3 text-sm text-[#8a5200]" role="status" data-testid="schedule-warnings">
          <p className="font-semibold">Good to know (you can save as it is):</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {warnings.map((w, i) => (
              <li key={i}>{w.text}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="primary" label={f.id ? "Save date" : "Add date"} isLoading={busy} onClick={() => void save()} />
        {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
      </div>
    </div>
  );
}

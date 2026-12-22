"use client";

import { Button } from "@astryxdesign/core/Button";
import { TextInput } from "@astryxdesign/core/TextInput";
import { AlertTriangle, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Notice } from "@/components/admin/kit";
import { formatINR } from "@/lib/currency";
import type { AdminBookingRow } from "@/lib/types";

/** Names and emails people type when they try the booking form. */
const TEST_WORDS = /\b(test|testing|demo|sample|dummy|trial|asdf|qwerty|abc)\b|@(example|test)\.|^x+$/i;
export const looksLikeTest = (r: AdminBookingRow) => TEST_WORDS.test(r.booking.customerName) || TEST_WORDS.test(r.booking.customerEmail);

type Show = "tests" | "unpaid" | "all";

/**
 * Owner only (Admin → Overview): remove test bookings for good, so the numbers, seats and lists
 * show only real customers. Suggests likely tests; the owner ticks them and types DELETE.
 * Seats open again at once. Every removal is written to the activity log.
 */
export function TestBookingsPanel({ rows, onDone }: { rows: AdminBookingRow[]; onDone: () => Promise<void> | void }) {
  const [show, setShow] = useState<Show>("tests");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const list = useMemo(() => {
    const r = show === "tests" ? rows.filter(looksLikeTest) : show === "unpaid" ? rows.filter((x) => x.booking.amountPaidPaise === 0 && ["expired", "cancelled", "pending_payment", "held"].includes(x.booking.status)) : rows;
    return [...r].sort((a, b) => b.booking.createdAt.localeCompare(a.booking.createdAt));
  }, [rows, show]);
  const chosen = rows.filter((r) => picked.has(r.booking.id));
  const paidChosen = chosen.filter((r) => r.booking.amountPaidPaise > 0);

  const toggle = (id: string) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  async function remove() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/owner-ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "delete_test_bookings", ids: [...picked], confirm }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string; deleted?: number };
      if (!res.ok) throw new Error(json.error || "That did not work. Nothing was deleted.");
      setPicked(new Set());
      setConfirm("");
      setNotice({ kind: "ok", text: `Deleted ${json.deleted ?? 0} ${json.deleted === 1 ? "booking" : "bookings"}. Their seats are open again.` });
      await onDone();
    } catch (e) {
      setNotice({ kind: "error", text: e instanceof Error ? e.message : "Network problem. Nothing was deleted." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="test-bookings" className="space-y-4 rounded-2xl border border-[#f3c0c9] bg-[#fff8f8] p-5">
      <div>
        <h2 id="test-bookings" className="font-display text-xl font-semibold text-ink-900">
          Test bookings <span className="ml-1 rounded-full bg-[#fde3e6] px-2 py-0.5 align-middle text-xs font-bold text-[#a3263a]">Owner only</span>
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Remove bookings made while testing, so Overview, seats and lists show only real customers. Deleting cannot be undone; a record stays in the activity log.
        </p>
      </div>
      <div role="group" aria-label="Which bookings" className="flex flex-wrap gap-2">
        {(
          [
            ["tests", `Look like tests (${rows.filter(looksLikeTest).length})`],
            ["unpaid", "Never paid"],
            ["all", `All bookings (${rows.length})`],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)} className={`min-h-10 rounded-full px-4 text-sm font-semibold ${show === k ? "bg-forest-900 text-white" : "border border-stone-300 bg-white text-forest-900"}`}>
            {label}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <p className="rounded-xl bg-white p-4 text-sm text-stone-600">No bookings here.</p>
      ) : (
        <ul className="max-h-96 divide-y divide-stone-200 overflow-y-auto rounded-xl border border-stone-200 bg-white">
          {list.map((r) => (
            <li key={r.booking.id}>
              <label className="flex cursor-pointer items-start gap-3 p-3 text-sm hover:bg-stone-50">
                <input type="checkbox" checked={picked.has(r.booking.id)} onChange={() => toggle(r.booking.id)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#a3263a]" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-ink-900">
                    {r.booking.bookingReference} · {r.booking.customerName}
                  </span>
                  <span className="block text-xs text-stone-600">
                    {r.tripTitle} · {r.departureStartDate} · {r.booking.seatsRequested} {r.booking.seatsRequested === 1 ? "seat" : "seats"} · {r.booking.status.replace(/_/g, " ")}
                    {r.booking.amountPaidPaise > 0 && <span className="font-semibold text-[#a3263a]"> · paid {formatINR(r.booking.amountPaidPaise)}</span>}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {chosen.length > 0 && (
        <div className="space-y-3 rounded-xl border border-stone-200 bg-white p-4">
          {paidChosen.length > 0 && (
            <p className="flex items-start gap-2 text-sm font-semibold text-[#a3263a]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {`${paidChosen.length} of these ${paidChosen.length === 1 ? "has" : "have"} money paid. Delete only if it was a test and the money is back with the payer.`}
            </p>
          )}
          <TextInput label={`Type DELETE to remove ${chosen.length} ${chosen.length === 1 ? "booking" : "bookings"} for good`} value={confirm} onChange={setConfirm} />
          <Button variant="primary" label={busy ? "Deleting…" : `Delete ${chosen.length} ${chosen.length === 1 ? "booking" : "bookings"}`} icon={<Trash2 className="h-4 w-4" />} isDisabled={busy || confirm !== "DELETE"} onClick={() => void remove()} />
        </div>
      )}
      {notice && <Notice kind={notice.kind}>{notice.text}</Notice>}
    </section>
  );
}

/**
 * Admin → Server details → Data clean-up. Finds data that is safe to remove and removes it, owner
 * only. Nothing here can touch money or a live trip:
 *  - unpaid expired bookings: status "expired", nothing paid and no payment record at all;
 *  - past dates: ended, with no booking and no waitlist (the database refuses dates with bookings);
 *  - closed enquiries older than 6 months;
 *  - audit entries older than the period the owner picks (the newest always stay).
 * Every clean-up adds its own audit entry: what, how many, by whom.
 */
import { addDaysISO, localISODate } from "@/lib/dates";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { StaffRole } from "@/lib/types";

export const CLEANUP_KINDS = ["expired_bookings", "past_empty_dates", "old_enquiries", "old_audit"] as const;
export type CleanupKind = (typeof CLEANUP_KINDS)[number];
/** How old audit entries must be before they can go (days): 3, 6 or 12 months. */
export const AUDIT_KEEP_CHOICES = [90, 180, 365] as const;
const ENQUIRY_KEEP_DAYS = 180;
/** When a suggestion becomes an alert (red badge). */
const ALERT_AT: Record<CleanupKind, number> = { expired_bookings: 20, past_empty_dates: 30, old_enquiries: 100, old_audit: 2000 };

export interface CleanupItem {
  kind: CleanupKind;
  count: number;
  alert: boolean;
}

const hasDatabase = () => isSupabaseConfigured() && isServiceRoleConfigured();
const daysAgoIso = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

type Admin = ReturnType<typeof createSupabaseAdminClient>;

/** Unpaid expired bookings with no payment row. */
async function expiredBookingIds(admin: Admin): Promise<string[]> {
  const { data, error } = await admin.from("bookings").select("id").eq("status", "expired").eq("amount_paid_paise", 0).limit(2000);
  if (error) throw new Error("Could not read the bookings.");
  const ids = (data ?? []).map((r) => r.id as string);
  if (ids.length === 0) return [];
  const { data: paid, error: payError } = await admin.from("payments").select("booking_id").in("booking_id", ids);
  if (payError) throw new Error("Could not read the payments.");
  const withPayment = new Set((paid ?? []).map((p) => p.booking_id as string));
  return ids.filter((id) => !withPayment.has(id));
}

/** Dates that have ended with no booking and nobody on the waitlist. */
async function pastEmptyDateIds(admin: Admin): Promise<string[]> {
  const yesterday = addDaysISO(localISODate(), -1);
  const { data, error } = await admin.from("departures").select("id").lte("end_date", yesterday).limit(2000);
  if (error) throw new Error("Could not read the dates.");
  const ids = (data ?? []).map((r) => r.id as string);
  if (ids.length === 0) return [];
  const [b, w] = await Promise.all([admin.from("bookings").select("departure_id").in("departure_id", ids), admin.from("waitlist_entries").select("departure_id").in("departure_id", ids)]);
  if (b.error || w.error) throw new Error("Could not read the bookings for those dates.");
  const used = new Set([...(b.data ?? []), ...(w.data ?? [])].map((r) => r.departure_id as string));
  return ids.filter((id) => !used.has(id));
}

async function oldEnquiryIds(admin: Admin): Promise<string[]> {
  const { data, error } = await admin.from("enquiries").select("id").eq("status", "closed").lt("created_at", daysAgoIso(ENQUIRY_KEEP_DAYS)).limit(5000);
  if (error) throw new Error("Could not read the enquiries.");
  return (data ?? []).map((r) => r.id as string);
}

async function oldAuditCount(admin: Admin, keepDays: number): Promise<number> {
  const { count, error } = await admin.from("audit_logs").select("id", { count: "exact", head: true }).lt("created_at", daysAgoIso(keepDays));
  if (error) throw new Error("Could not read the audit log.");
  return count ?? 0;
}

/** What could be cleaned now, with an alert flag when it has piled up. */
export async function cleanupSummary(auditKeepDays: number = 180): Promise<CleanupItem[]> {
  if (!hasDatabase()) return CLEANUP_KINDS.map((kind) => ({ kind, count: 0, alert: false }));
  const admin = createSupabaseAdminClient();
  const [a, b, c, d] = await Promise.all([expiredBookingIds(admin), pastEmptyDateIds(admin), oldEnquiryIds(admin), oldAuditCount(admin, auditKeepDays)]);
  const counts: Record<CleanupKind, number> = { expired_bookings: a.length, past_empty_dates: b.length, old_enquiries: c.length, old_audit: d };
  return CLEANUP_KINDS.map((kind) => ({ kind, count: counts[kind], alert: counts[kind] >= ALERT_AT[kind] }));
}

/** Removes one kind of safe-to-remove data. Owner only. */
export async function runCleanup(kind: CleanupKind, actor: { userId: string; staffRole: StaffRole }, auditKeepDays: number = 180): Promise<{ deleted: number }> {
  if (actor.staffRole !== "owner") throw new Error("NOT_ALLOWED: Only the owner can clean up data.");
  if (!(AUDIT_KEEP_CHOICES as readonly number[]).includes(auditKeepDays)) throw new Error("Pick 3, 6 or 12 months.");
  if (!hasDatabase()) return { deleted: 0 };
  const admin = createSupabaseAdminClient();
  let deleted = 0;
  let detail = "";
  if (kind === "old_audit") {
    const { data, error } = await admin.from("audit_logs").delete().lt("created_at", daysAgoIso(auditKeepDays)).select("id");
    if (error) throw new Error("Could not clean the audit log.");
    deleted = data?.length ?? 0;
    detail = `audit entries older than ${Math.round(auditKeepDays / 30)} months`;
  } else {
    const table = kind === "expired_bookings" ? "bookings" : kind === "past_empty_dates" ? "departures" : "enquiries";
    const ids = kind === "expired_bookings" ? await expiredBookingIds(admin) : kind === "past_empty_dates" ? await pastEmptyDateIds(admin) : await oldEnquiryIds(admin);
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await admin.from(table).delete().in("id", ids.slice(i, i + 200)).select("id");
      if (error) throw new Error("Could not finish the clean-up; nothing else was changed.");
      deleted += data?.length ?? 0;
    }
    detail = { expired_bookings: "unpaid expired bookings", past_empty_dates: "past dates with no bookings", old_enquiries: "closed enquiries older than 6 months" }[kind];
  }
  await admin.from("audit_logs").insert({
    actor_user_id: actor.userId,
    actor_role: actor.staffRole,
    action: "data_cleanup",
    entity_type: kind,
    entity_id: "bulk",
    reason: `Removed ${deleted} ${detail}`,
    before_state: null,
    after_state: { kind, deleted, auditKeepDays: kind === "old_audit" ? auditKeepDays : undefined },
  });
  return { deleted };
}

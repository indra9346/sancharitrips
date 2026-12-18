/**
 * Admin → Customers and the My Trips controls (rules in lib/customer-controls.ts).
 * SERVER ONLY. Every change is written together with its audit row by one database function.
 */
import crypto from "node:crypto";
import { phoneKey, type AccountBookingRow } from "@/lib/customer-accounts";
import {
  buildCustomerDirectory,
  canContain,
  emptyProfile,
  groupPath,
  type CustomerControlData,
  type CustomerGroup,
  type CustomerPatch,
  type CustomerProfile,
  type CustomerSummary,
  type GroupLevel,
} from "@/lib/customer-controls";
import { getDemoState, listAccountBookingsDemo } from "@/lib/data/demo-store";
import { accountBookingFromDb } from "@/lib/data/repository";
import { istTodayISO } from "@/lib/departure-rules";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { StaffRole } from "@/lib/types";

export interface CustomerActor {
  userId: string | null;
  staffRole: StaffRole;
}

const onDatabase = () => isSupabaseConfigured() && isServiceRoleConfigured();

// --- preview mode (no database) ---------------------------------------------------------------
const demoHolder = globalThis as unknown as { __sanchariDemoCustomers?: CustomerControlData };
const demo = (): CustomerControlData => (demoHolder.__sanchariDemoCustomers ??= { profiles: [], groups: [] });
export function resetDemoCustomersForTests() {
  demoHolder.__sanchariDemoCustomers = undefined;
}
function demoProfile(key: string): CustomerProfile {
  const d = demo();
  let p = d.profiles.find((x) => x.key === key);
  if (!p) d.profiles.push((p = emptyProfile(key)));
  return p;
}
function demoAudit(actor: CustomerActor, action: string, entityType: string, entityId: string, reason: string | null) {
  getDemoState().auditLogs.unshift({
    id: crypto.randomUUID(), actorUserId: actor.userId, actorRole: actor.staffRole, action, entityType, entityId, reason,
    beforeState: null, afterState: null, createdAt: new Date().toISOString(),
  });
}

// --- reading ------------------------------------------------------------------------------------
type Row = Record<string, unknown>;
const bool = (v: unknown) => (typeof v === "boolean" ? v : null);
const text = (v: unknown) => (typeof v === "string" ? v : "");
const maybe = (v: unknown) => (typeof v === "string" ? v : null);

const groupFromDb = (r: Row): CustomerGroup => ({
  id: String(r.id), name: text(r.name), level: r.level as GroupLevel, parentId: maybe(r.parent_id),
  access: bool(r.access), showClosed: bool(r.show_closed), changeRequests: bool(r.change_requests), message: text(r.message),
});
const profileFromDb = (r: Row): CustomerProfile => ({
  key: String(r.customer_key), groupId: maybe(r.group_id),
  access: bool(r.access), showClosed: bool(r.show_closed), changeRequests: bool(r.change_requests), message: text(r.message),
  staffNote: text(r.staff_note), signedOutAt: maybe(r.signed_out_at), lastSeenAt: maybe(r.last_seen_at), signInCount: Number(r.sign_in_count ?? 0),
});

const PAGE = 1000;
type Page = { data: unknown; error: { message: string } | null };
/** All rows, page by page: the API never returns more than 1,000 at once. */
async function readAll(page: (from: number, to: number) => PromiseLike<Page>): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as Row[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

const readGroups = async (): Promise<CustomerGroup[]> => {
  const db = createSupabaseAdminClient();
  return (await readAll((a, b) => db.from("customer_groups").select("*").order("id").range(a, b))).map(groupFromDb);
};

/** The controls that apply to these bookings' customers. Throws if they cannot be read. */
export async function getCustomerControls(rows: Pick<AccountBookingRow, "customerPhone">[]): Promise<CustomerControlData> {
  const keys = [...new Set(rows.map((r) => phoneKey(r.customerPhone)))].filter((k) => k.length >= 8);
  if (keys.length === 0) return { profiles: [], groups: [] };
  if (!onDatabase()) return { profiles: demo().profiles.filter((p) => keys.includes(p.key)), groups: demo().groups };
  const { data, error } = await createSupabaseAdminClient().from("customer_profiles").select("*").in("customer_key", keys);
  if (error) throw new Error(error.message);
  const profiles = ((data ?? []) as Row[]).map(profileFromDb);
  return { profiles, groups: profiles.some((p) => p.groupId) ? await readGroups() : [] };
}

/** Notes that My Trips was opened. Tracking must never get in the customer's way, so problems are only logged. */
export async function markAccountSeen(rows: Pick<AccountBookingRow, "customerPhone">[], signedIn: boolean): Promise<void> {
  const keys = [...new Set(rows.map((r) => phoneKey(r.customerPhone)))].filter((k) => k.length >= 8);
  if (keys.length === 0) return;
  if (!onDatabase()) {
    for (const k of keys) {
      const p = demoProfile(k);
      p.lastSeenAt = new Date().toISOString();
      if (signedIn) p.signInCount += 1;
    }
    return;
  }
  try {
    const { error } = await createSupabaseAdminClient().rpc("customer_account_seen", { p_keys: keys, p_signed_in: signedIn });
    if (error) throw new Error(error.message);
  } catch (err) {
    console.error("[customers] could not note the visit:", err instanceof Error ? err.message : err);
  }
}

export async function listCustomers(): Promise<{ customers: CustomerSummary[]; groups: CustomerGroup[] }> {
  if (!onDatabase()) {
    return { customers: buildCustomerDirectory(listAccountBookingsDemo(null), demo().profiles, istTodayISO()), groups: demo().groups };
  }
  const db = createSupabaseAdminClient();
  const [bookings, profiles, groups] = await Promise.all([
    db.rpc("admin_customer_bookings"),
    readAll((a, b) => db.from("customer_profiles").select("*").order("customer_key").range(a, b)),
    readGroups(),
  ]);
  if (bookings.error) throw new Error(bookings.error.message);
  const rows = ((bookings.data ?? []) as Row[]).map(accountBookingFromDb);
  return { customers: buildCustomerDirectory(rows, profiles.map(profileFromDb), istTodayISO()), groups };
}

// --- changing -----------------------------------------------------------------------------------
/** A message written for staff (ours, or raised by our database functions). */
export class CustomerError extends Error {}
function fromDb(error: { message: string; code?: string }): Error {
  // P0001 = RAISE EXCEPTION in our own functions: already plain words.
  if (error.code === "P0001") return new CustomerError(error.message);
  if (error.code === "23505") return new CustomerError("That name is already used.");
  return new Error(error.message);
}

export async function updateCustomers(keys: string[], patch: CustomerPatch, actor: CustomerActor): Promise<number> {
  const unique = [...new Set(keys)];
  if (!onDatabase()) {
    const known = new Set(listAccountBookingsDemo(null).map((b) => phoneKey(b.customerPhone)));
    if (unique.some((k) => !known.has(k))) throw new CustomerError("That customer has no booking.");
    if (patch.groupId && !demo().groups.some((g) => g.id === patch.groupId)) throw new CustomerError("This group no longer exists.");
    const { signOut, ...fields } = patch;
    for (const k of unique) {
      Object.assign(demoProfile(k), fields, signOut ? { signedOutAt: new Date().toISOString() } : {});
      demoAudit(actor, signOut ? "customer_signed_out" : "customer_updated", "customer", k, null);
    }
    return unique.length;
  }
  const { data, error } = await createSupabaseAdminClient().rpc("admin_update_customers", { p_keys: unique, p_patch: patch, p_actor: actor.userId, p_role: actor.staffRole });
  if (error) throw fromDb(error);
  return Number(data);
}

export async function saveCustomerGroup(g: Omit<CustomerGroup, "id"> & { id: string | null }, actor: CustomerActor): Promise<string> {
  if (!onDatabase()) {
    const { groups } = demo();
    const parent = g.parentId ? groups.find((x) => x.id === g.parentId) : null;
    if (g.parentId && !parent) throw new CustomerError("That parent no longer exists.");
    if (parent && !canContain(parent.level, g.level)) throw new CustomerError("A group goes inside a team or cluster, and a team inside a cluster.");
    if (groups.some((x) => x.id !== g.id && x.name.toLowerCase() === g.name.toLowerCase())) throw new CustomerError("That name is already used.");
    if (groups.some((x) => x.parentId === g.id && g.id && !canContain(g.level, x.level))) throw new CustomerError("Move the teams or groups inside it first, then change its level.");
    const id = g.id ?? crypto.randomUUID();
    const i = groups.findIndex((x) => x.id === g.id);
    if (g.id && i < 0) throw new CustomerError("This group no longer exists.");
    if (i < 0) groups.push({ ...g, id });
    else groups[i] = { ...g, id };
    demoAudit(actor, "customer_group_saved", "customer_group", id, g.name);
    return id;
  }
  const { data, error } = await createSupabaseAdminClient().rpc("admin_save_customer_group", {
    p_id: g.id, p_name: g.name, p_level: g.level, p_parent: g.parentId, p_access: g.access, p_show_closed: g.showClosed,
    p_change_requests: g.changeRequests, p_message: g.message, p_actor: actor.userId, p_role: actor.staffRole,
  });
  if (error) throw fromDb(error);
  return String(data);
}

export async function deleteCustomerGroup(id: string, actor: CustomerActor): Promise<void> {
  if (!onDatabase()) {
    const d = demo();
    const g = d.groups.find((x) => x.id === id);
    if (!g) throw new CustomerError("This group no longer exists.");
    if (d.groups.some((x) => x.parentId === id) || d.profiles.some((p) => p.groupId === id)) throw new CustomerError("Move its customers, teams and groups out first. Then it can be deleted.");
    d.groups = d.groups.filter((x) => x.id !== id);
    demoAudit(actor, "customer_group_deleted", "customer_group", id, g.name);
    return;
  }
  const { error } = await createSupabaseAdminClient().rpc("admin_delete_customer_group", { p_id: id, p_actor: actor.userId, p_role: actor.staffRole });
  if (error) throw fromDb(error);
}

/** For the CSV: "Cluster › Team › Group". */
export const groupLabel = (groupId: string | null, groups: CustomerGroup[]) =>
  groupPath(groupId, groups).reverse().map((g) => g.name).join(" › ");

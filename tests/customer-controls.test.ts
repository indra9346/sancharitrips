import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { PGlite } from "@electric-sql/pglite";
import type { StaffRole } from "@/lib/types";

const staff = vi.hoisted(() => ({ role: null as string | null }));
vi.mock("@/lib/auth", () => ({
  getAuthenticatedActor: async () => null,
  requireStaff: async (allowed: StaffRole[]) => {
    if (!staff.role || !allowed.includes(staff.role as StaffRole)) throw new Error("UNAUTHORIZED_STAFF");
    return { userId: "00000000-0000-4000-8000-000000000001", email: "x@example.com", staffRole: staff.role, isDemoAdmin: true };
  },
}));
vi.mock("@/lib/revalidate", () => ({ refreshStorefront: () => undefined }));

import { GET, POST } from "@/app/api/account/route";
import { GET as ADMIN_GET, POST as ADMIN_POST } from "@/app/api/admin/customers/route";
import { PATCH as CHANGE, POST as LOOKUP } from "@/app/api/bookings/lookup/route";
import { ACCOUNT_COOKIE, encodeAccountSession, identityFromBooking } from "@/lib/account-session";
import { DEFAULT_CUSTOMER_ACCOUNTS, type AccountView } from "@/lib/customer-accounts";
import { emptyProfile, groupPath, resolveControls, type CustomerGroup, type CustomerSummary } from "@/lib/customer-controls";
import { resetDemoCustomersForTests } from "@/lib/data/customers";
import { getDemoState, resetDemoStateForTests, reserveSeatsDemo } from "@/lib/data/demo-store";
import { resetRateLimits } from "@/lib/rate-limit";
import { reservedSeatTravelers } from "@/lib/traveler-details";
import { createMigratedDb } from "./helpers/payment-backends";

const g = (o: Partial<CustomerGroup> & Pick<CustomerGroup, "id" | "level">): CustomerGroup => ({ name: o.id, parentId: null, access: null, showClosed: null, changeRequests: null, message: "", ...o });

describe("which setting wins", () => {
  const groups = [
    g({ id: "C", level: "cluster", access: false, showClosed: false, message: "cluster note" }),
    g({ id: "T", level: "team", parentId: "C", access: true }),
    g({ id: "G", level: "group", parentId: "T", changeRequests: false }),
  ];
  it("closest level first: customer, group, team, cluster, everyone", () => {
    const inG = { ...emptyProfile("9800000001"), groupId: "G" };
    expect(resolveControls(DEFAULT_CUSTOMER_ACCOUNTS, inG, groups)).toMatchObject({
      access: true, showClosed: false, changeRequests: false, groupMessage: "cluster note", from: { access: "T", showClosed: "C", changeRequests: "G" },
    });
    expect(resolveControls(DEFAULT_CUSTOMER_ACCOUNTS, { ...inG, access: false, showClosed: true }, groups)).toMatchObject({ access: false, showClosed: true, from: { access: "This customer" } });
    expect(resolveControls(DEFAULT_CUSTOMER_ACCOUNTS, { ...inG, groupId: "C" }, groups).access).toBe(false);
    expect(resolveControls({ ...DEFAULT_CUSTOMER_ACCOUNTS, allowChangeRequests: false }, undefined, groups)).toMatchObject({ access: true, changeRequests: false, from: { access: "Everyone" } });
  });
  it("the site-wide switch is the master, and broken parents never loop", () => {
    expect(resolveControls({ ...DEFAULT_CUSTOMER_ACCOUNTS, enabled: false }, { ...emptyProfile("9800000001"), access: true }, []).access).toBe(false);
    const loop = [g({ id: "A", level: "team", parentId: "B" }), g({ id: "B", level: "cluster", parentId: "A" })];
    expect(groupPath("A", loop).map((x) => x.id)).toEqual(["A", "B"]);
    expect(groupPath("gone", loop)).toEqual([]);
  });
});

const DEPARTURE = "22222222-2222-4222-8222-222222222205";
const ASHA = ["asha.test@example.com", "9800011111"] as const;
const RAVI = ["ravi.test@example.com", "9800022222"] as const;

describe("controls through the real routes", () => {
  let asha = "";
  let ravi = "";
  const book = (name: string, [email, phone]: readonly [string, string]) =>
    reserveSeatsDemo({
      departureId: DEPARTURE, userId: null, customerName: name, customerEmail: email, customerPhone: phone, bookingMode: "batch_seats", seatsRequested: 1,
      pickupPointId: null, payDepositOnly: false, paymentProvider: "upi", travelers: reservedSeatTravelers(name, phone, 1), coTravelerPreference: "open_mixed", preferenceNotes: "", whatsappOptIn: false,
    }).booking.bookingReference;
  const json = (method: string, body: unknown, cookie?: string) =>
    new NextRequest("http://localhost/api", { method, headers: { "Content-Type": "application/json", ...(cookie ? { cookie: `${ACCOUNT_COOKIE}=${cookie}` } : {}) }, body: JSON.stringify(body) });
  const open = async (cookie: string) => {
    const res = await GET(new NextRequest("http://localhost/api/account", { headers: { cookie: `${ACCOUNT_COOKIE}=${cookie}` } }));
    return { status: res.status, account: ((await res.json()) as { account?: AccountView | null }).account };
  };
  const admin = async (body: unknown) => {
    const res = await ADMIN_POST(json("POST", body));
    return { status: res.status, ...((await res.json()) as { id?: string; error?: string; changed?: number }) };
  };
  const patch = (keys: string[], p: object) => admin({ action: "update", keys, patch: p });
  const group = (o: object) => admin({ action: "save_group", group: { id: null, name: "X1", level: "group", parentId: null, access: null, showClosed: null, changeRequests: null, message: "", ...o } });
  const cookieFor = (who: readonly [string, string]) => encodeAccountSession(identityFromBooking(...who));

  beforeEach(() => {
    resetDemoStateForTests();
    resetDemoCustomersForTests();
    resetRateLimits();
    getDemoState().settings.customerAccounts = { ...DEFAULT_CUSTOMER_ACCOUNTS };
    staff.role = "owner";
    asha = book("Asha Rao", ASHA);
    ravi = book("Ravi K", RAVI);
  });

  it("only staff read it, support cannot change or download", async () => {
    const list = (q = "") => ADMIN_GET(new NextRequest(`http://localhost/api/admin/customers${q}`));
    staff.role = null;
    expect((await list()).status).toBe(403);
    staff.role = "support";
    expect((await list()).status).toBe(200);
    expect((await list("?format=csv")).status).toBe(403);
    expect((await patch([ASHA[1]], { access: false })).status).toBe(403);
    staff.role = "ops";
    expect((await patch([ASHA[1]], { access: false })).status).toBe(200);
    expect(await (await list("?format=csv")).text()).toMatch(/Asha Rao.*Paused/);
  });

  it("pausing one customer closes only their account, by phone, email or cookie, and leaves the booking alone", async () => {
    await patch([ASHA[1]], { access: false });
    expect((await open(cookieFor(ASHA))).status).toBe(403);
    for (const value of ASHA) expect((await POST(json("POST", { action: "sign_in", value }))).status).toBe(403);
    expect((await open(cookieFor(RAVI))).account?.trips[0].bookingReference).toBe(ravi);
    expect((await LOOKUP(json("POST", { bookingReference: asha, email: ASHA[0] }))).status).toBe(200);
    expect(book("Asha Rao", ASHA)).toMatch(/^SAN-/);
    await patch([ASHA[1]], { access: null });
    expect((await open(cookieFor(ASHA))).account?.trips).toHaveLength(2);
  });

  it("a cluster reaches its teams' customers; a customer's own setting wins", async () => {
    const cluster = (await group({ name: "South", level: "cluster", access: false, message: "Office closed Friday" })).id;
    const team = (await group({ name: "Team A", level: "team", parentId: cluster })).id;
    expect((await patch([ASHA[1], RAVI[1]], { groupId: team })).changed).toBe(2);
    expect((await open(cookieFor(ASHA))).status).toBe(403);
    await patch([RAVI[1]], { access: true, message: "Bring your ID" });
    expect((await open(cookieFor(RAVI))).account?.messages).toEqual(["Bring your ID", "Office closed Friday"]);
    // A phone number alone sees the group's message, never the personal one.
    const byPhone = (await (await POST(json("POST", { action: "sign_in", value: RAVI[1] }))).json()) as { account: AccountView };
    expect(byPhone.account.messages).toEqual(["Office closed Friday"]);
  });

  it("sign out everywhere ends older sessions, not new ones, and opening further does not escape it", async () => {
    const old = encodeAccountSession({ ...identityFromBooking(...ASHA), signedInAt: Date.now() - 60_000 });
    expect((await open(old)).account?.trips).toHaveLength(1);
    await patch([ASHA[1]], { signOut: true });
    expect((await open(old)).account).toBeNull();
    const phoneOnly = encodeAccountSession({ email: "", phone: ASHA[1], refs: [], signedInAt: Date.now() - 60_000 });
    expect((await POST(json("POST", { action: "unlock", value: ASHA[0] }, phoneOnly))).status).toBe(400);
    await new Promise((r) => setTimeout(r, 5));
    expect((await open(cookieFor(ASHA))).account?.trips).toHaveLength(1);
  });

  it("online change requests follow the customer's setting", async () => {
    const ask = () => CHANGE(json("PATCH", { bookingReference: asha, email: ASHA[0], requestType: "cancel", reason: "Plans changed for us" }));
    await patch([ASHA[1]], { changeRequests: false });
    expect((await ask()).status).toBe(403);
    expect(((await (await LOOKUP(json("POST", { bookingReference: asha, email: ASHA[0] }))).json()) as { bookingView: { changeRequestsAllowed: boolean } }).bookingView.changeRequestsAllowed).toBe(false);
    await patch([ASHA[1]], { changeRequests: null });
    expect((await ask()).status).toBe(200);
    // Cancelled now: hidden from the history for this customer only.
    await patch([ASHA[1]], { showClosed: false });
    expect((await open(cookieFor(ASHA))).account?.trips).toHaveLength(0);
  });

  it("tracks sign-ins and lists every customer once with correct totals", async () => {
    book("Asha R", [ASHA[0].toUpperCase(), "+91 98000 11111"]);
    await POST(json("POST", { action: "sign_in", value: ASHA[1] }));
    await open(cookieFor(ASHA));
    const { customers } = (await (await ADMIN_GET(new NextRequest("http://localhost/api/admin/customers"))).json()) as { customers: CustomerSummary[] };
    const a = customers.filter((c) => c.key === ASHA[1]);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ emails: [ASHA[0]], upcoming: 2, closed: 0, profile: { signInCount: 1 } });
    expect(a[0].profile.lastSeenAt).toBeTruthy();
  });

  it("refuses bad structure, unknown customers and deleting a group with people in it", async () => {
    const team = (await group({ name: "Team A", level: "team" })).id;
    expect((await group({ name: "team a" })).error).toMatch(/already used/);
    expect((await group({ name: "Big", level: "cluster", parentId: team })).status).toBe(400);
    expect((await patch(["9000000000"], { access: false })).status).toBe(400);
    expect((await patch([ASHA[1]], {})).status).toBe(400);
    expect((await patch([ASHA[1]], { role: "owner" })).status).toBe(400);
    await patch([ASHA[1]], { groupId: team });
    expect((await admin({ action: "delete_group", id: team })).error).toMatch(/Move its customers/);
    await patch([ASHA[1]], { groupId: null });
    expect((await admin({ action: "delete_group", id: team })).status).toBe(200);
  });
});

describe("the database functions on the real migrations", () => {
  let db: PGlite;
  const q = async <T>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
  const save = async (id: string | null, name: string, level: string, parent: string | null, access: boolean | null = null, role = "owner") =>
    (await q<{ id: string }>("SELECT public.admin_save_customer_group($1,$2,$3,$4,$5,NULL,NULL,'',NULL,$6) AS id", [id, name, level, parent, access, role]))[0].id;
  const update = (keys: string[], patch: object, role = "ops") => q("SELECT public.admin_update_customers($1,$2::jsonb,NULL,$3)", [keys, JSON.stringify(patch), role]);
  const profile = async (key: string) => (await q<Record<string, unknown>>("SELECT * FROM public.customer_profiles WHERE customer_key=$1", [key]))[0];

  beforeAll(async () => {
    db = await createMigratedDb();
    await db.exec(`
      INSERT INTO public.trips (slug,title,destination,region,tagline,summary,duration_days,duration_nights,difficulty,vibe,base_price_paise,private_group_price_paise,private_discount_percent,deposit_percent,hero_image_url,is_published)
        VALUES ('cc-trip','Control Trip','T','T','t','s',2,1,'Easy','calm',500000,2500000,10,30,'/x.jpg',true);`);
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
    const dep = (await q<{ id: string }>(
      "SELECT public.admin_save_departure(NULL,(SELECT id FROM public.trips WHERE slug='cc-trip'),'CC-1',$1,$2,6,3,'open_batch',$3,$4,NULL,true,NULL,'owner') AS id",
      [day(40).slice(0, 10), day(42).slice(0, 10), day(37), day(36)]
    ))[0].id;
    for (const [ref, phone] of [["SAN-CCAAAA", "+91 98000 00001"], ["SAN-CCBBBB", "9800000002"]])
      await q(
        `SELECT * FROM public.reserve_departure_seats($1,$2,NULL,'A','a@example.com',$3,'batch_seats',1,NULL,100000,100000,0,0,100000,100000,NULL,15,'{}'::jsonb,'{}'::jsonb,'upi','[{"fullName":"A","emergencyContact":"+919800000000"}]'::jsonb,'open_mixed','',false,'v1')`,
        [ref, dep, phone]
      );
  }, 120_000);
  afterAll(() => db?.close());

  it("lists every booking for Admin in the My Trips shape", async () => {
    const [{ rows }] = await q<{ rows: Record<string, unknown>[] }>("SELECT public.admin_customer_bookings() AS rows");
    expect(rows.map((r) => r.booking_reference).sort()).toEqual(["SAN-CCAAAA", "SAN-CCBBBB"]);
    expect(rows[0]).toMatchObject({ trip_title: "Control Trip", payment_waiting: false, travellers_missing: 1 });
  });

  it("changes only what was sent, keeps null as 'follow the group', and records each change", async () => {
    const cluster = await save(null, "South", "cluster", null, false);
    const before = JSON.stringify(await q("SELECT * FROM public.bookings ORDER BY id"));
    await update(["9800000001", "9800000002"], { groupId: cluster, staffNote: " vip " });
    await update(["9800000001"], { access: true });
    expect(await profile("9800000001")).toMatchObject({ group_id: cluster, access: true, staff_note: "vip", signed_out_at: null });
    await update(["9800000001"], { access: null, signOut: true });
    expect(await profile("9800000001")).toMatchObject({ access: null, staff_note: "vip" });
    expect((await profile("9800000001")).signed_out_at).not.toBeNull();
    expect((await profile("9800000002")).signed_out_at).toBeNull();
    const [{ n }] = await q<{ n: number }>("SELECT count(*)::int AS n FROM public.audit_logs WHERE entity_type='customer'");
    expect(n).toBe(4);
    expect(JSON.stringify(await q("SELECT * FROM public.bookings ORDER BY id"))).toBe(before);
  });

  it("is all or nothing, checks roles and keeps the levels in order", async () => {
    await expect(update(["9800000002", "9999999999"], { access: false })).rejects.toThrow(/no booking/);
    expect((await profile("9800000002")).access).toBeNull();
    await expect(update(["9800000001"], { access: false }, "support")).rejects.toThrow(/Only the owner/);
    await expect(save(null, "Nope", "group", null, null, "support")).rejects.toThrow(/Only the owner/);
    const cluster = await save(null, "North", "cluster", null);
    const team = await save(null, "Team N", "team", cluster);
    await expect(save(null, "Other", "team", team)).rejects.toThrow(/goes inside/);
    await expect(save(cluster, "North", "team", null)).rejects.toThrow(/inside it first/);
    await expect(save(null, " north ", "group", null)).rejects.toThrow(/already used/);
    await expect(q("SELECT public.admin_delete_customer_group($1,NULL,'owner')", [cluster])).rejects.toThrow(/Move its/);
    await q("SELECT public.admin_delete_customer_group($1,NULL,'owner')", [team]);
    await q("SELECT public.admin_delete_customer_group($1,NULL,'owner')", [cluster]);
  });

  it("counts sign-ins and limits visit writes", async () => {
    const seen = (s: boolean) => q("SELECT public.customer_account_seen($1,$2)", [["9800000002", "9800000002", "bad"], s]);
    await seen(true);
    await seen(true);
    const a = await profile("9800000002");
    await seen(false);
    const b = await profile("9800000002");
    expect(b.sign_in_count).toBe(2);
    expect(b.last_seen_at).toEqual(a.last_seen_at);
  });

  it("is closed to the public API roles", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const t of ["customer_groups", "customer_profiles", "customer_booking_rows"])
        expect((await q<{ ok: boolean }>("SELECT has_table_privilege($1,$2,'SELECT') AS ok", [role, `public.${t}`]))[0].ok).toBe(false);
      for (const f of ["admin_customer_bookings()", "customer_account_seen(text[],boolean)", "admin_update_customers(text[],jsonb,uuid,text)", "admin_delete_customer_group(uuid,uuid,text)", "customer_account_bookings(text,text)"])
        expect((await q<{ ok: boolean }>("SELECT has_function_privilege($1,$2,'EXECUTE') AS ok", [role, `public.${f}`]))[0].ok).toBe(false);
    }
  });
});

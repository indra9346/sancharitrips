import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import type { PGlite } from "@electric-sql/pglite";
import { DELETE, GET, POST } from "@/app/api/account/route";
import { ACCOUNT_COOKIE, decodeAccountSession, encodeAccountSession, identityFromBooking } from "@/lib/account-session";
import { customerAccountsSchema } from "@/lib/admin/content-schemas";
import { DEFAULT_CUSTOMER_ACCOUNTS, buildAccountView, mergeCustomerAccounts, phoneKey, readContact, tripStage, type AccountBookingRow, type AccountView } from "@/lib/customer-accounts";
import { getDemoState, resetDemoStateForTests, reserveSeatsDemo } from "@/lib/data/demo-store";
import { resetRateLimits } from "@/lib/rate-limit";
import { reservedSeatTravelers } from "@/lib/traveler-details";
import { createMigratedDb } from "./helpers/payment-backends";

const row = (o: Partial<AccountBookingRow> = {}): AccountBookingRow => ({
  bookingReference: "SAN-AAAAAA", customerName: "Asha Rao", customerEmail: "asha@example.com", customerPhone: "+91 98000 00001",
  bookingMode: "batch_seats", seats: 2, status: "confirmed", totalPaise: 100, paidPaise: 100, duePaise: 0, refundedPaise: 0, balanceDueAt: null,
  holdExpiresAt: null, createdAt: "2026-12-01T00:00:00Z", tripTitle: "Udupi", tripSlug: "udupi", tripPublished: true, tripImageUrl: "",
  startDate: "2027-01-10", endDate: "2027-01-11", paymentWaiting: false, paymentRejected: false, travellersMissing: 0, ...o,
});
const TODAY = "2026-12-18";
const opts = { showClosed: true, today: TODAY };

describe("who the account belongs to", () => {
  it("reads every way of typing one phone, and emails in any case", () => {
    for (const p of ["9800000001", "+91 98000 00001", "098000-00001", "919800000001"]) expect(readContact(p)).toEqual({ kind: "phone", key: "9800000001" });
    expect(readContact(" Asha@Example.com ")).toEqual({ kind: "email", key: "asha@example.com" });
    for (const bad of ["", "asha", "12", "a@b", "%%%%%%%%%%", "________@"]) expect(readContact(bad)).toBeNull();
  });

  it("a phone alone lists trips without names, contacts or booking IDs; both details open them", () => {
    const rows = [row(), row({ bookingReference: "SAN-BBBBBB", customerEmail: "ravi@example.com", customerName: "Ravi K" }), row({ bookingReference: "SAN-CCCCCC", customerEmail: "x@y.com", customerPhone: "9111111111" })];
    const list = buildAccountView(rows, { email: "", phone: "9800000001", refs: [] }, opts);
    expect(list.trips).toHaveLength(2);
    expect(list.trips.every((t) => !t.unlocked && t.bookingReference === null && t.email === null)).toBe(true);
    expect(JSON.stringify(list)).not.toMatch(/SAN-|@example|Asha|Ravi|98000/);

    const full = buildAccountView(rows, identityFromBooking("asha@example.com", "9800000001"), opts);
    expect(full.trips.filter((t) => t.unlocked).map((t) => t.bookingReference)).toEqual(["SAN-AAAAAA"]);
    expect(full.firstName).toBe("Asha");
  });

  it("a booking ID from someone else's booking never opens it", () => {
    const other = row({ bookingReference: "SAN-CCCCCC", customerEmail: "x@y.com", customerPhone: "9111111111" });
    expect(buildAccountView([other], { email: "", phone: "9800000001", refs: ["SAN-CCCCCC"] }, opts).trips).toEqual([]);
  });
});

describe("status shown to the customer", () => {
  const now = Date.parse("2026-12-18T06:00:00Z");
  it.each([
    [{ status: "pending_payment", holdExpiresAt: "2026-12-18T07:00:00Z" }, "pay_now"],
    [{ status: "pending_payment", holdExpiresAt: "2026-12-18T05:00:00Z" }, "lapsed"],
    [{ status: "pending_payment", holdExpiresAt: null, paymentWaiting: true }, "checking"],
    [{ status: "pending_payment", holdExpiresAt: "2026-12-18T07:00:00Z", paymentRejected: true }, "pay_again"],
    [{ status: "deposit_paid" }, "advance_paid"],
    [{ status: "confirmed" }, "confirmed"],
    [{ status: "confirmed", endDate: "2026-12-17" }, "completed"],
    [{ status: "confirmed", endDate: "2026-12-18" }, "confirmed"],
    [{ status: "cancelled" }, "cancelled"],
    [{ status: "expired" }, "lapsed"],
  ] as [Partial<AccountBookingRow>, string][])("%o is %s", (o, stage) => expect(tripStage(row(o), TODAY, now)).toBe(stage));

  it("puts the next trip first and can hide closed bookings", () => {
    const rows = [row({ bookingReference: "L", startDate: "2027-03-01", endDate: "2027-03-02" }), row({ bookingReference: "X", status: "cancelled" }), row({ bookingReference: "D", startDate: "2026-11-01", endDate: "2026-11-02" }), row({ bookingReference: "N" })];
    const who = identityFromBooking("asha@example.com", "9800000001");
    expect(buildAccountView(rows, who, opts).trips.map((t) => t.bookingReference)).toEqual(["N", "L", "X", "D"]);
    expect(buildAccountView(rows, who, { ...opts, showClosed: false }).trips.map((t) => t.bookingReference)).toEqual(["N", "L", "D"]);
  });
});

describe("session cookie", () => {
  const who = { email: "asha@example.com", phone: "9800000001", refs: ["SAN-AAAAAA"] };
  it("round-trips, and rejects changed, expired or malformed values", () => {
    const v = encodeAccountSession(who);
    expect(decodeAccountSession(v)).toMatchObject(who);
    const forged = Buffer.from(JSON.stringify({ e: "victim@example.com", p: "", r: [], x: Date.now() + 1e9 })).toString("base64url");
    expect(decodeAccountSession(`${forged}.${v.split(".")[1]}`)).toBeNull();
    expect(decodeAccountSession(v, Date.now() + 91 * 86_400_000)).toBeNull();
    for (const bad of [undefined, "", "a", "a.b", `${v}.c`]) expect(decodeAccountSession(bad)).toBeNull();
  });
});

describe("admin switches", () => {
  it("defaults on, survives broken values, and never leaves customers without a way in", () => {
    expect(mergeCustomerAccounts(undefined)).toEqual(DEFAULT_CUSTOMER_ACCOUNTS);
    expect(mergeCustomerAccounts({ enabled: false, allowPhone: "no" })).toMatchObject({ enabled: false, allowPhone: true });
    expect(customerAccountsSchema.safeParse(DEFAULT_CUSTOMER_ACCOUNTS).success).toBe(true);
    expect(customerAccountsSchema.safeParse({ ...DEFAULT_CUSTOMER_ACCOUNTS, allowPhone: false, allowEmail: false }).success).toBe(false);
  });
});

describe("several customers using the account API", () => {
  const DEPARTURE = "22222222-2222-4222-8222-222222222205";
  const call = (method: string, body?: unknown, cookie?: string) =>
    new NextRequest("http://localhost/api/account", { method, headers: { "Content-Type": "application/json", ...(cookie ? { cookie: `${ACCOUNT_COOKIE}=${cookie}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const cookieOf = (res: Response) => /sanchari_account=([^;]*)/.exec(res.headers.get("set-cookie") ?? "")?.[1];
  const book = (name: string, email: string, phone: string, seats = 1) =>
    reserveSeatsDemo({
      departureId: DEPARTURE, userId: null, customerName: name, customerEmail: email, customerPhone: phone, bookingMode: "batch_seats", seatsRequested: seats,
      pickupPointId: null, payDepositOnly: false, paymentProvider: "upi", travelers: reservedSeatTravelers(name, phone, seats), coTravelerPreference: "open_mixed", preferenceNotes: "", whatsappOptIn: false,
    }).booking.bookingReference;
  beforeEach(() => {
    resetDemoStateForTests();
    resetRateLimits();
    getDemoState().settings.customerAccounts = { ...DEFAULT_CUSTOMER_ACCOUNTS };
  });

  it("each customer sees only their own bookings, and all of them", async () => {
    const a1 = book("Asha Rao", "asha.test@example.com", "+91 98000 11111");
    const a2 = book("Asha Rao", "Asha.Test@example.com", "9800011111");
    const r1 = book("Ravi K", "ravi.test@example.com", "9800022222");
    for (const [email, phone, refs] of [["asha.test@example.com", "9800011111", [a1, a2]], ["ravi.test@example.com", "9800022222", [r1]]] as const) {
      const res = await GET(call("GET", undefined, encodeAccountSession(identityFromBooking(email, phone))));
      const { account } = (await res.json()) as { account: AccountView };
      expect(account.trips.map((t) => t.bookingReference).sort()).toEqual([...refs].sort());
      expect(res.headers.get("cache-control")).toContain("no-store");
    }
  });

  it("phone sign-in lists, the email opens, a wrong email does not", async () => {
    const ref = book("Asha Rao", "asha.test@example.com", "9800011111");
    const signIn = await POST(call("POST", { action: "sign_in", value: "+91 98000 11111" }));
    expect(signIn.status).toBe(200);
    expect(((await signIn.json()) as { account: AccountView }).account.trips[0].unlocked).toBe(false);
    const cookie = cookieOf(signIn);
    expect((await POST(call("POST", { action: "unlock", value: "wrong@example.com" }, cookie))).status).toBe(400);
    const opened = await POST(call("POST", { action: "unlock", value: "asha.test@example.com" }, cookie));
    expect(((await opened.json()) as { account: AccountView }).account.trips[0].bookingReference).toBe(ref);
  });

  it("unknown contacts, signed-out visitors, switches and repeated guesses are handled", async () => {
    expect((await POST(call("POST", { action: "sign_in", value: "9000000000" }))).status).toBe(404);
    expect(await (await GET(call("GET"))).json()).toEqual({ account: null });
    expect(cookieOf(await DELETE())).toBe("");
    getDemoState().settings.customerAccounts.allowPhone = false;
    expect((await POST(call("POST", { action: "sign_in", value: "9800011111" }))).status).toBe(400);
    getDemoState().settings.customerAccounts.enabled = false;
    expect((await GET(call("GET"))).status).toBe(403);
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await POST(call("POST", { action: "sign_in", value: "9000000000" }))).status;
    expect(last).toBe(429);
  });
});

describe("customer_account_bookings on the real migrations", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await createMigratedDb();
    await db.exec(`
      INSERT INTO public.trips (slug,title,destination,region,tagline,summary,duration_days,duration_nights,difficulty,vibe,base_price_paise,private_group_price_paise,private_discount_percent,deposit_percent,hero_image_url,is_published)
        VALUES ('acc-trip','Account Trip','T','T','t','s',2,1,'Easy','calm',500000,2500000,10,30,'/x.jpg',true);
      INSERT INTO public.departures (trip_id,departure_code,start_date,end_date,booking_cutoff_at,preference_deadline_at)
        SELECT id,'ACC-1','2027-02-01','2027-02-02','2027-01-31T00:00:00Z','2027-01-30T00:00:00Z' FROM public.trips WHERE slug='acc-trip';`);
    for (const [ref, email, phone] of [["SAN-1", "Asha@Example.com", "+91 98000 00001"], ["SAN-2", "other@example.com", "9800000001"], ["SAN-3", "ravi_k@example.com", "9800000002"], ["SAN-4", "raviXk@example.com", "9800000003"]]) {
      await db.query(
        `INSERT INTO public.bookings (booking_reference,departure_id,customer_name,customer_email,customer_phone,booking_mode,seats_requested,unit_price_paise,subtotal_paise,total_paise,amount_due_paise)
         SELECT $1,id,'N',$2,$3,'batch_seats',1,500000,500000,500000,500000 FROM public.departures WHERE departure_code='ACC-1'`, [ref, email, phone]);
    }
  }, 120_000);
  afterAll(() => db?.close());
  const refs = async (email: string, phone: string) =>
    (await db.query<{ booking_reference: string }>("SELECT * FROM public.customer_account_bookings($1,$2)", [email, phone])).rows.map((r) => r.booking_reference).sort();

  it("matches normalised phone and email exactly, never as a pattern", async () => {
    expect(await refs("asha@example.com", "")).toEqual(["SAN-1"]);
    expect(await refs("", phoneKey("+91 98000 00001"))).toEqual(["SAN-1", "SAN-2"]);
    expect(await refs("ravi_k@example.com", "")).toEqual(["SAN-3"]);
    expect(await refs("%", "")).toEqual([]);
    expect(await refs("", "")).toEqual([]);
  });

  it("cannot be called by website visitors directly", async () => {
    const r = await db.query<{ a: boolean; b: boolean; c: boolean }>(
      "SELECT has_function_privilege('anon','public.customer_account_bookings(text,text)','execute') a, has_function_privilege('authenticated','public.customer_account_bookings(text,text)','execute') b, has_function_privilege('service_role','public.customer_account_bookings(text,text)','execute') c");
    expect(r.rows[0]).toEqual({ a: false, b: false, c: true });
  });
});

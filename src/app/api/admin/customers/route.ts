import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { controlsFor, GROUP_LEVELS, MAX_BULK_CUSTOMERS, MAX_CUSTOMER_MESSAGE, MAX_STAFF_NOTE } from "@/lib/customer-controls";
import { CustomerError, deleteCustomerGroup, groupLabel, listCustomers, saveCustomerGroup, updateCustomers } from "@/lib/data/customers";
import { getSiteSettings } from "@/lib/data/repository";
import { sanitizeCsvCell } from "@/lib/privacy";

export const dynamic = "force-dynamic";
const PRIVATE = { "Cache-Control": "private, no-store" };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers: PRIVATE });

const choice = z.boolean().nullable();
const message = z.string().trim().max(MAX_CUSTOMER_MESSAGE, `Keep the message under ${MAX_CUSTOMER_MESSAGE} characters.`);
const schema = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("update"),
    keys: z.array(z.string().regex(/^\d{8,10}$/)).min(1, "Choose a customer first.").max(MAX_BULK_CUSTOMERS, `Choose at most ${MAX_BULK_CUSTOMERS} customers.`),
    patch: z
      .strictObject({
        groupId: z.uuid().nullable().optional(),
        access: choice.optional(),
        showClosed: choice.optional(),
        changeRequests: choice.optional(),
        message: message.optional(),
        staffNote: z.string().trim().max(MAX_STAFF_NOTE, `Keep the note under ${MAX_STAFF_NOTE} characters.`).optional(),
        signOut: z.literal(true).optional(),
      })
      .refine((p) => Object.keys(p).length > 0, "Nothing to change."),
  }),
  z.strictObject({
    action: z.literal("save_group"),
    group: z.strictObject({
      id: z.uuid().nullable(),
      name: z.string().trim().min(2, "Give it a name.").max(60, "Keep the name under 60 characters."),
      level: z.enum(GROUP_LEVELS),
      parentId: z.uuid().nullable(),
      access: choice,
      showClosed: choice,
      changeRequests: choice,
      message,
    }),
  }),
  z.strictObject({ action: z.literal("delete_group"), id: z.uuid() }),
]);

/** Every customer with their trips, controls and groups. `?format=csv` downloads the list (owner and operations). */
export async function GET(request: NextRequest) {
  const csv = request.nextUrl.searchParams.get("format") === "csv";
  try {
    await requireStaff(csv ? ["owner", "ops"] : ["owner", "ops", "support"]);
  } catch {
    return fail("Admin sign-in required.", 403);
  }
  try {
    const data = await listCustomers();
    if (!csv) return NextResponse.json(data, { headers: PRIVATE });
    const site = (await getSiteSettings()).settings.customerAccounts;
    const of = controlsFor(site, { profiles: data.customers.map((c) => c.profile), groups: data.groups });
    const inr = (paise: number) => (paise / 100).toFixed(2);
    const lines = [
      ["Name", "Phone", "Emails", "Cluster / team / group", "Bookings", "Upcoming", "Completed", "Cancelled", "Paid INR", "Refunded INR", "Balance INR", "Last booked", "My Trips", "Last opened My Trips", "Sign-ins"],
      ...data.customers.map((c) => [
        c.name, c.phone, c.emails.join("; "), groupLabel(c.profile.groupId, data.groups), c.trips.length, c.upcoming, c.completed, c.closed,
        inr(c.paidPaise), inr(c.refundedPaise), inr(c.balancePaise), c.lastBookedAt, of({ customerPhone: c.phone }).access ? "On" : "Paused", c.profile.lastSeenAt ?? "", c.profile.signInCount,
      ]),
    ];
    return new NextResponse(`\uFEFF${lines.map((l) => l.map(sanitizeCsvCell).join(",")).join("\r\n")}`, {
      headers: { ...PRIVATE, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="sanchari-customers.csv"' },
    });
  } catch (err) {
    console.error("[customers] could not load:", err instanceof Error ? err.message : err);
    return fail("Could not load customers. Please try again.", 500);
  }
}

export async function POST(request: NextRequest) {
  let actor;
  try {
    actor = await requireStaff(["owner", "ops"]);
  } catch {
    return fail("Only the owner or operations staff can change customers.", 403);
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Please check the form.", 400);
  const who = { userId: actor.isDemoAdmin ? null : actor.userId, staffRole: actor.staffRole! };
  const body = parsed.data;
  try {
    if (body.action === "update") return NextResponse.json({ ok: true, changed: await updateCustomers(body.keys, body.patch, who) }, { headers: PRIVATE });
    if (body.action === "save_group") return NextResponse.json({ ok: true, id: await saveCustomerGroup(body.group, who) }, { headers: PRIVATE });
    await deleteCustomerGroup(body.id, who);
    return NextResponse.json({ ok: true }, { headers: PRIVATE });
  } catch (err) {
    if (err instanceof CustomerError) return fail(err.message, 400);
    console.error("[customers] could not save:", err instanceof Error ? err.message : err);
    return fail("Could not save. Nothing was changed.", 500);
  }
}

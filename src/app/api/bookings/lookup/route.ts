import { NextRequest, NextResponse } from "next/server";
import { resolveControls } from "@/lib/customer-controls";
import { getCustomerControls } from "@/lib/data/customers";
import { getBookingSeatNumbers, getCustomerTripCrew } from "@/lib/data/owner-ops";
import { getSiteSettings, lookupCustomerBooking, requestCustomerBookingChange } from "@/lib/data/repository";
import type { CustomerAccountSettings } from "@/lib/customer-accounts";
import { verifyBookingLookupToken } from "@/lib/lookup-token";
import { buildCustomerPaymentView } from "@/lib/payments/customer-view";
import { checkRateLimit } from "@/lib/rate-limit";
import { refreshStorefront } from "@/lib/revalidate";
import { bookingLookupSchema, cancellationRequestSchema } from "@/lib/validation";

/** Online cancel/reschedule requests for this customer. If the controls cannot be read, the site-wide switch decides. */
async function changeRequestsAllowed(customerPhone: string, site: CustomerAccountSettings): Promise<boolean> {
  try {
    const data = await getCustomerControls([{ customerPhone }]);
    return resolveControls(site, data.profiles[0], data.groups).changeRequests;
  } catch (err) {
    console.error("[lookup] customer controls could not be read:", err instanceof Error ? err.message : err);
    return site.allowChangeRequests;
  }
}

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkRateLimit(`lookup:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many lookup attempts. Please wait a minute." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = bookingLookupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Enter booking reference and email." },
      { status: 400 }
    );
  }

  const optionalToken =
    typeof (body as Record<string, unknown>)?.token === "string"
      ? String((body as Record<string, unknown>).token)
      : null;

  if (optionalToken) {
    const validToken = verifyBookingLookupToken(
      parsed.data.bookingReference,
      parsed.data.email,
      optionalToken
    );
    if (!validToken) {
      return NextResponse.json({ error: "Invalid receipt token." }, { status: 403 });
    }
  }

  const result = await lookupCustomerBooking(parsed.data.bookingReference, parsed.data.email);
  if (!result) {
    return NextResponse.json(
      { error: "No matching booking found for that reference and email." },
      { status: 404 }
    );
  }

  const [payment, seatNumbers, crew, site] = await Promise.all([
    buildCustomerPaymentView(result.booking),
    getBookingSeatNumbers(result.booking.id),
    getCustomerTripCrew({
      departureId: result.booking.departureId,
      bookingStatus: result.booking.status,
      startDate: result.departure.startDate,
      endDate: result.departure.endDate,
    }),
    getSiteSettings(),
  ]);
  return NextResponse.json({
    bookingView: { ...result, seatNumbers, crew, whatsappChannelUrl: site.settings.socialLinks.whatsappChannelUrl || undefined, changeRequestsAllowed: await changeRequestsAllowed(result.booking.customerPhone, site.settings.customerAccounts) },
    payment,
  });
}

export async function PATCH(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkRateLimit(`lookup-change:${ip}`, 8, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = cancellationRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request details." },
      { status: 400 }
    );
  }

  const [site, existing] = await Promise.all([getSiteSettings(), lookupCustomerBooking(parsed.data.bookingReference, parsed.data.email)]);
  // An unknown booking falls through to the usual "not found" answer below.
  if (existing && !(await changeRequestsAllowed(existing.booking.customerPhone, site.settings.customerAccounts))) {
    return NextResponse.json({ error: "Online change requests are switched off. Please message us on WhatsApp." }, { status: 403 });
  }

  try {
    const { outcome } = await requestCustomerBookingChange(parsed.data);
    refreshStorefront();
    return NextResponse.json({
      ok: true,
      outcome,
      message:
        outcome === "cancelled_unpaid"
          ? "Booking cancelled. Nothing was paid, so there is nothing to refund and the seats are free again."
          : "Your request has been logged for operations review.",
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not record request." },
      { status: 404 }
    );
  }
}


import { NextRequest, NextResponse } from "next/server";
import { identityFromBooking, setAccountCookie } from "@/lib/account-session";
import { getAuthenticatedActor } from "@/lib/auth";
import { resolveControls } from "@/lib/customer-controls";
import { getCustomerControls } from "@/lib/data/customers";
import { createAtomicBookingHold, getSiteSettings, getUpiPaymentSettings } from "@/lib/data/repository";
import { getPaymentGatewayStatus } from "@/lib/env";
import { signBookingLookupToken } from "@/lib/lookup-token";
import { getPaymentProvider } from "@/lib/payments/provider";
import { paymentErrorMessage } from "@/lib/payments/upi";
import { buildUpiInstructions } from "@/lib/payments/upi-qr";
import { maintenanceState } from "@/lib/maintenance";
import { checkRateLimit } from "@/lib/rate-limit";
import { refreshStorefront } from "@/lib/revalidate";
import { reservedSeatTravelers } from "@/lib/traveler-details";
import { checkoutSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkRateLimit(`hold:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many booking attempts. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Please check the booking form fields.",
        issues: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  // Booking closed for maintenance (lib/maintenance.ts), also for a page opened before it began.
  const site = await getSiteSettings();
  if (maintenanceState(site.settings.hosting.maintenance, Boolean(site.fromBackup)).paused) {
    return NextResponse.json({ error: "Online booking is paused while we upgrade the site. Please message us on WhatsApp to book.", code: "MAINTENANCE" }, { status: 503 });
  }

  const method = getPaymentGatewayStatus().provider;

  // Never hold seats that cannot be paid for: check the owner's UPI is switched on first.
  const upiSettings = method === "upi" ? await getUpiPaymentSettings() : null;
  if (upiSettings && !upiSettings.isEnabled) {
    return NextResponse.json(
      {
        error:
          "Online payment isn't switched on yet, so seats can't be held right now. Please message us on WhatsApp to book.",
        code: "UPI_DISABLED",
      },
      { status: 503 }
    );
  }

  // Full payment only. A page opened before the change may still ask for an advance: say so clearly
  // instead of charging an amount the customer did not see.
  if (parsed.data.payDepositOnly) {
    return NextResponse.json({ error: "This trip takes the full amount at booking. Please check the amount and continue.", code: "ADVANCE_CLOSED" }, { status: 409 });
  }

  try {
    const actor = await getAuthenticatedActor();
    const hold = await createAtomicBookingHold({
      departureId: parsed.data.departureId,
      userId: actor && !actor.isDemoAdmin ? actor.userId : null,
      customerName: parsed.data.customerName,
      customerEmail: parsed.data.customerEmail,
      customerPhone: parsed.data.customerPhone,
      bookingMode: parsed.data.bookingMode,
      seatsRequested: parsed.data.seatsRequested,
      pickupPointId: parsed.data.pickupPointId,
      payDepositOnly: parsed.data.payDepositOnly,
      paymentProvider: method,
      // Step 1 of booking sends no traveller details: each seat is saved for now in the name of
      // the person booking ("Traveller 2", … for the rest) and completed later from My Booking.
      travelers:
        parsed.data.travelers && parsed.data.travelers.length > 0
          ? parsed.data.travelers
          : reservedSeatTravelers(parsed.data.customerName, parsed.data.customerPhone, parsed.data.seatsRequested),
      coTravelerPreference: parsed.data.coTravelerPreference,
      preferenceNotes: parsed.data.preferenceNotes ?? "",
      whatsappOptIn: parsed.data.whatsappOptIn,
      womenOnlyConfirmed: parsed.data.womenOnlyConfirmed,
      preferredSeats: parsed.data.bookingMode === "batch_seats" ? parsed.data.preferredSeats ?? null : null,
      couponCode: parsed.data.couponCode || null,
    });

    refreshStorefront();
    const lookupToken = signBookingLookupToken(hold.bookingReference, parsed.data.customerEmail);
    // My Trips: the booking itself is the sign-up. This device is now signed in with the phone and
    // email just used, so the customer can go straight to their account.
    const accounts = (await getSiteSettings()).settings.customerAccounts;
    const accountOn = accounts.enabled;
    // A paused customer books and pays as usual; they just stay on this page afterwards.
    // The seats are already held, so nothing here may fail the booking.
    const openAccount =
      accountOn &&
      (await getCustomerControls([{ customerPhone: parsed.data.customerPhone }])
        .then((d) => resolveControls(accounts, d.profiles[0], d.groups).access)
        .catch(() => true));
    const reply = (payload: Record<string, unknown>) => {
      const res = NextResponse.json(payload);
      if (accountOn) setAccountCookie(res, identityFromBooking(parsed.data.customerEmail, parsed.data.customerPhone));
      return res;
    };
    const base = {
      bookingId: hold.bookingId,
      bookingReference: hold.bookingReference,
      holdExpiresAt: hold.holdExpiresAt,
      amountDuePaise: hold.amountDuePaise,
      seatNumbers: hold.seatNumbers,
      couponDiscountPaise: hold.couponDiscountPaise,
      lookupToken,
      openAccount,
    };

    // A coupon covered everything: the booking is already confirmed, no payment step.
    if (hold.bookingStatus === "confirmed") {
      return reply({ ...base, paymentMethod: "free", freeConfirmed: true, upi: null, paymentOrder: null });
    }

    if (upiSettings) {
      const upi = await buildUpiInstructions({
        settings: upiSettings,
        amountPaise: hold.amountDuePaise,
        bookingReference: hold.bookingReference,
        holdExpiresAt: hold.holdExpiresAt,
      });
      return reply({ ...base, paymentMethod: "upi", upi, paymentOrder: null });
    }

    const paymentOrder = await getPaymentProvider().createOrder({
      bookingId: hold.bookingId,
      bookingReference: hold.bookingReference,
      amountPaise: hold.amountDuePaise,
      currency: "INR",
      customerName: parsed.data.customerName,
      customerEmail: parsed.data.customerEmail,
    });
    return reply({ ...base, paymentMethod: paymentOrder.provider, upi: null, paymentOrder });
  } catch (err) {
    const raw = err instanceof Error ? err.message : null;
    const message = paymentErrorMessage(raw, "Could not hold seats.");
    const seatTaken = Boolean(raw && raw.startsWith("SEAT_TAKEN"));
    if (raw && raw.startsWith("WOMEN_ONLY")) {
      return NextResponse.json({ error: message, code: "WOMEN_ONLY" }, { status: 400 });
    }
    // The advance was asked for on a date that no longer offers it: the page shows the full amount again.
    if (raw && raw.startsWith("ADVANCE_CLOSED")) {
      return NextResponse.json({ error: message, code: "ADVANCE_CLOSED" }, { status: 409 });
    }
    return NextResponse.json({ error: message, code: seatTaken ? "SEAT_TAKEN" : undefined }, { status: 409 });
  }
}

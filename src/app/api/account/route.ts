import { NextRequest, NextResponse } from "next/server";
import { ACCOUNT_COOKIE, clearAccountCookie, decodeAccountSession, setAccountCookie } from "@/lib/account-session";
import { belongsTo, buildAccountView, emailKey, isUnlocked, phoneKey, readContact, type AccountIdentity, type CustomerAccountSettings } from "@/lib/customer-accounts";
import { controlsFor } from "@/lib/customer-controls";
import { getCustomerControls, markAccountSeen } from "@/lib/data/customers";
import { getSiteSettings, listAccountBookings } from "@/lib/data/repository";
import { istTodayISO } from "@/lib/departure-rules";
import { checkRateLimit } from "@/lib/rate-limit";

/**
 * My Trips. GET: the signed-in customer's trips. POST: sign in with a phone number or email, or open
 * the locked trips with the other detail. DELETE: sign out.
 */
const PRIVATE = { "Cache-Control": "private, no-store" };
const fail = (error: string, status: number, extra: Record<string, string> = {}) =>
  NextResponse.json({ error }, { status, headers: { ...PRIVATE, ...extra } });

const accountsOff = () => fail("My Trips is switched off right now. Use your booking ID and email instead.", 403);
const loadError = (err: unknown) => {
  console.error("[account] could not load bookings:", err instanceof Error ? err.message : err);
  return fail("We could not load your trips just now. Please try again.", 503);
};

const paused = () => fail("Online access to these trips is paused. Your bookings are safe. Please message us on WhatsApp.", 403);

/**
 * The bookings this visitor may see, after the controls in Admin → Customers.
 * Each booking follows its own customer, so one paused customer never affects another.
 */
async function openAccount(who: AccountIdentity, settings: CustomerAccountSettings) {
  const found = (await listAccountBookings(who)).filter((r) => belongsTo(r, who));
  const of = controlsFor(settings, await getCustomerControls(found));
  // "Sign out everywhere": devices signed in before that moment start again.
  const current = found.filter((r) => {
    const at = of(r).signedOutAt;
    return at === null || who.signedInAt === undefined || who.signedInAt > Date.parse(at);
  });
  const rows = current.filter((r) => of(r).access);
  const view = () => {
    const unlocked = rows.filter((r) => isUnlocked(r, who));
    return {
      ...buildAccountView(rows, who, { showClosed: (r) => of(r).showClosed, today: istTodayISO() }),
      messages: [...new Set([...unlocked.map((r) => of(r).ownMessage), ...rows.map((r) => of(r).groupMessage)])].filter(Boolean),
    };
  };
  return { found, current, rows, view };
}

export async function GET(request: NextRequest) {
  const settings = (await getSiteSettings()).settings.customerAccounts;
  if (!settings.enabled) return accountsOff();
  const who = decodeAccountSession(request.cookies.get(ACCOUNT_COOKIE)?.value);
  if (!who) return NextResponse.json({ account: null }, { headers: PRIVATE });
  try {
    const a = await openAccount(who, settings);
    if (a.found.length > 0 && a.current.length === 0) {
      const res = NextResponse.json({ account: null }, { headers: PRIVATE });
      clearAccountCookie(res);
      return res;
    }
    if (a.current.length > 0 && a.rows.length === 0) return paused();
    await markAccountSeen(a.rows, false);
    return NextResponse.json({ account: a.view() }, { headers: PRIVATE });
  } catch (err) {
    return loadError(err);
  }
}

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rl = checkRateLimit(`account:${ip}`, 10, 60_000);
  if (!rl.allowed) return fail("Too many tries. Please wait a minute and try again.", 429, { "Retry-After": String(rl.retryAfterSeconds) });

  const body = (await request.json().catch(() => null)) as { action?: unknown; value?: unknown } | null;
  const value = typeof body?.value === "string" ? body.value.trim() : "";
  const settings = (await getSiteSettings()).settings.customerAccounts;
  if (!settings.enabled) return accountsOff();

  try {
    if (body?.action === "sign_in") {
      const contact = readContact(value);
      if (!contact) return fail("Enter the phone number or email you used for the booking.", 400);
      if (contact.kind === "phone" && !settings.allowPhone) return fail("Please use the email you booked with.", 400);
      if (contact.kind === "email" && !settings.allowEmail) return fail("Please use the phone number you booked with.", 400);
      const who: AccountIdentity = {
        email: contact.kind === "email" ? contact.key : "",
        phone: contact.kind === "phone" ? contact.key : "",
        refs: [],
      };
      const a = await openAccount(who, settings);
      if (a.found.length === 0) {
        return fail(`No booking was made with this ${contact.kind === "email" ? "email" : "phone number"}. Check it, or try the other one.`, 404);
      }
      if (a.rows.length === 0) return paused();
      await markAccountSeen(a.rows, true);
      const res = NextResponse.json({ account: a.view() }, { headers: PRIVATE });
      setAccountCookie(res, who);
      return res;
    }

    if (body?.action === "unlock") {
      const who = decodeAccountSession(request.cookies.get(ACCOUNT_COOKIE)?.value);
      if (!who) return fail("Please sign in again.", 401);
      // Guessing is also limited per account, whatever address it comes from.
      const perAccount = checkRateLimit(`account-unlock:${who.phone || who.email}`, 8, 10 * 60_000);
      if (!perAccount.allowed) return fail("Too many tries. Please wait a few minutes.", 429, { "Retry-After": String(perAccount.retryAfterSeconds) });

      const mine = (await openAccount(who, settings)).rows;
      const ref = value.toUpperCase();
      const contact = readContact(value);
      let next: AccountIdentity | null = null;
      if (mine.some((r) => r.bookingReference === ref)) {
        next = { ...who, refs: [...who.refs.filter((r) => r !== ref), ref] };
      } else if (contact?.kind === "email" && !who.email && mine.some((r) => emailKey(r.customerEmail) === contact.key)) {
        next = { ...who, email: contact.key };
      } else if (contact?.kind === "phone" && !who.phone && mine.some((r) => phoneKey(r.customerPhone) === contact.key)) {
        next = { ...who, phone: contact.key };
      }
      if (!next) return fail("That does not match these bookings. Please check it and try again.", 400);
      // With both details known, bookings made with either one belong to the list.
      const res = NextResponse.json({ account: (await openAccount(next, settings)).view() }, { headers: PRIVATE });
      setAccountCookie(res, next);
      return res;
    }
  } catch (err) {
    return loadError(err);
  }
  return fail("Invalid request.", 400);
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true }, { headers: PRIVATE });
  clearAccountCookie(res);
  return res;
}

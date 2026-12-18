import crypto from "node:crypto";
import type { NextResponse } from "next/server";
import { emailKey, phoneKey, type AccountIdentity } from "@/lib/customer-accounts";
import { getBookingLookupSecret } from "@/lib/env";

export const ACCOUNT_COOKIE = "sanchari_account";
const MAX_AGE_SECONDS = 90 * 24 * 60 * 60;
const MAX_REFS = 30;

/** A different purpose label from the receipt token, so neither can stand in for the other. */
function sign(payload: string): string {
  return crypto.createHmac("sha256", getBookingLookupSecret()).update(`account-session:v1:${payload}`).digest("base64url");
}

export function encodeAccountSession(who: AccountIdentity, now = Date.now()): string {
  const signedInAt = who.signedInAt ?? now;
  const payload = Buffer.from(
    JSON.stringify({ e: who.email, p: who.phone, r: who.refs.slice(-MAX_REFS), x: signedInAt + MAX_AGE_SECONDS * 1000 })
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeAccountSession(value: string | undefined, now = Date.now()): AccountIdentity | null {
  if (!value || value.length > 3500) return null;
  const [payload, mac, extra] = value.split(".");
  if (!payload || !mac || extra !== undefined) return null;
  const a = Buffer.from(sign(payload));
  const b = Buffer.from(mac);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>;
    if (typeof d.e !== "string" || typeof d.p !== "string" || typeof d.x !== "number" || d.x <= now) return null;
    if (!d.e && !d.p) return null;
    return { email: d.e, phone: d.p, refs: Array.isArray(d.r) ? d.r.filter((r): r is string => typeof r === "string") : [], signedInAt: d.x - MAX_AGE_SECONDS * 1000 };
  } catch {
    return null;
  }
}

export function setAccountCookie(res: NextResponse, who: AccountIdentity) {
  res.cookies.set(ACCOUNT_COOKIE, encodeAccountSession(who), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export function clearAccountCookie(res: NextResponse) {
  res.cookies.set(ACCOUNT_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}

/** After a booking on this device: signed in with the phone and email just used for it. */
export function identityFromBooking(email: string, phone: string): AccountIdentity {
  return { email: emailKey(email), phone: phoneKey(phone), refs: [] };
}

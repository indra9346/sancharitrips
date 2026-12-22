/**
 * My Trips: customer accounts without a sign-up. An account is every booking made with one phone
 * number or email, so it exists the moment the first booking is made.
 *
 * Two levels, so a phone number on its own never opens someone's private details:
 *   - list: phone OR email shows the trips, dates, status and amounts;
 *   - full: a booking opens (travellers, payments, changes) when the visitor has given BOTH its phone
 *     and email (booking does exactly that), or its booking ID.
 * Client-safe: no secrets here (the cookie is signed in lib/account-session.ts).
 */
import { DEFAULT_VOICE_EN, DEFAULT_VOICE_KN, MAX_VOICE_TEXT, SOUND_STYLES, type DateAlert, type SoundStyle } from "@/lib/date-alerts";
import type { BookingMode, BookingStatus } from "@/lib/types";

export interface CustomerAccountSettings {
  enabled: boolean;
  allowPhone: boolean;
  allowEmail: boolean;
  /** Take the customer straight to My Trips once the booking is made. */
  openAfterBooking: boolean;
  /** List cancelled, refunded and lapsed bookings too. */
  showClosed: boolean;
  /** Customers may ask to cancel or reschedule online. */
  allowChangeRequests: boolean;
  /** The owner's own line under the success message. */
  welcomeNote: string;
  /** "Notify me" requests show as date alerts in My Trips. */
  dateAlerts: boolean;
  /** A chime plays when a trip the visitor waits for gets new dates. */
  alertSound: boolean;
  soundStyle: SoundStyle;
  /** A short spoken message with the chime. */
  alertVoice: boolean;
  voiceEn: string;
  voiceKn: string;
  /** Visitors can switch sound and voice off for themselves in My Trips. */
  visitorControls: boolean;
}

export const MAX_WELCOME_NOTE = 200;

export const DEFAULT_CUSTOMER_ACCOUNTS: CustomerAccountSettings = {
  enabled: true,
  allowPhone: true,
  allowEmail: true,
  openAfterBooking: true,
  showClosed: true,
  allowChangeRequests: true,
  welcomeNote: "",
  dateAlerts: true,
  alertSound: true,
  soundStyle: "chime",
  alertVoice: true,
  voiceEn: DEFAULT_VOICE_EN,
  voiceKn: DEFAULT_VOICE_KN,
  visitorControls: true,
};

/** Saved "customer_accounts" row → settings. Anything missing or broken falls back to the default. */
export function mergeCustomerAccounts(raw: unknown): CustomerAccountSettings {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const flag = (k: "enabled" | "allowPhone" | "allowEmail" | "openAfterBooking" | "showClosed" | "allowChangeRequests" | "dateAlerts" | "alertSound" | "alertVoice" | "visitorControls") =>
    typeof r[k] === "boolean" ? (r[k] as boolean) : DEFAULT_CUSTOMER_ACCOUNTS[k];
  const voice = (k: "voiceEn" | "voiceKn") => (typeof r[k] === "string" && (r[k] as string).trim() ? (r[k] as string).trim().slice(0, MAX_VOICE_TEXT) : DEFAULT_CUSTOMER_ACCOUNTS[k]);
  return {
    enabled: flag("enabled"),
    allowPhone: flag("allowPhone"),
    allowEmail: flag("allowEmail"),
    openAfterBooking: flag("openAfterBooking"),
    showClosed: flag("showClosed"),
    allowChangeRequests: flag("allowChangeRequests"),
    welcomeNote: typeof r.welcomeNote === "string" ? r.welcomeNote.trim().slice(0, MAX_WELCOME_NOTE) : "",
    dateAlerts: flag("dateAlerts"),
    alertSound: flag("alertSound"),
    soundStyle: SOUND_STYLES.includes(r.soundStyle as SoundStyle) ? (r.soundStyle as SoundStyle) : DEFAULT_CUSTOMER_ACCOUNTS.soundStyle,
    alertVoice: flag("alertVoice"),
    voiceEn: voice("voiceEn"),
    voiceKn: voice("voiceKn"),
    visitorControls: flag("visitorControls"),
  };
}

export const emailKey = (v: string) => v.trim().toLowerCase();
/** The last 10 digits: "+91 98000 00001", "098000 00001" and "9800000001" are one phone. */
export const phoneKey = (v: string) => v.replace(/\D/g, "").slice(-10);

export type AccountContact = { kind: "email" | "phone"; key: string };

/** What was typed in the one sign-in box: an email, a phone number, or neither. */
export function readContact(typed: string): AccountContact | null {
  const v = typed.trim();
  if (v.length > 160) return null;
  if (v.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? { kind: "email", key: emailKey(v) } : null;
  if (!/^[0-9+\-\s()]{8,20}$/.test(v)) return null;
  const key = phoneKey(v);
  return key.length >= 8 ? { kind: "phone", key } : null;
}

export interface AccountIdentity {
  email: string;
  phone: string;
  /** Bookings opened with their booking ID. */
  refs: string[];
  /** When this device signed in (ms). Kept when the account is opened further, so "sign out everywhere" still reaches it. */
  signedInAt?: number;
}

export interface AccountBookingRow {
  bookingReference: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  bookingMode: BookingMode;
  seats: number;
  status: BookingStatus;
  totalPaise: number;
  paidPaise: number;
  duePaise: number;
  refundedPaise: number;
  balanceDueAt: string | null;
  holdExpiresAt: string | null;
  createdAt: string;
  tripTitle: string;
  tripSlug: string;
  tripPublished: boolean;
  tripImageUrl: string;
  startDate: string;
  endDate: string;
  paymentWaiting: boolean;
  paymentRejected: boolean;
  travellersMissing: number;
}

export function belongsTo(row: Pick<AccountBookingRow, "customerEmail" | "customerPhone">, who: Pick<AccountIdentity, "email" | "phone">): boolean {
  return (who.email !== "" && emailKey(row.customerEmail) === who.email) || (who.phone !== "" && phoneKey(row.customerPhone) === who.phone);
}

export function isUnlocked(row: Pick<AccountBookingRow, "customerEmail" | "customerPhone" | "bookingReference">, who: AccountIdentity): boolean {
  if (!belongsTo(row, who)) return false;
  return (emailKey(row.customerEmail) === who.email && phoneKey(row.customerPhone) === who.phone) || who.refs.includes(row.bookingReference);
}

export type TripGroup = "upcoming" | "completed" | "closed";
export type TripStage = "pay_now" | "checking" | "pay_again" | "advance_paid" | "confirmed" | "completed" | "cancel_requested" | "cancelled" | "refunded" | "lapsed";

/** Where a booking stands, in customer terms. `today` is the IST calendar date. */
export function tripStage(b: AccountBookingRow, today: string, now: number = Date.now()): TripStage {
  if (b.status === "cancelled") return "cancelled";
  if (b.status === "refunded") return "refunded";
  if (b.status === "cancel_requested") return "cancel_requested";
  if (b.paymentWaiting) return "checking";
  if (b.status === "expired") return "lapsed";
  if (b.status === "pending_payment") {
    if (b.endDate < today || (b.holdExpiresAt !== null && Date.parse(b.holdExpiresAt) <= now)) return "lapsed";
    return b.paymentRejected ? "pay_again" : "pay_now";
  }
  if (b.endDate < today) return "completed";
  return b.status === "deposit_paid" ? "advance_paid" : "confirmed";
}

export function tripGroup(stage: TripStage): TripGroup {
  if (stage === "completed") return "completed";
  return stage === "cancelled" || stage === "refunded" || stage === "lapsed" ? "closed" : "upcoming";
}

/** What the browser receives for one booking. Locked rows carry no name, contact or booking ID. */
export interface AccountTrip {
  key: string;
  unlocked: boolean;
  bookingReference: string | null;
  email: string | null;
  bookingMode: BookingMode;
  seats: number;
  stage: TripStage;
  group: TripGroup;
  totalPaise: number;
  paidPaise: number;
  duePaise: number;
  refundedPaise: number;
  balanceDueAt: string | null;
  bookedAt: string;
  tripTitle: string;
  tripSlug: string | null;
  tripImageUrl: string;
  startDate: string;
  endDate: string;
  travellersMissing: number;
}

export interface AccountView {
  /** "98••••••01" / "as••@example.com": whose account this is, without spelling it out. */
  signedInAs: string;
  /** The customer's first name, only once a booking of theirs is fully open. */
  firstName: string | null;
  /** Which other detail opens the locked trips. */
  unlockWith: "email" | "phone" | "reference";
  trips: AccountTrip[];
  /** Notes from Sanchari for this customer or their group (Admin → Customers). */
  messages: string[];
  /** Trips this visitor asked to be told about (Notify me). */
  alerts: DateAlert[];
}

export function maskContact(who: Pick<AccountIdentity, "email" | "phone">): string {
  if (who.phone) return `${who.phone.slice(0, 2)}••••••${who.phone.slice(-2)}`;
  const [name, host] = who.email.split("@");
  return `${name.slice(0, 2)}•••@${host ?? ""}`;
}

export function buildAccountView(rows: AccountBookingRow[], who: AccountIdentity, opts: { showClosed: boolean | ((row: AccountBookingRow) => boolean); today: string; now?: number }): AccountView {
  const mine = rows.filter((r) => belongsTo(r, who));
  const closedShown = (r: AccountBookingRow) => (typeof opts.showClosed === "function" ? opts.showClosed(r) : opts.showClosed);
  const trips = mine
    .filter((r) => tripGroup(tripStage(r, opts.today, opts.now)) !== "closed" || closedShown(r))
    .map((r, i): AccountTrip => {
      const unlocked = isUnlocked(r, who);
      const stage = tripStage(r, opts.today, opts.now);
      return {
        key: unlocked ? r.bookingReference : `locked-${i}`,
        unlocked,
        bookingReference: unlocked ? r.bookingReference : null,
        email: unlocked ? r.customerEmail : null,
        bookingMode: r.bookingMode,
        seats: r.seats,
        stage,
        group: tripGroup(stage),
        totalPaise: r.totalPaise,
        paidPaise: r.paidPaise,
        duePaise: r.duePaise,
        refundedPaise: r.refundedPaise,
        balanceDueAt: r.balanceDueAt,
        bookedAt: r.createdAt,
        tripTitle: r.tripTitle,
        tripSlug: r.tripPublished ? r.tripSlug : null,
        tripImageUrl: r.tripImageUrl,
        startDate: r.startDate,
        endDate: r.endDate,
        travellersMissing: r.travellersMissing,
      };
    })
    // Next trip first; finished and closed ones newest first.
    .sort((a, b) => {
      if (a.group === "upcoming" && b.group === "upcoming") return a.startDate.localeCompare(b.startDate);
      if (a.group === "upcoming" || b.group === "upcoming") return a.group === "upcoming" ? -1 : 1;
      return b.startDate.localeCompare(a.startDate);
    });
  const own = mine.find((r) => isUnlocked(r, who));
  return {
    signedInAs: maskContact(who),
    firstName: own ? own.customerName.trim().split(/\s+/)[0] || null : null,
    unlockWith: who.email && who.phone ? "reference" : who.phone ? "email" : "phone",
    trips,
    messages: [],
    alerts: [],
  };
}

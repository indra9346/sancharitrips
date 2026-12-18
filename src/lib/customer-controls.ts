/**
 * Admin → Customers: who may use My Trips and what it shows them.
 *
 * Settings are looked up from the closest level outwards and the first one that is set wins:
 *   customer → their group → team → cluster → everyone (the site-wide switches).
 * They only steer My Trips and online change requests. Booking, paying and finding one booking by
 * its ID never depend on them.
 * Client-safe and pure: the same rules run on the server, in Admin and in the tests.
 */
import { emailKey, phoneKey, tripGroup, tripStage, type AccountBookingRow, type CustomerAccountSettings, type TripStage } from "@/lib/customer-accounts";

export const GROUP_LEVELS = ["cluster", "team", "group"] as const;
export type GroupLevel = (typeof GROUP_LEVELS)[number];
/** Bigger holds smaller: a group goes inside a team or cluster, a team inside a cluster. */
const RANK: Record<GroupLevel, number> = { cluster: 3, team: 2, group: 1 };
export const canContain = (parent: GroupLevel, child: GroupLevel) => RANK[parent] > RANK[child];

export const MAX_CUSTOMER_MESSAGE = 300;
export const MAX_STAFF_NOTE = 1000;
export const MAX_BULK_CUSTOMERS = 500;

/** null = not set here, use the level above. */
export interface ControlSet {
  access: boolean | null;
  showClosed: boolean | null;
  changeRequests: boolean | null;
  message: string;
}

export interface CustomerGroup extends ControlSet {
  id: string;
  name: string;
  level: GroupLevel;
  parentId: string | null;
}

export interface CustomerProfile extends ControlSet {
  /** Last 10 digits of the phone on the bookings. */
  key: string;
  groupId: string | null;
  staffNote: string;
  signedOutAt: string | null;
  lastSeenAt: string | null;
  signInCount: number;
}

/** Only the fields present change. */
export type CustomerPatch = Partial<ControlSet & { groupId: string | null; staffNote: string; signOut: true }>;

export interface CustomerControlData {
  profiles: CustomerProfile[];
  groups: CustomerGroup[];
}

export interface EffectiveControls {
  access: boolean;
  showClosed: boolean;
  changeRequests: boolean;
  /** Shown to anyone signed in. */
  groupMessage: string;
  /** Shown only once one of this customer's bookings is fully open. */
  ownMessage: string;
  /** Where each answer came from, for Admin: "This customer", a group's name, or "Everyone". */
  from: { access: string; showClosed: string; changeRequests: string };
}

export function emptyProfile(key: string): CustomerProfile {
  return { key, groupId: null, access: null, showClosed: null, changeRequests: null, message: "", staffNote: "", signedOutAt: null, lastSeenAt: null, signInCount: 0 };
}

/** The group and everything above it, closest first. Never loops, whatever the data says. */
export function groupPath(groupId: string | null, groups: CustomerGroup[]): CustomerGroup[] {
  const path: CustomerGroup[] = [];
  let id = groupId;
  while (id && path.length < GROUP_LEVELS.length) {
    const g = groups.find((x) => x.id === id);
    if (!g || path.includes(g)) break;
    path.push(g);
    id = g.parentId;
  }
  return path;
}

export function resolveControls(site: CustomerAccountSettings, profile: CustomerProfile | undefined, groups: CustomerGroup[]): EffectiveControls {
  const path = groupPath(profile?.groupId ?? null, groups);
  const levels: { name: string; set: ControlSet }[] = [
    ...(profile ? [{ name: "This customer", set: profile }] : []),
    ...path.map((g) => ({ name: g.name, set: g })),
  ];
  const pick = (field: "access" | "showClosed" | "changeRequests", everyone: boolean) => {
    const hit = levels.find((l) => l.set[field] !== null);
    return { value: hit ? (hit.set[field] as boolean) : everyone, from: hit ? hit.name : "Everyone" };
  };
  const access = pick("access", true);
  const showClosed = pick("showClosed", site.showClosed);
  const changeRequests = pick("changeRequests", site.allowChangeRequests);
  return {
    // The site-wide switch is the master: off means off for everyone.
    access: site.enabled && access.value,
    showClosed: showClosed.value,
    changeRequests: changeRequests.value,
    ownMessage: profile?.message ?? "",
    groupMessage: path.find((g) => g.message)?.message ?? "",
    from: { access: site.enabled ? access.from : "Everyone", showClosed: showClosed.from, changeRequests: changeRequests.from },
  };
}

/** Controls for each booking's customer, looked up by the phone on the booking. */
export function controlsFor(site: CustomerAccountSettings, data: CustomerControlData) {
  const byKey = new Map(data.profiles.map((p) => [p.key, p]));
  const done = new Map<string, EffectiveControls>();
  return (row: Pick<AccountBookingRow, "customerPhone">) => {
    const key = phoneKey(row.customerPhone);
    let c = done.get(key);
    if (!c) done.set(key, (c = resolveControls(site, byKey.get(key), data.groups)));
    return { ...c, signedOutAt: byKey.get(key)?.signedOutAt ?? null };
  };
}

export interface CustomerTripRow {
  bookingReference: string;
  tripTitle: string;
  startDate: string;
  seats: number;
  stage: TripStage;
  totalPaise: number;
  paidPaise: number;
  bookedAt: string;
}

export interface CustomerSummary {
  key: string;
  name: string;
  phone: string;
  emails: string[];
  trips: CustomerTripRow[];
  upcoming: number;
  completed: number;
  closed: number;
  paidPaise: number;
  refundedPaise: number;
  /** Balance still to pay on bookings whose advance is in. */
  balancePaise: number;
  lastBookedAt: string;
  profile: CustomerProfile;
}

/** Every customer with what they booked, newest booking first. Bookings without a usable phone are left out. */
export function buildCustomerDirectory(rows: AccountBookingRow[], profiles: CustomerProfile[], today: string, now?: number): CustomerSummary[] {
  const byKey = new Map(profiles.map((p) => [p.key, p]));
  const out = new Map<string, CustomerSummary>();
  for (const r of [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const key = phoneKey(r.customerPhone);
    if (key.length < 8) continue;
    let c = out.get(key);
    if (!c) {
      // The newest booking has the customer's current name.
      c = { key, name: r.customerName, phone: r.customerPhone, emails: [], trips: [], upcoming: 0, completed: 0, closed: 0, paidPaise: 0, refundedPaise: 0, balancePaise: 0, lastBookedAt: r.createdAt, profile: byKey.get(key) ?? emptyProfile(key) };
      out.set(key, c);
    }
    const email = emailKey(r.customerEmail);
    if (email && !c.emails.includes(email)) c.emails.push(email);
    const stage = tripStage(r, today, now);
    c[tripGroup(stage)] += 1;
    c.paidPaise += r.paidPaise;
    c.refundedPaise += r.refundedPaise;
    if (r.status === "deposit_paid") c.balancePaise += r.duePaise;
    c.trips.push({ bookingReference: r.bookingReference, tripTitle: r.tripTitle, startDate: r.startDate, seats: r.seats, stage, totalPaise: r.totalPaise, paidPaise: r.paidPaise, bookedAt: r.createdAt });
  }
  return [...out.values()];
}

/**
 * Admin → Overview → Database & hosting. Since 1 Jan 2027 the website and its database (self-hosted
 * Supabase) run on one AWS Lightsail server in Mumbai (deploy/aws/README.md), paid to AWS by UPI.
 * `server` holds what the owner needs to pay on time: the free credit's end, the monthly price,
 * whether the account is on a paid plan yet, and the domain's renewal. The older Supabase-cloud
 * fields stay for saved data. Saved as the `hosting` setting.
 */
import { DEFAULT_MAINTENANCE, mergeMaintenance, type MaintenanceSettings } from "@/lib/maintenance";

export const FREE_LIMITS = { egressGb: 5, databaseMb: 500, storageGb: 1, users: 50_000 } as const;
export const PRO_LIMITS = { egressGb: 250, databaseMb: 8192, storageGb: 100, users: 100_000 } as const;
export const DEFAULT_SUPABASE_ORG = "https://supabase.com/dashboard/org/zuqrnlsfysgjzlwxdmsf";

/** The AWS server and its payments (what Admin shows and reminds about). */
export interface ServerBilling {
  /** Day the AWS free plan (and its credit) ends: upgrade to a paid plan before it. */
  freePlanEnds: string;
  /** Free credit given with the account, in US dollars. */
  creditUsd: number;
  /** Server price per month in US dollars, before 18% GST. */
  monthlyUsd: number;
  /** True once the owner has upgraded the AWS account to a paid plan. */
  paidPlan: boolean;
  /** Day the domain sancharitrips.com must be renewed at GoDaddy; "" = not typed yet. */
  domainRenews: string;
  /** Auto-renew switched on at GoDaddy. */
  domainAutoRenew: boolean;
}

export const DEFAULT_SERVER: ServerBilling = { freePlanEnds: "2027-07-01", creditUsd: 100, monthlyUsd: 12, paidPlan: false, domainRenews: "", domainAutoRenew: false };

/** Rough rupees for a US-dollar AWS bill: exchange about ₹86 and 18% GST, rounded to ₹50. */
export const rupeesWithGst = (usd: number) => Math.round((usd * 86 * 1.18) / 50) * 50;

/** Whole days from `today` to `day` (both YYYY-MM-DD); negative once passed; null when not set. */
export function daysUntil(day: string, today: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
}

/** How urgent a payment date is: green far away, amber within 60 days, red within 14 or passed. */
export function urgency(days: number | null): "ok" | "soon" | "now" {
  if (days === null) return "ok";
  return days <= 14 ? "now" : days <= 60 ? "soon" : "ok";
}

export interface HostingSettings {
  plan: "free" | "pro";
  /** Day of the month the Supabase bill renews (1–28); 0 = not set. */
  renewDay: number;
  /** What the owner last read on Supabase's usage page. */
  egressGb: number;
  databaseMb: number;
  storageGb: number;
  checkedOn: string;
  /** The organisation's page in the Supabase dashboard. */
  orgUrl: string;
  /** When Supabase fails, the website shows the backup's last good copy (lib/data/backup.ts). */
  backupAuto: boolean;
  /** "Site under maintenance" notice (lib/maintenance.ts). */
  maintenance: MaintenanceSettings;
  /** The AWS server's payments and the domain renewal. */
  server: ServerBilling;
}

export const DEFAULT_HOSTING: HostingSettings = { plan: "free", renewDay: 0, egressGb: 0, databaseMb: 0, storageGb: 0, checkedOn: "", orgUrl: DEFAULT_SUPABASE_ORG, backupAuto: true, maintenance: DEFAULT_MAINTENANCE, server: DEFAULT_SERVER };

const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(max, Math.round(v * 100) / 100) : 0);
export const isSupabaseOrgUrl = (v: unknown): v is string => typeof v === "string" && /^https:\/\/supabase\.com\/dashboard\/org\/[a-z0-9]{6,40}$/.test(v);

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function mergeServer(raw: unknown): ServerBilling {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    freePlanEnds: isDay(r.freePlanEnds) ? r.freePlanEnds : DEFAULT_SERVER.freePlanEnds,
    creditUsd: typeof r.creditUsd === "number" && r.creditUsd >= 0 ? num(r.creditUsd, 100_000) : DEFAULT_SERVER.creditUsd,
    monthlyUsd: typeof r.monthlyUsd === "number" && r.monthlyUsd > 0 ? num(r.monthlyUsd, 10_000) : DEFAULT_SERVER.monthlyUsd,
    paidPlan: r.paidPlan === true,
    domainRenews: isDay(r.domainRenews) ? r.domainRenews : "",
    domainAutoRenew: r.domainAutoRenew === true,
  };
}

export function mergeHosting(raw: unknown): HostingSettings {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    plan: r.plan === "pro" ? "pro" : "free",
    backupAuto: typeof r.backupAuto === "boolean" ? r.backupAuto : true,
    maintenance: mergeMaintenance(r.maintenance),
    server: mergeServer(r.server),
    renewDay: typeof r.renewDay === "number" && Number.isInteger(r.renewDay) && r.renewDay >= 0 && r.renewDay <= 28 ? r.renewDay : 0,
    egressGb: num(r.egressGb, 100_000),
    databaseMb: num(r.databaseMb, 1_000_000),
    storageGb: num(r.storageGb, 100_000),
    checkedOn: typeof r.checkedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.checkedOn) ? r.checkedOn : "",
    orgUrl: isSupabaseOrgUrl(r.orgUrl) ? r.orgUrl : DEFAULT_SUPABASE_ORG,
  };
}

/** Share of the plan used, 0–1+ (above 1 = over the limit). */
export function usageShare(h: HostingSettings): { egress: number; database: number; storage: number } {
  const L = h.plan === "pro" ? PRO_LIMITS : FREE_LIMITS;
  return { egress: h.egressGb / L.egressGb, database: h.databaseMb / L.databaseMb, storage: h.storageGb / L.storageGb };
}

/** The next renewal date on or after `today` (YYYY-MM-DD), or null when no day is set. */
export function nextRenewal(renewDay: number, today: string): string | null {
  if (!renewDay) return null;
  const [y, m, d] = today.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  if (d <= renewDay) return `${y}-${pad(m)}-${pad(renewDay)}`;
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return `${ny}-${pad(nm)}-${pad(renewDay)}`;
}

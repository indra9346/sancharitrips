/**
 * Admin → Overview → Database & hosting: the Supabase plan the site runs on, the usage the owner
 * last saw in Supabase, the monthly renewal day, and one-tap links to Supabase's own usage and
 * billing pages (Supabase takes payment only there, by card). Saved as the `hosting` setting.
 */
import { DEFAULT_MAINTENANCE, mergeMaintenance, type MaintenanceSettings } from "@/lib/maintenance";

export const FREE_LIMITS = { egressGb: 5, databaseMb: 500, storageGb: 1, users: 50_000 } as const;
export const PRO_LIMITS = { egressGb: 250, databaseMb: 8192, storageGb: 100, users: 100_000 } as const;
export const DEFAULT_SUPABASE_ORG = "https://supabase.com/dashboard/org/zuqrnlsfysgjzlwxdmsf";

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
}

export const DEFAULT_HOSTING: HostingSettings = { plan: "free", renewDay: 0, egressGb: 0, databaseMb: 0, storageGb: 0, checkedOn: "", orgUrl: DEFAULT_SUPABASE_ORG, backupAuto: true, maintenance: DEFAULT_MAINTENANCE };

const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(max, Math.round(v * 100) / 100) : 0);
export const isSupabaseOrgUrl = (v: unknown): v is string => typeof v === "string" && /^https:\/\/supabase\.com\/dashboard\/org\/[a-z0-9]{6,40}$/.test(v);

export function mergeHosting(raw: unknown): HostingSettings {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    plan: r.plan === "pro" ? "pro" : "free",
    backupAuto: typeof r.backupAuto === "boolean" ? r.backupAuto : true,
    maintenance: mergeMaintenance(r.maintenance),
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

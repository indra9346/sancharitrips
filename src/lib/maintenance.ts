/**
 * "Site under maintenance" notice (Admin → Overview → Database & hosting → Maintenance notice).
 *
 * Automatic: it shows by itself while Supabase is not answering and leaves by itself once Supabase
 * answers again. The team can also show it by hand (planned work) or never show it. While booking
 * is paused, the booking and enquiry forms (which need the database) become a WhatsApp button.
 */
export const MAINTENANCE_MODES = ["auto", "on", "off"] as const;
export type MaintenanceMode = (typeof MAINTENANCE_MODES)[number];

export interface MaintenanceSettings {
  mode: MaintenanceMode;
  title: string;
  message: string;
  /** The day we expect to be back (YYYY-MM-DD, India), counted down on the notice. "" = no line. */
  backBy: string;
  /** With "on": also close online booking and the forms. */
  pauseBooking: boolean;
}

export const DEFAULT_MAINTENANCE: MaintenanceSettings = {
  mode: "auto",
  title: "Site under maintenance",
  message: "Traffic reached our database limit, so we are upgrading it.",
  backBy: "2026-12-30",
  pauseBooking: true,
};
export const MAX_MAINTENANCE_TITLE = 60;
export const MAX_MAINTENANCE_MESSAGE = 220;

const text = (v: unknown, max: number, fallback: string) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : fallback);
export const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

export function mergeMaintenance(raw: unknown): MaintenanceSettings {
  const r = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const d = DEFAULT_MAINTENANCE;
  return {
    mode: MAINTENANCE_MODES.includes(r.mode as MaintenanceMode) ? (r.mode as MaintenanceMode) : d.mode,
    title: text(r.title, MAX_MAINTENANCE_TITLE, d.title),
    message: text(r.message, MAX_MAINTENANCE_MESSAGE, d.message),
    backBy: r.backBy === "" || isDay(r.backBy) ? (r.backBy as string) : d.backBy,
    pauseBooking: typeof r.pauseBooking === "boolean" ? r.pauseBooking : d.pauseBooking,
  };
}

/** "Back in about 7 days", counted from today in India; "Back very soon" once the day is here. */
export function backLine(backBy: string, now = Date.now()): string {
  if (!isDay(backBy)) return "";
  const today = new Date(now + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const days = Math.round((Date.parse(backBy) - Date.parse(today)) / 86_400_000);
  if (days <= 0) return "Back very soon";
  return days === 1 ? "Back in about 1 day" : `Back in about ${days} days`;
}

export interface MaintenanceState {
  /** Show the notice. */
  show: boolean;
  /** Online booking and the forms are closed; WhatsApp takes their place. */
  paused: boolean;
}

/** `databaseDown`: Supabase is set up but did not answer, so the page was made from a saved copy. */
export function maintenanceState(m: MaintenanceSettings, databaseDown: boolean): MaintenanceState {
  return {
    show: m.mode === "on" || (m.mode === "auto" && databaseDown),
    paused: databaseDown || (m.mode === "on" && m.pauseBooking),
  };
}

import { get, head, put } from "@vercel/blob";
import { unstable_cache } from "next/cache";

/**
 * Automatic backup of the public website data in Vercel Blob (private store "sanchari-backup").
 *
 * Whenever Supabase answers, the trips with their dates, the site settings and the live offers are
 * copied here (at most every 10 minutes per server). Whenever Supabase fails (for example when its
 * plan limit blocks the project), the website reads this last good copy instead, so every page
 * keeps showing trips, prices and photos. As soon as Supabase answers again, the live data is used
 * again by itself. Bookings, My Trips and Admin always need Supabase: while the backup is in use,
 * the site says booking is paused and offers WhatsApp.
 * Admin → Database & hosting shows when each copy was saved and can turn the backup off.
 */
const SAVE_EVERY_MS = 10 * 60_000;
const lastSaved = new Map<string, number>();
const path = (name: string) => `backup/${name}.json`;

export const backupConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

export interface Backup<T> {
  savedAt: string;
  data: T;
}

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

/** Keep the newest good copy (never more often than every 10 minutes per server). Never throws. */
export async function saveBackup(name: string, data: unknown): Promise<void> {
  if (!backupConfigured()) return;
  const now = Date.now();
  if (now - (lastSaved.get(name) ?? 0) < SAVE_EVERY_MS) return;
  lastSaved.set(name, now);
  try {
    const body = JSON.stringify({ savedAt: new Date(now).toISOString(), data } satisfies Backup<unknown>);
    await withTimeout(put(path(name), body, { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json" }), 4000);
  } catch (err) {
    lastSaved.delete(name);
    console.warn(`[backup] could not save ${name}:`, err instanceof Error ? err.message : err);
  }
}

/** The last good copy, or null when there is none (or the backup cannot be reached). Never throws. */
export async function loadBackup<T>(name: string): Promise<Backup<T> | null> {
  if (!backupConfigured()) return null;
  try {
    const res = await withTimeout(get(path(name), { access: "private", useCache: false }), 5000);
    if (!res || !("stream" in res) || !res.stream) return null;
    const parsed = JSON.parse(await new Response(res.stream).text()) as Backup<T>;
    return parsed && typeof parsed.savedAt === "string" ? parsed : null;
  } catch (err) {
    console.warn(`[backup] could not read ${name}:`, err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * A page made from a saved copy is made again within 5 minutes (some pages normally keep for an
 * hour), so the live data and booking return soon after Supabase does. Never throws.
 */
export async function refreshSoon(): Promise<void> {
  try {
    await unstable_cache(async () => true, ["backup-in-use"], { revalidate: 300 })();
  } catch {
    // Outside a page (tests, scripts) there is no page cache to shorten.
  }
}

/** When each copy was last saved (Admin → Database & hosting). */
export async function backupStatus(): Promise<{ configured: boolean; copies: { name: string; savedAt: string | null; bytes: number | null }[] }> {
  const names = ["trips", "settings", "promotions"];
  if (!backupConfigured()) return { configured: false, copies: names.map((name) => ({ name, savedAt: null, bytes: null })) };
  const copies = await Promise.all(
    names.map(async (name) => {
      try {
        const h = await withTimeout(head(path(name)), 5000);
        return { name, savedAt: h ? new Date(h.uploadedAt).toISOString() : null, bytes: h ? h.size : null };
      } catch {
        return { name, savedAt: null, bytes: null };
      }
    })
  );
  return { configured: true, copies };
}

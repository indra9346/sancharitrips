import { readFile, readdir, stat, statfs } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { NextRequest, NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const COUNTED = [
  ["bookings", "Bookings"],
  ["trips", "Trips"],
  ["departures", "Dates"],
  ["enquiries", "Enquiries"],
  ["reviews", "Reviews"],
  ["audit_logs", "Activity log entries"],
] as const;

/** Where the server's nightly backups are mounted inside the website's container (deploy/aws). */
const BACKUP_DIR = "/backups";

/**
 * The server the site runs on (AWS Lightsail, see deploy/aws/README.md): memory, disk and the last
 * nightly backup. Null parts when the site runs somewhere without them (a laptop, Vercel).
 */
async function serverInfo() {
  let memory: { totalMb: number; freeMb: number } | null = null;
  try {
    const info = await readFile("/proc/meminfo", "utf8");
    const kb = (key: string) => Number(info.match(new RegExp(`^${key}:\\s+(\\d+)`, "m"))?.[1] ?? 0);
    if (kb("MemTotal")) memory = { totalMb: Math.round(kb("MemTotal") / 1024), freeMb: Math.round(kb("MemAvailable") / 1024) };
  } catch {
    memory = null;
  }
  let disk: { totalGb: number; freeGb: number } | null = null;
  try {
    const s = await statfs("/");
    const gb = (blocks: number) => Math.round(((blocks * s.bsize) / 1024 ** 3) * 10) / 10;
    disk = { totalGb: gb(s.blocks), freeGb: gb(s.bavail) };
  } catch {
    disk = null;
  }
  let backup: { lastAt: string; files: number; sizeMb: number } | null = null;
  try {
    const names = (await readdir(BACKUP_DIR)).filter((n) => /^db-\d{8}-\d{4}\.sql\.gz$/.test(n)).sort();
    const last = names.at(-1);
    if (last) {
      const when = last.match(/^db-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/)!;
      let sizeMb = 0;
      for (const n of await readdir(BACKUP_DIR)) sizeMb += (await stat(`${BACKUP_DIR}/${n}`)).size / 1024 ** 2;
      backup = { lastAt: `${when[1]}-${when[2]}-${when[3]}T${when[4]}:${when[5]}:00+05:30`, files: names.length, sizeMb: Math.round(sizeMb) };
    }
  } catch {
    backup = null;
  }
  // CPU load (the whole server's, averaged over 1, 5 and 15 minutes) and its number of cores.
  let cpu: { load1: number; load5: number; load15: number; cores: number } | null = null;
  try {
    const [l1, l5, l15] = (await readFile("/proc/loadavg", "utf8")).split(" ").map(Number);
    cpu = { load1: l1, load5: l5, load15: l15, cores: availableParallelism() };
  } catch {
    cpu = null;
  }
  // How long the server has been running since its last restart.
  let uptimeHours: number | null = null;
  try {
    uptimeHours = Math.round(Number((await readFile("/proc/uptime", "utf8")).split(" ")[0]) / 360) / 10;
  } catch {
    uptimeHours = null;
  }
  // Data the website has sent and received since it last started (its own network, not other apps).
  let network: { sentMb: number; receivedMb: number } | null = null;
  try {
    let rx = 0;
    let tx = 0;
    for (const line of (await readFile("/proc/net/dev", "utf8")).split("\n").slice(2)) {
      const [name, rest] = line.split(":");
      if (!rest || name.trim() === "lo") continue;
      const f = rest.trim().split(/\s+/).map(Number);
      rx += f[0] || 0;
      tx += f[8] || 0;
    }
    network = { sentMb: Math.round(tx / 1024 ** 2), receivedMb: Math.round(rx / 1024 ** 2) };
  } catch {
    network = null;
  }
  const siteUptimeHours = Math.round(process.uptime() / 360) / 10;
  return { memory, disk, backup, cpu, uptimeHours, network, siteUptimeHours };
}

/**
 * Admin → Server details, live: is Supabase answering, how fast, and how many rows
 * the main tables hold (count-only requests: no rows are sent, so checking costs almost nothing of
 * the plan). With ?storage=1 it also adds up the media files' sizes.
 */
export async function GET(request: NextRequest) {
  try {
    await requireStaff(["owner", "ops", "support"]);
  } catch {
    return NextResponse.json({ error: "Admin authorization required." }, { status: 403 });
  }
  const admin = createSupabaseAdminClient();
  const started = Date.now();
  const headers = { "Cache-Control": "no-store" };
  try {
    const signal = AbortSignal.timeout(8000);
    const counts = await Promise.all(COUNTED.map(([table]) => admin.from(table).select("*", { count: "exact", head: true }).abortSignal(signal)));
    const ms = Date.now() - started;
    const failed = counts.find((c) => c.error);
    if (failed?.error) {
      const quota = /quota|limit|exceed|restricted|402|429/i.test(failed.error.message);
      return NextResponse.json({ ok: false, ms, quota, message: quota ? "The database is refusing requests." : "The database answered with an error." }, { headers });
    }
    let storage: { bytes: number; files: number } | null = null;
    if (request.nextUrl.searchParams.get("storage") === "1") {
      let bytes = 0;
      let files = 0;
      for (let offset = 0; offset < 20_000; offset += 1000) {
        const page = await admin.storage.from("media").list("uploads", { limit: 1000, offset });
        if (page.error) break;
        for (const f of page.data ?? []) {
          if (!f.name || f.name.startsWith(".")) continue;
          files += 1;
          bytes += Number((f.metadata as { size?: number } | null)?.size ?? 0);
        }
        if ((page.data ?? []).length < 1000) break;
      }
      storage = { bytes, files };
    }
    const server = request.nextUrl.searchParams.get("storage") === "1" ? await serverInfo() : null;
    return NextResponse.json({ ok: true, ms, rows: COUNTED.map(([, label], i) => ({ label, count: counts[i].count ?? 0 })), storage, server }, { headers });
  } catch {
    return NextResponse.json({ ok: false, ms: Date.now() - started, quota: false, message: "The database did not answer in 8 seconds." }, { headers });
  }
}

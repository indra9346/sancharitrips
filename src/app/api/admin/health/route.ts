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

/**
 * Admin → Overview → Database & hosting, live: is Supabase answering, how fast, and how many rows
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
      return NextResponse.json({ ok: false, ms, quota, message: quota ? "Supabase is refusing requests: the plan's limit is used up." : "Supabase answered with an error." }, { headers });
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
    return NextResponse.json({ ok: true, ms, rows: COUNTED.map(([, label], i) => ({ label, count: counts[i].count ?? 0 })), storage }, { headers });
  } catch {
    return NextResponse.json({ ok: false, ms: Date.now() - started, quota: false, message: "Supabase did not answer in 8 seconds." }, { headers });
  }
}

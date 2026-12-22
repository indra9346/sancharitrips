import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Admin → Overview → Database & hosting: is Supabase answering, and how fast. One tiny read
 * (a single settings key), so checking costs almost nothing of the plan.
 */
export async function GET() {
  try {
    await requireStaff(["owner", "ops", "support"]);
  } catch {
    return NextResponse.json({ error: "Admin authorization required." }, { status: 403 });
  }
  const started = Date.now();
  try {
    const signal = AbortSignal.timeout(8000);
    const { error } = await createSupabaseAdminClient().from("site_settings").select("key").eq("key", "hosting").limit(1).abortSignal(signal);
    const ms = Date.now() - started;
    if (error) {
      const quota = /quota|limit|exceed|restricted|402|429/i.test(error.message);
      return NextResponse.json({ ok: false, ms, quota, message: quota ? "Supabase is refusing requests: the plan's limit is used up." : "Supabase answered with an error." }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ ok: true, ms }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ ok: false, ms: Date.now() - started, quota: false, message: "Supabase did not answer in 8 seconds." }, { headers: { "Cache-Control": "no-store" } });
  }
}

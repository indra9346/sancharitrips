import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { backupStatus } from "@/lib/data/backup";

export const dynamic = "force-dynamic";

/** Admin → Database & hosting: when each backup copy was last saved. */
export async function GET() {
  try {
    await requireStaff(["owner", "ops", "support"]);
  } catch {
    return NextResponse.json({ error: "Admin authorization required." }, { status: 403 });
  }
  return NextResponse.json(await backupStatus(), { headers: { "Cache-Control": "no-store" } });
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { AUDIT_KEEP_CHOICES, CLEANUP_KINDS, cleanupSummary, runCleanup } from "@/lib/data/cleanup";
import { refreshStorefront } from "@/lib/revalidate";

export const dynamic = "force-dynamic";

const keepOf = (v: unknown) => {
  const n = Number(v);
  return (AUDIT_KEEP_CHOICES as readonly number[]).includes(n) ? n : 180;
};

/** Admin → Server details → Data clean-up: what could be removed now (counts only). */
export async function GET(request: NextRequest) {
  try {
    await requireStaff(["owner", "ops"]);
  } catch {
    return NextResponse.json({ error: "Admin authorization required." }, { status: 403 });
  }
  try {
    const items = await cleanupSummary(keepOf(request.nextUrl.searchParams.get("keep")));
    return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not check the data." }, { status: 500 });
  }
}

const bodySchema = z.object({ kind: z.enum(CLEANUP_KINDS), keep: z.number().optional(), confirm: z.literal("DELETE") });

/** Runs one clean-up. Owner only, and the request must carry the typed confirmation. */
export async function POST(request: NextRequest) {
  let actor;
  try {
    actor = await requireStaff(["owner"]);
  } catch {
    return NextResponse.json({ error: "Only the owner can clean up data." }, { status: 403 });
  }
  if (actor.staffRole !== "owner" || actor.isDemoAdmin) return NextResponse.json({ error: "Only the owner can clean up data." }, { status: 403 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Please confirm the clean-up." }, { status: 400 });
  try {
    const r = await runCleanup(parsed.data.kind, { userId: actor.userId, staffRole: actor.staffRole }, keepOf(parsed.data.keep));
    if (parsed.data.kind === "past_empty_dates") refreshStorefront();
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message.replace(/^NOT_ALLOWED: /, "") : "Could not clean up." }, { status: 400 });
  }
}

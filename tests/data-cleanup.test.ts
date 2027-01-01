/** Admin → Server details → Data clean-up: only the owner, only safe periods. */
import { describe, expect, it } from "vitest";
import { AUDIT_KEEP_CHOICES, CLEANUP_KINDS, runCleanup } from "@/lib/data/cleanup";

describe("data clean-up", () => {
  it("refuses anyone but the owner", async () => {
    await expect(runCleanup("old_audit", { userId: "u", staffRole: "ops" })).rejects.toThrow(/Only the owner/);
    await expect(runCleanup("expired_bookings", { userId: "u", staffRole: "support" })).rejects.toThrow(/Only the owner/);
  });

  it("keeps at least 3 months of the audit log (no 'delete everything')", async () => {
    expect(Math.min(...AUDIT_KEEP_CHOICES)).toBe(90);
    await expect(runCleanup("old_audit", { userId: "u", staffRole: "owner" }, 0)).rejects.toThrow(/3, 6 or 12 months/);
    await expect(runCleanup("old_audit", { userId: "u", staffRole: "owner" }, 7)).rejects.toThrow(/3, 6 or 12 months/);
  });

  it("never offers to clean paid bookings, payments or trips", () => {
    expect(CLEANUP_KINDS).toEqual(["expired_bookings", "past_empty_dates", "old_enquiries", "old_audit"]);
  });
});

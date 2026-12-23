import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (p: string, body: string) => {
    store.set(p, body);
    return { pathname: p };
  }),
  get: vi.fn(async (p: string) => (store.has(p) ? { stream: new Response(store.get(p)).body } : null)),
  head: vi.fn(async (p: string) => (store.has(p) ? { uploadedAt: new Date("2026-12-23T03:00:00Z"), size: store.get(p)!.length } : null)),
}));

describe("automatic backup of the public data", () => {
  beforeEach(() => {
    store.clear();
    vi.resetModules();
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-token");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("keeps the last good copy and gives it back", async () => {
    const { saveBackup, loadBackup } = await import("@/lib/data/backup");
    await saveBackup("trips", [{ slug: "hampi" }]);
    const copy = await loadBackup<{ slug: string }[]>("trips");
    expect(copy?.data).toEqual([{ slug: "hampi" }]);
    expect(typeof copy?.savedAt).toBe("string");
  });
  it("saves at most every 10 minutes, so it costs almost nothing", async () => {
    const { saveBackup, loadBackup } = await import("@/lib/data/backup");
    await saveBackup("trips", [1]);
    await saveBackup("trips", [2]);
    expect((await loadBackup<number[]>("trips"))?.data).toEqual([1]);
  });
  it("no copy yet, or no backup storage connected: nothing, never an error", async () => {
    const { loadBackup, backupStatus } = await import("@/lib/data/backup");
    expect(await loadBackup("settings")).toBeNull();
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    expect(await loadBackup("settings")).toBeNull();
    expect((await backupStatus()).configured).toBe(false);
  });
});

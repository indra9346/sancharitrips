import { describe, expect, it } from "vitest";
import { FILE_IN_TEXT, fileKey } from "@/lib/media-usage";

const URL = "https://abc.supabase.co/storage/v1/object/public/media/uploads/20261212-img-1017-2e8e23.jpg";

describe("which media files are in use", () => {
  it("a full link, a resized copy and the plain path are the same file", () => {
    expect(fileKey(URL)).toBe("uploads/20261212-img-1017-2e8e23.jpg");
    expect(fileKey(`${URL}?width=640`)).toBe("uploads/20261212-img-1017-2e8e23.jpg");
    expect(fileKey("uploads/20261212-img-1017-2e8e23.jpg")).toBe("uploads/20261212-img-1017-2e8e23.jpg");
  });
  it("a file named inside any text (a description, a setting) is found", () => {
    const text = `See <img src="${URL}"> and ${URL.replace("1017-2e8e23", "1018-9c7486")}`;
    expect([...text.matchAll(FILE_IN_TEXT)].map((m) => fileKey(m[0]))).toEqual(["uploads/20261212-img-1017-2e8e23.jpg", "uploads/20261212-img-1018-9c7486.jpg"]);
  });
});

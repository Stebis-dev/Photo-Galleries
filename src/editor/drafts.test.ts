import { describe, expect, it } from "vitest";
import { createDefaultConfig } from "../config/defaults";
import { clearDraft, listDrafts, loadDraft, saveDraft } from "./drafts";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
    map,
  };
}

describe("drafts", () => {
  it("saves, loads, lists and clears drafts per gallery", () => {
    const store = memoryStorage();
    const a = createDefaultConfig({ title: "A" });
    const b = createDefaultConfig({ title: "B" });
    b.cover.framing.mobile.x = 0.9;
    expect(saveDraft("drive:aaa", a, store, 1000)).toBe(true);
    expect(saveDraft("drive:bbb", b, store, 2000)).toBe(true);
    store.setItem("unrelated", "x");

    expect(loadDraft("drive:bbb", store)).toEqual({ config: b, savedAt: 2000, sourceKey: "drive:bbb", access: "public" });
    saveDraft("drive:ccc", b, store, 3000, "private");
    expect(loadDraft("drive:ccc", store)?.access).toBe("private");
    expect(store.getItem("photo-galleries:draft:v1:drive:ccc")).not.toMatch(/token|Bearer|ya29/i);
    clearDraft("drive:ccc", store);
    expect(listDrafts(store).map((d) => d.title)).toEqual(["B", "A"]);

    clearDraft("drive:aaa", store);
    expect(loadDraft("drive:aaa", store)).toBeNull();
    expect(listDrafts(store)).toHaveLength(1);
  });

  it("ignores corrupted entries and validates stored configs", () => {
    const store = memoryStorage();
    store.setItem("photo-galleries:draft:v1:drive:x", "{not json");
    store.setItem("photo-galleries:draft:v1:drive:y", JSON.stringify({ savedAt: 5, config: { title: 7, gallery: { layout: "nope" } } }));
    expect(loadDraft("drive:x", store)).toBeNull();
    const y = loadDraft("drive:y", store);
    expect(y?.config.gallery.layout).toBe("masonry");
    expect(y?.config.title).toBe("Untitled Gallery");
  });

  it("survives unavailable or full storage", () => {
    const full = { ...memoryStorage(), setItem: () => { throw new Error("QuotaExceededError"); } };
    expect(saveDraft("k", createDefaultConfig(), full)).toBe(false);
    expect(saveDraft("k", createDefaultConfig(), null)).toBe(false);
    expect(loadDraft("k", null)).toBeNull();
    expect(listDrafts(null)).toEqual([]);
  });
});

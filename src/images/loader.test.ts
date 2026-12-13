import { describe, expect, it, vi } from "vitest";
import { createPrivateImageLoader } from "./loader";

function harness(options: { maxEntries?: number; maxBytes?: number } = {}) {
  const pending = new Map<string, { resolve: (b: Blob) => void; reject: (e: unknown) => void; signal: AbortSignal }>();
  let active = 0;
  let peak = 0;
  const download = vi.fn(
    (ref: { fileId: string }, signal: AbortSignal) =>
      new Promise<Blob>((resolve, reject) => {
        active += 1;
        peak = Math.max(peak, active);
        const done = () => (active -= 1);
        pending.set(ref.fileId, {
          resolve: (b) => {
            done();
            resolve(b);
          },
          reject: (e) => {
            done();
            reject(e);
          },
          signal,
        });
        signal.addEventListener("abort", () => {
          done();
          reject(new DOMException("Aborted", "AbortError"));
        });
      }),
  );
  let n = 0;
  const created: string[] = [];
  const revoked: string[] = [];
  const loader = createPrivateImageLoader({
    download,
    maxEntries: options.maxEntries,
    maxBytes: options.maxBytes,
    createObjectURL: () => {
      const url = `blob:test/${++n}`;
      created.push(url);
      return url;
    },
    revokeObjectURL: (url) => void revoked.push(url),
  });
  const finish = async (id: string, size = 10) => {
    await vi.waitFor(() => expect(pending.has(id)).toBe(true));
    pending.get(id)!.resolve(new Blob([new Uint8Array(size)]));
    pending.delete(id);
  };
  return { loader, download, pending, finish, created, revoked, peak: () => peak };
}

const ref = (fileId: string) => ({ fileId });

describe("private image loader", () => {
  it("never runs more than 4 downloads at once", async () => {
    const h = harness();
    const all = Array.from({ length: 10 }, (_, i) => h.loader.acquire(ref(`f${i}`)));
    await vi.waitFor(() => expect(h.download).toHaveBeenCalledTimes(4));
    for (let i = 0; i < 10; i += 1) await h.finish(`f${i}`);
    await Promise.all(all);
    expect(h.peak()).toBe(4);
    expect(h.download).toHaveBeenCalledTimes(10);
  });

  it("downloads each file once and shares it (tile, cover, lightbox)", async () => {
    const h = harness();
    const a = h.loader.acquire(ref("x"));
    const b = h.loader.acquire(ref("x"));
    await h.finish("x");
    const [ia, ib] = await Promise.all([a, b]);
    expect(ia.url).toBe(ib.url);
    const c = await h.loader.acquire(ref("x"));
    expect(c.url).toBe(ia.url);
    expect(h.download).toHaveBeenCalledTimes(1);
    expect(h.loader.peek("x")).toBe(ia.url);
  });

  it("evicts unused images beyond the limit and revokes their URLs, never ones in use", async () => {
    const h = harness({ maxEntries: 2 });
    const first = h.loader.acquire(ref("a"));
    await h.finish("a");
    const a = await first;
    for (const id of ["b", "c"]) {
      const p = h.loader.acquire(ref(id));
      await h.finish(id);
      (await p).release();
    }
    // "a" is still displayed, so the oldest unused ("b") goes.
    expect(h.revoked).toEqual(["blob:test/2"]);
    expect(h.loader.peek("a")).toBe(a.url);
    // Released images stay cached, least recently used first out.
    a.release();
    const d = h.loader.acquire(ref("d"));
    await h.finish("d");
    (await d).release();
    expect(h.revoked).toEqual(["blob:test/2", "blob:test/3"]);
    expect(h.loader.peek("a")).toBe(a.url);
    expect(h.loader.stats.entries).toBe(2);
  });

  it("respects the byte budget", async () => {
    const h = harness({ maxBytes: 25 });
    for (const id of ["a", "b", "c"]) {
      const p = h.loader.acquire(ref(id));
      await h.finish(id, 10);
      (await p).release();
    }
    expect(h.loader.stats.bytes).toBeLessThanOrEqual(25);
    expect(h.revoked).toHaveLength(1);
  });

  it("cancels a download when its only requester goes away", async () => {
    const h = harness();
    const controller = new AbortController();
    const p = h.loader.acquire(ref("gone"), controller.signal);
    await vi.waitFor(() => expect(h.pending.has("gone")).toBe(true));
    const downloadSignal = h.pending.get("gone")!.signal;
    controller.abort();
    await expect(p).rejects.toMatchObject({ name: "AbortError" });
    expect(downloadSignal.aborted).toBe(true);
    expect(h.loader.stats.entries).toBe(0);
  });

  it("keeps a download going while another requester still wants it", async () => {
    const h = harness();
    const controller = new AbortController();
    const leaving = h.loader.acquire(ref("shared"), controller.signal);
    const staying = h.loader.acquire(ref("shared"));
    controller.abort();
    await expect(leaving).rejects.toMatchObject({ name: "AbortError" });
    await h.finish("shared");
    expect((await staying).url).toMatch(/^blob:/);
  });

  it("does not cache failures, so a later attempt retries", async () => {
    const h = harness();
    const p = h.loader.acquire(ref("e"));
    await vi.waitFor(() => expect(h.pending.has("e")).toBe(true));
    h.pending.get("e")!.reject(new Error("401"));
    h.pending.delete("e");
    await expect(p).rejects.toThrow("401");
    const retry = h.loader.acquire(ref("e"));
    await h.finish("e");
    await expect(retry).resolves.toMatchObject({ url: expect.stringMatching(/^blob:/) });
    expect(h.download).toHaveBeenCalledTimes(2);
  });

  it("dispose() aborts everything and releases every object URL", async () => {
    const h = harness();
    const done = h.loader.acquire(ref("done"));
    await h.finish("done");
    await done;
    const inflight = h.loader.acquire(ref("inflight"));
    await vi.waitFor(() => expect(h.pending.has("inflight")).toBe(true));
    h.loader.dispose();
    await expect(inflight).rejects.toBeTruthy();
    expect(h.revoked).toEqual(h.created);
    await expect(h.loader.acquire(ref("after"))).rejects.toBeTruthy();
  });

  it("remembers the thumbnail probe result once", () => {
    const h = harness();
    expect(h.loader.thumbnails).toBe("unknown");
    h.loader.setThumbnails("fails");
    h.loader.setThumbnails("works");
    expect(h.loader.thumbnails).toBe("fails");
  });
});

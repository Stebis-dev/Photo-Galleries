import { describe, expect, it, vi } from "vitest";
import { classifyDriveError, createDriveClient, DriveError } from "./api";
import { isTrustedDriveUrl, privateAuth, publicAuth } from "./strategies";

const ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const googleError = (code: number, reason: string, message = "") => ({
  error: { code, message, errors: [{ reason, message }] },
});

const client = (fetchImpl: typeof fetch, extra: Partial<Parameters<typeof createDriveClient>[0]> = {}) =>
  createDriveClient({ apiKey: "test-key", fetch: fetchImpl, sleep: async () => {}, ...extra });

describe("classifyDriveError", () => {
  it.each([
    [404, googleError(404, "notFound"), "notFound"],
    [403, googleError(403, "forbidden"), "forbidden"],
    [403, googleError(403, "rateLimitExceeded"), "rateLimited"],
    [403, googleError(403, "userRateLimitExceeded"), "rateLimited"],
    [429, null, "rateLimited"],
    [400, googleError(400, "keyInvalid", "API key not valid. Please pass a valid API key."), "invalidApiKey"],
    [403, { error: { code: 403, message: "Requests from referer http://evil.test/ are blocked.", details: [{ reason: "API_KEY_HTTP_REFERRER_BLOCKED" }] } }, "refererBlocked"],
    [403, googleError(403, "accessNotConfigured"), "apiDisabled"],
    [500, googleError(500, "backendError"), "server"],
    [503, null, "server"],
    [418, null, "unknown"],
  ])("maps HTTP %s to a typed error", (status, body, kind) => {
    expect(classifyDriveError(status, body).kind).toBe(kind);
  });

  it("recognises Google's network block page", () => {
    const html = "<html><head><title>Sorry...</title></head><body><h1>We're sorry...</h1><p>... but your computer or network may be sending automated queries.</p></body></html>";
    expect(classifyDriveError(403, null, html).kind).toBe("networkBlocked");
    expect(classifyDriveError(403, null, "<html>other</html>").kind).toBe("forbidden");
    expect(new DriveError("networkBlocked").retryable).toBe(false);
  });

  it("marks only transient errors as retryable", () => {
    expect(new DriveError("rateLimited").retryable).toBe(true);
    expect(new DriveError("network").retryable).toBe(true);
    expect(new DriveError("notFound").retryable).toBe(false);
  });
});

describe("Drive client", () => {
  it("requires an API key and a valid folder ID", async () => {
    const fetchImpl = vi.fn();
    await expect(createDriveClient({ apiKey: "", fetch: fetchImpl }).listFolder({ folderId: ID })).rejects.toMatchObject({ kind: "missingApiKey" });
    await expect(client(fetchImpl).listFolder({ folderId: "bad id!" })).rejects.toMatchObject({ kind: "invalidFolder" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("follows pagination and sends resource keys", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("key")).toBe("test-key");
      expect(url.searchParams.get("q")).toBe(`'${ID}' in parents and trashed = false`);
      expect((init?.headers as Record<string, string>)["X-Goog-Drive-Resource-Keys"]).toBe(`${ID}/0-rk`);
      const token = url.searchParams.get("pageToken");
      if (!token) return json(200, { files: [{ id: "a", name: "a.jpg", mimeType: "image/jpeg" }], nextPageToken: "p2" });
      if (token === "p2") return json(200, { files: [{ id: "b", name: "b.jpg", mimeType: "image/jpeg" }], nextPageToken: "p3" });
      return json(200, { files: [{ id: "c", name: "c.jpg", mimeType: "image/jpeg" }] });
    });
    const files = await client(fetchImpl as unknown as typeof fetch).listFolder({ folderId: ID, resourceKey: "0-rk" });
    expect(files.map((f) => f.id)).toEqual(["a", "b", "c"]);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("retries rate-limited requests with back-off, then succeeds", async () => {
    const sleep = vi.fn(async () => {});
    let calls = 0;
    const fetchImpl = vi.fn(async () => {
      calls += 1;
      return calls < 3 ? json(403, googleError(403, "userRateLimitExceeded")) : json(200, { files: [] });
    });
    await expect(client(fetchImpl as unknown as typeof fetch, { sleep }).listFolder({ folderId: ID })).resolves.toEqual([]);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);
    const delays = (sleep.mock.calls as unknown as number[][]).map((c) => c[0]);
    expect(delays[1]).toBeGreaterThan(delays[0]);
  });

  it("gives up after the retry budget", async () => {
    const fetchImpl = vi.fn(async () => json(503, null));
    await expect(client(fetchImpl as unknown as typeof fetch, { maxRetries: 2 }).listFolder({ folderId: ID })).rejects.toMatchObject({ kind: "server" });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("does not retry permanent errors", async () => {
    const fetchImpl = vi.fn(async () => json(404, googleError(404, "notFound", `File not found: ${ID}.`)));
    const error = await client(fetchImpl as unknown as typeof fetch).getFolder({ folderId: ID }).catch((e) => e);
    expect(error).toBeInstanceOf(DriveError);
    expect(error.kind).toBe("notFound");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("reports network failures", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(client(fetchImpl as unknown as typeof fetch, { maxRetries: 1 }).listFolder({ folderId: ID })).rejects.toMatchObject({ kind: "network" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("rejects links that point to files instead of folders", async () => {
    const fetchImpl = vi.fn(async () => json(200, { id: ID, name: "photo.jpg", mimeType: "image/jpeg" }));
    await expect(client(fetchImpl as unknown as typeof fetch).getFolder({ folderId: ID })).rejects.toMatchObject({ kind: "notAFolder" });
  });

  it("de-duplicates identical in-flight requests", async () => {
    let resolve!: (r: Response) => void;
    const fetchImpl = vi.fn(() => new Promise<Response>((r) => (resolve = r)));
    const c = client(fetchImpl as unknown as typeof fetch);
    const a = c.getFolder({ folderId: ID });
    const b = c.getFolder({ folderId: ID });
    await Promise.resolve();
    await Promise.resolve();
    resolve(json(200, { id: ID, name: "Trip", mimeType: "application/vnd.google-apps.folder" }));
    expect((await a).name).toBe("Trip");
    expect((await b).name).toBe("Trip");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("downloads text files via alt=media", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("alt")).toBe("media");
      return new Response('{"title":"x"}', { status: 200 });
    });
    await expect(client(fetchImpl as unknown as typeof fetch).fetchText(ID)).resolves.toBe('{"title":"x"}');
  });

  it("does not retry when Google blocks the network (retrying makes it worse)", async () => {
    const fetchImpl = vi.fn(
      async () => new Response("<html><title>Sorry...</title>automated queries</html>", { status: 403, headers: { "Content-Type": "text/html" } }),
    );
    await expect(client(fetchImpl as unknown as typeof fetch).fetchText(ID)).rejects.toMatchObject({ kind: "networkBlocked" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("Drive client: private (OAuth) strategy", () => {
  const session = (token: string | null = "tok-123") => {
    let current = token;
    let id = 1;
    let controller = new AbortController();
    return {
      getAccessToken: () => current,
      sessionId: () => id,
      signal: () => controller.signal,
      invalidate: vi.fn(() => {
        current = null;
      }),
      end() {
        controller.abort();
        controller = new AbortController();
        id += 1;
      },
    };
  };
  const privateClient = (fetchImpl: typeof fetch, s = session()) =>
    createDriveClient({ auth: privateAuth(s), fetch: fetchImpl, sleep: async () => {} });

  it("sends a bearer token and never the API key", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      expect(url.searchParams.has("key")).toBe(false);
      expect(String(input)).not.toContain("tok-123");
      expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer tok-123");
      return json(200, { files: [{ id: "a", name: "a.jpg", mimeType: "image/jpeg", capabilities: { canDownload: true } }] });
    });
    const files = await privateClient(fetchImpl as unknown as typeof fetch).listFolder({ folderId: ID });
    expect(files[0].capabilities?.canDownload).toBe(true);
    const fields = new URL(String(fetchImpl.mock.calls[0][0])).searchParams.get("fields");
    expect(fields).toContain("capabilities(canDownload)");
  });

  it("requires a token before making any request", async () => {
    const fetchImpl = vi.fn();
    await expect(privateClient(fetchImpl, session(null)).getFolder({ folderId: ID })).rejects.toMatchObject({ kind: "authRequired" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("only attaches credentials to Google Drive API URLs", () => {
    const headers: Record<string, string> = {};
    const auth = privateAuth(session());
    expect(() => auth.authorize(new URL("https://evil.example/drive/v3/files"), headers)).toThrow();
    expect(() => auth.authorize(new URL("https://lh3.googleusercontent.com/x=s220"), headers)).toThrow();
    expect(() => publicAuth("k").authorize(new URL("https://www.googleapis.com.evil.example/drive/v3/files"), headers)).toThrow();
    expect(headers.Authorization).toBeUndefined();
    expect(isTrustedDriveUrl("https://www.googleapis.com/drive/v3/files/abc")).toBe(true);
    expect(isTrustedDriveUrl("https://www.googleapis.com/storage/v1/b")).toBe(false);
  });

  it("invalidates the session on 401 and does not retry", async () => {
    const s = session();
    const fetchImpl = vi.fn(async () => json(401, { error: { code: 401, message: "Invalid Credentials", errors: [{ reason: "authError" }] } }));
    await expect(privateClient(fetchImpl as unknown as typeof fetch, s).getFolder({ folderId: ID })).rejects.toMatchObject({ kind: "unauthorized" });
    expect(s.invalidate).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("treats 403 permission errors and 404 as access denied, without retrying", async () => {
    for (const response of [json(404, googleError(404, "notFound")), json(403, googleError(403, "insufficientFilePermissions"))]) {
      const fetchImpl = vi.fn(async () => response.clone());
      await expect(privateClient(fetchImpl as unknown as typeof fetch).getFolder({ folderId: ID })).rejects.toMatchObject({ kind: "accessDenied" });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    }
    expect(classifyDriveError(403, googleError(403, "userRateLimitExceeded"), "", "private").kind).toBe("rateLimited");
    expect(classifyDriveError(403, googleError(403, "cannotDownloadFile"), "", "private").kind).toBe("downloadRestricted");
  });

  it("rejects trashed folders", async () => {
    const fetchImpl = vi.fn(async () => json(200, { id: ID, name: "Old", mimeType: "application/vnd.google-apps.folder", trashed: true }));
    await expect(privateClient(fetchImpl as unknown as typeof fetch).getFolder({ folderId: ID })).rejects.toMatchObject({ kind: "trashed" });
  });

  it("downloads private files as blobs and cancels them with the session", async () => {
    const s = session();
    const fetchImpl = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
          if (String(_input).includes("ready")) resolve(new Response(new Blob(["img"]), { status: 200 }));
        }),
    );
    const c = privateClient(fetchImpl as unknown as typeof fetch, s);
    const pending = c.downloadBlob("1PendingFileId0000");
    s.end();
    await expect(pending).rejects.toMatchObject({ kind: "aborted" });

    const controller = new AbortController();
    const cancelled = c.downloadBlob("1PendingFileId0001", { signal: controller.signal });
    controller.abort();
    await expect(cancelled).rejects.toMatchObject({ kind: "aborted" });
  });

  it("never downloads originals in public mode", async () => {
    const fetchImpl = vi.fn();
    await expect(client(fetchImpl).downloadBlob(ID)).rejects.toBeInstanceOf(DriveError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("does not share in-flight requests across sessions", async () => {
    const s = session();
    const fetchImpl = vi.fn(async () => json(200, { id: ID, name: "F", mimeType: "application/vnd.google-apps.folder" }));
    const c = privateClient(fetchImpl as unknown as typeof fetch, s);
    const a = c.getFolder({ folderId: ID });
    s.end();
    const b = c.getFolder({ folderId: ID });
    await Promise.allSettled([a, b]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

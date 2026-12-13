import { describe, expect, it, vi } from "vitest";
import { createGoogleAuth, DRIVE_READONLY_SCOPE, type GisOAuth2, type GisTokenResponse } from "./google";

/** A fake Google Identity Services library driven by the test. */
function fakeGis() {
  let callback: ((r: GisTokenResponse) => void) | null = null;
  let errorCallback: ((e: { type?: string }) => void) | null = null;
  const requests: Array<{ prompt?: string }> = [];
  const lib: GisOAuth2 = {
    initTokenClient: vi.fn((config) => {
      expect(config.scope).toBe(DRIVE_READONLY_SCOPE);
      expect(config).not.toHaveProperty("client_secret");
      callback = config.callback;
      errorCallback = config.error_callback ?? null;
      return { requestAccessToken: (o?: { prompt?: string }) => void requests.push(o ?? {}) };
    }),
    hasGrantedAllScopes: (r, ...scopes) => scopes.every((s) => (r.scope ?? "").split(" ").includes(s)),
    revoke: vi.fn((_token: string, done?: () => void) => done?.()),
  };
  return {
    lib,
    requests,
    grant: (over: Partial<GisTokenResponse> = {}) => callback!({ access_token: "ya29.secret", expires_in: 3600, scope: DRIVE_READONLY_SCOPE, ...over }),
    popupError: (type: string) => errorCallback!({ type }),
  };
}

function setup(clientId: string | undefined = "client.apps.googleusercontent.com") {
  const gis = fakeGis();
  let time = 1_000_000;
  const timers: Array<{ fn: () => void; at: number }> = [];
  const auth = createGoogleAuth({
    clientId,
    loadGis: vi.fn(async () => gis.lib),
    now: () => time,
    setTimer: (fn, ms) => timers.push({ fn, at: time + ms }),
    clearTimer: () => undefined,
  });
  const advance = (ms: number) => {
    time += ms;
    for (const t of timers.splice(0)) if (t.at <= time) t.fn();
  };
  return { auth, gis, advance };
}

describe("Google auth (token model)", () => {
  it("is unavailable without a client ID and never loads GIS", async () => {
    const { auth, gis } = setup("");
    expect(auth.configured).toBe(false);
    expect(auth.getState().status).toBe("unconfigured");
    expect(await auth.requestAccessToken()).toBe(false);
    expect(gis.lib.initTokenClient).not.toHaveBeenCalled();
  });

  it("goes unauthenticated → authorizing → authenticated and keeps the token in memory", async () => {
    const { auth, gis } = setup();
    const states: string[] = [];
    auth.subscribe((s) => states.push(s.status));
    expect(auth.getState().status).toBe("unauthenticated");
    const result = auth.requestAccessToken();
    await vi.waitFor(() => expect(gis.requests).toHaveLength(1));
    gis.grant();
    expect(await result).toBe(true);
    expect(states).toEqual(["authorizing", "authenticated"]);
    expect(auth.getAccessToken()).toBe("ya29.secret");
    expect(auth.hasValidAccessToken()).toBe(true);
  });

  it("rejects tokens that lack the Drive scope and revokes them", async () => {
    const { auth, gis } = setup();
    const result = auth.requestAccessToken();
    await vi.waitFor(() => expect(gis.requests).toHaveLength(1));
    gis.grant({ scope: "openid email" });
    expect(await result).toBe(false);
    expect(auth.getState().error?.kind).toBe("scopeDenied");
    expect(auth.getAccessToken()).toBeNull();
    expect(gis.lib.revoke).toHaveBeenCalled();
  });

  it("maps blocked, cancelled and denied popups", async () => {
    for (const [trigger, kind, status] of [
      ["popup_failed_to_open", "popupBlocked", "error"],
      ["popup_closed", "popupClosed", "unauthenticated"],
    ] as const) {
      const { auth, gis } = setup();
      const result = auth.requestAccessToken();
      await vi.waitFor(() => expect(gis.requests).toHaveLength(1));
      gis.popupError(trigger);
      expect(await result).toBe(false);
      expect(auth.getState()).toMatchObject({ status, error: { kind } });
    }
    const { auth, gis } = setup();
    const result = auth.requestAccessToken();
    await vi.waitFor(() => expect(gis.requests).toHaveLength(1));
    gis.grant({ access_token: undefined, error: "access_denied" });
    expect(await result).toBe(false);
    expect(auth.getState().error?.kind).toBe("consentDenied");
  });

  it("reports a GIS script that fails to load and allows a retry", async () => {
    const gis = fakeGis();
    const loadGis = vi.fn().mockRejectedValueOnce(new Error("blocked")).mockResolvedValue(gis.lib);
    const auth = createGoogleAuth({ clientId: "c", loadGis });
    expect(await auth.requestAccessToken()).toBe(false);
    expect(auth.getState().error?.kind).toBe("scriptLoadFailed");
    const retry = auth.requestAccessToken();
    await vi.waitFor(() => expect(gis.requests).toHaveLength(1));
    gis.grant();
    expect(await retry).toBe(true);
  });

  it("expires tokens and reconnects without ending the session", async () => {
    const { auth, gis, advance } = setup();
    const first = auth.requestAccessToken();
    await vi.waitFor(() => expect(gis.requests).toHaveLength(1));
    gis.grant({ expires_in: 3600 });
    await first;
    const session = auth.sessionId();
    advance(3600 * 1000);
    expect(auth.getState().status).toBe("expired");
    expect(auth.getAccessToken()).toBeNull();

    const again = auth.requestAccessToken();
    await vi.waitFor(() => expect(gis.requests).toHaveLength(2));
    expect(gis.requests[1].prompt).toBe("");
    gis.grant({ access_token: "ya29.second" });
    expect(await again).toBe(true);
    expect(auth.getAccessToken()).toBe("ya29.second");
    expect(auth.sessionId()).toBe(session);
  });

  it("keeps an expired session when the reconnect is cancelled", async () => {
    const { auth, gis } = setup();
    const first = auth.requestAccessToken();
    await vi.waitFor(() => expect(gis.requests).toHaveLength(1));
    gis.grant();
    await first;
    auth.invalidate(); // e.g. HTTP 401
    expect(auth.getState().status).toBe("expired");
    const again = auth.requestAccessToken();
    await vi.waitFor(() => expect(gis.requests).toHaveLength(2));
    gis.popupError("popup_closed");
    expect(await again).toBe(false);
    expect(auth.getState().status).toBe("expired");
  });

  it("ends the session on clear/switch/disconnect: new id, aborted signal, no token", async () => {
    const { auth, gis } = setup();
    const first = auth.requestAccessToken();
    await vi.waitFor(() => expect(gis.requests).toHaveLength(1));
    gis.grant();
    await first;
    const signal = auth.signal();
    const id = auth.sessionId();

    const switching = auth.switchAccount();
    expect(signal.aborted).toBe(true);
    expect(auth.sessionId()).toBe(id + 1);
    expect(auth.getAccessToken()).toBeNull();
    await vi.waitFor(() => expect(gis.requests).toHaveLength(2));
    expect(gis.requests[1].prompt).toBe("select_account");
    gis.grant({ access_token: "ya29.other" });
    await switching;

    await auth.disconnectGoogle();
    expect(gis.lib.revoke).toHaveBeenCalledWith("ya29.other", expect.any(Function));
    expect(auth.getState().status).toBe("unauthenticated");
    expect(auth.getAccessToken()).toBeNull();
  });

  it("ignores token callbacks from an ended session", async () => {
    const { auth, gis } = setup();
    const first = auth.requestAccessToken();
    await vi.waitFor(() => expect(gis.requests).toHaveLength(1));
    auth.clearSession();
    expect(await first).toBe(false);
    gis.grant();
    expect(auth.getAccessToken()).toBeNull();
  });
});

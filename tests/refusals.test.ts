import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  OneConnectError,
  createOneConnect,
  type OneConnectTokenStore,
  type OneConnectTokens,
  type OneConnectUserStore,
} from "@withone/connect/server";

/**
 * One's refusals, byte for byte as One sends them today (pica-v2 main,
 * read from a local server on 2026-12-01). `correlationId` varies per
 * request; everything else is fixed. If One rewords one of these, this is
 * the test that fails, and the SDK must learn the new words.
 */
const ONE = {
  grantNotFound: {
    status: 403,
    body: {
      correlationId: "b5f40990f3f81841b15de6ed8cda9d3f",
      key: "secret_middleware_error",
      message:
        "No live grant connects this application to that user. Ask the user to connect again.",
      type: "secret_middleware_error",
      status: 403,
    },
  },
  appDeactivated: {
    status: 403,
    body: {
      correlationId: "6ec71ab65b565ccbbe8269a440d72cd3",
      key: "secret_middleware_error",
      message: "This application has been deactivated.",
      type: "secret_middleware_error",
      status: 403,
    },
  },
  keyNotAccepted: {
    status: 401,
    body: {
      correlationId: "0e600da59738b5fef5f832297adff108",
      key: "secret_middleware_error",
      message: "Authentication required",
      type: "secret_middleware_error",
      status: 401,
    },
  },
  tenantLeft: {
    status: 403,
    body: {
      correlationId: "c0ffee",
      key: "secret_middleware_error",
      message:
        "That user no longer belongs to an organization or project their grant names.",
      type: "secret_middleware_error",
      status: 403,
    },
  },
  notAConnectKey: {
    status: 403,
    body: {
      correlationId: "c0ffee",
      key: "secret_middleware_error",
      message:
        "This key cannot act for a connected user. Use the key issued for the connect flow.",
      type: "secret_middleware_error",
      status: 403,
    },
  },
  accessDenied: {
    status: 403,
    body: {
      correlationId: "c0ffee",
      key: "secret_middleware_error",
      message: "Access denied",
      type: "secret_middleware_error",
      status: 403,
    },
  },
  // Token mode: a revoked or paused app's access token.
  tokenRefused: {
    status: 401,
    body: {
      correlationId: "bee36db170c26131bb0fb77d0b6b7f0e",
      key: "oauth_middleware_error",
      message: "Authentication required",
      type: "oauth_middleware_error",
      status: 401,
    },
  },
} as const;

const one = (refusal: { status: number; body: unknown }): Response =>
  new Response(JSON.stringify(refusal.body), {
    status: refusal.status,
    headers: { "content-type": "application/json" },
  });

/** A call outside the grant: One's bare status line, nothing else. */
const outsideGrant = (): Response =>
  new Response("403 Forbidden", {
    status: 403,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });

const ok = (body: unknown): Response =>
  new Response(JSON.stringify(body), { status: 200 });

const CONNECT_USER_ID = `cu_${"a1".repeat(32)}`;
const CONNECT_KEY = "sk_live_connect_key";
const app = {
  clientId: "client-1",
  clientSecret: "secret-1",
  redirectUri: "https://app.example.com/api/one/callback",
  oneApiUrl: "https://api.example.test",
};
const action = {
  connectionKey: "live::gmail::default::k1",
  actionId: "conn_mod_def::a1",
  method: "POST",
  path: "/gmail/send",
};

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const paths = () =>
  fetchMock.mock.calls.map(([url]) => new URL(String(url)).pathname);

describe("key mode reads One's refusals", () => {
  const users = new Map<string, string>();
  const userStore: OneConnectUserStore = {
    saveUser: async (userId, value) => {
      users.set(userId, value);
    },
    loadUser: async (userId) => users.get(userId) ?? null,
    clearUser: async (userId) => {
      users.delete(userId);
    },
  };
  const client = () =>
    createOneConnect({ ...app, connectKey: CONNECT_KEY, userStore });
  beforeEach(() => {
    users.clear();
    users.set("u1", CONNECT_USER_ID);
  });

  it("S1: a revoked grant is reconnect_required on every call, and the stored id is kept", async () => {
    fetchMock.mockImplementation(async () => one(ONE.grantNotFound));
    const oneConnect = client();
    for (const call of [
      () => oneConnect.listConnections("u1"),
      () => oneConnect.searchActions("u1", "gmail", "send email"),
      () => oneConnect.listActions("u1", "gmail"),
      () => oneConnect.getActionKnowledge("u1", "conn_mod_def::a1"),
      () => oneConnect.runAction("u1", action),
    ]) {
      const error = await call().catch((e) => e);
      expect(error).toBeInstanceOf(OneConnectError);
      expect(error).toMatchObject({ code: "reconnect_required", status: 403 });
      expect(error.message).toMatch(/Ask them to connect again/);
    }
    // One said what happened: nothing was asked twice.
    expect(fetchMock).toHaveBeenCalledTimes(5);
    expect(users.get("u1")).toBe(CONNECT_USER_ID);
  });

  it("S1: a user who left the space they granted from is reconnect_required", async () => {
    fetchMock.mockResolvedValueOnce(one(ONE.tenantLeft));
    await expect(client().listConnections("u1")).rejects.toMatchObject({
      code: "reconnect_required",
      status: 403,
    });
  });

  it("S2: a paused app is app_paused on every call, and the users are left alone", async () => {
    fetchMock.mockImplementation(async () => one(ONE.appDeactivated));
    const oneConnect = client();
    for (const call of [
      () => oneConnect.listConnections("u1"),
      () => oneConnect.searchActions("u1", "gmail", "send email"),
      () => oneConnect.runAction("u1", action),
      () =>
        oneConnect.runAction("u1", {
          ...action,
          method: undefined,
          path: undefined,
        }),
    ]) {
      const error = await call().catch((e) => e);
      expect(error).toMatchObject({ code: "app_paused", status: 403 });
      expect(error.message).toMatch(/paused in the One dashboard/);
      expect(error.message).toMatch(/don't need to connect again/);
    }
    expect(users.get("u1")).toBe(CONNECT_USER_ID);
  });

  it("S3: a connect key One does not accept is invalid_key, and never names the key", async () => {
    fetchMock.mockImplementation(async () => one(ONE.keyNotAccepted));
    const oneConnect = client();
    for (const call of [
      () => oneConnect.listConnections("u1"),
      () =>
        oneConnect.runAction("u1", {
          ...action,
          method: undefined,
          path: undefined,
        }),
      () => oneConnect.runAction("u1", action),
    ]) {
      const error = await call().catch((e) => e);
      expect(error).toMatchObject({ code: "invalid_key", status: 401 });
      expect(error.message).toMatch(/Make a new key/);
      expect(error.message).not.toContain(CONNECT_KEY);
    }
    expect(users.get("u1")).toBe(CONNECT_USER_ID);
  });

  it("S3: an ordinary key sent as a connect key is invalid_key", async () => {
    fetchMock.mockResolvedValueOnce(one(ONE.notAConnectKey));
    await expect(client().listConnections("u1")).rejects.toMatchObject({
      code: "invalid_key",
      status: 403,
    });
  });

  it("S5: a revoke is thrown, never returned as a call outside the grant", async () => {
    fetchMock.mockResolvedValueOnce(one(ONE.grantNotFound));
    const error = await client()
      .runAction("u1", action)
      .catch((e) => e);
    expect(error).toBeInstanceOf(OneConnectError);
    expect(error.code).toBe("reconnect_required");
    expect(paths()).toEqual(["/v1/passthrough/gmail/send"]);
  });

  it("still returns a call outside the grant as blockedByGrant", async () => {
    fetchMock
      .mockResolvedValueOnce(outsideGrant())
      .mockResolvedValueOnce(ok({ rows: [] }));
    const reply = await client().runAction("u1", action);
    expect(reply).toMatchObject({
      status: 403,
      ok: false,
      blockedByGrant: true,
      refusal: "grant",
    });
    expect(paths()).toEqual([
      "/v1/passthrough/gmail/send",
      "/v1/connections/reachable",
    ]);
  });

  it("asks One when an older API answers a bare 403, and reports what One then says", async () => {
    fetchMock
      .mockResolvedValueOnce(outsideGrant())
      .mockResolvedValueOnce(one(ONE.appDeactivated));
    await expect(client().runAction("u1", action)).rejects.toMatchObject({
      code: "app_paused",
    });

    fetchMock
      .mockResolvedValueOnce(outsideGrant())
      .mockResolvedValueOnce(outsideGrant());
    await expect(client().runAction("u1", action)).rejects.toMatchObject({
      code: "reconnect_required",
      status: 403,
    });
  });

  it("never labels another refusal of the key as the grant", async () => {
    fetchMock.mockResolvedValueOnce(one(ONE.accessDenied));
    const reply = await client().runAction("u1", action);
    expect(reply).toMatchObject({
      status: 403,
      ok: false,
      blockedByGrant: false,
      refusal: "one_error",
    });
  });

  it("leaves a provider's own 401 and 403 to the app", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ error: { message: "Invalid Credentials" } }),
        {
          status: 401,
        },
      ),
    );
    expect(await client().runAction("u1", action)).toMatchObject({
      status: 401,
      ok: false,
      blockedByGrant: false,
      refusal: null,
    });
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "insufficient permissions" }), {
        status: 403,
      }),
    );
    expect(await client().runAction("u1", action)).toMatchObject({
      status: 403,
      blockedByGrant: false,
      refusal: null,
    });
  });
});

describe("token mode refreshes once when One refuses the token (S4)", () => {
  const store = new Map<string, OneConnectTokens>();
  const tokenStore: OneConnectTokenStore = {
    saveTokens: async (userId, tokens) => {
      store.set(userId, tokens);
    },
    loadTokens: async (userId) => store.get(userId) ?? null,
    clearTokens: async (userId) => {
      store.delete(userId);
    },
  };
  const live: OneConnectTokens = {
    accessToken: "at-old",
    refreshToken: "rt-old",
    // Far from expiry: nothing would refresh it before a call.
    expiresAt: Date.now() + 7 * 24 * 3600 * 1000,
  };
  const client = () => createOneConnect({ ...app, tokenStore });
  const refreshed = () =>
    ok({ access_token: "at-new", refresh_token: "rt-new", expires_in: 3600 });
  const tokenEndpoint = (status: number, error: string) =>
    new Response(JSON.stringify({ error }), { status });
  beforeEach(() => {
    store.clear();
    store.set("u1", live);
  });

  it("a revoked grant is refresh_failed on the first failing call, and the tokens are cleared", async () => {
    fetchMock
      .mockResolvedValueOnce(one(ONE.tokenRefused))
      .mockResolvedValueOnce(tokenEndpoint(400, "invalid_grant"));
    const error = await client()
      .runAction("u1", action)
      .catch((e) => e);
    expect(error).toMatchObject({ code: "refresh_failed", status: 400 });
    expect(store.has("u1")).toBe(false);
    expect(paths()).toEqual(["/v1/passthrough/gmail/send", "/oauth/token"]);
  });

  it("a token that only needed refreshing works after one refresh", async () => {
    fetchMock
      .mockResolvedValueOnce(one(ONE.tokenRefused))
      .mockResolvedValueOnce(refreshed())
      .mockResolvedValueOnce(
        ok({ rows: [{ key: "live::gmail::default::k1" }] }),
      );
    const rows = await client().listConnections("u1", { limit: 20 });
    expect(rows).toHaveLength(1);
    expect(store.get("u1")?.accessToken).toBe("at-new");
    const sent = fetchMock.mock.calls[2][1]?.headers as Headers;
    expect(new Headers(sent).get("authorization")).toBe("Bearer at-new");
  });

  it("a paused app, or a wrong client secret, is invalid_key and the tokens are kept", async () => {
    fetchMock
      .mockResolvedValueOnce(one(ONE.tokenRefused))
      .mockResolvedValueOnce(tokenEndpoint(401, "invalid_client"));
    const error = await client()
      .listConnections("u1")
      .catch((e) => e);
    expect(error).toMatchObject({ code: "invalid_key", status: 401 });
    expect(store.get("u1")).toEqual(live);
  });

  it("refreshes once, not again, when One still refuses the new token", async () => {
    fetchMock
      .mockResolvedValueOnce(one(ONE.tokenRefused))
      .mockResolvedValueOnce(refreshed())
      .mockResolvedValueOnce(one(ONE.tokenRefused));
    const error = await client()
      .searchActions("u1", "gmail", "send")
      .catch((e) => e);
    expect(error).toMatchObject({ code: "request_failed", status: 401 });
    expect(error.message).toMatch(/right after refreshing/);
    expect(paths().filter((path) => path === "/oauth/token")).toHaveLength(1);
  });

  it("leaves a provider's own 401 alone: no refresh", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "invalid_token" }), { status: 401 }),
    );
    expect(await client().runAction("u1", action)).toMatchObject({
      status: 401,
      ok: false,
      refusal: null,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(store.get("u1")).toEqual(live);
  });

  it("still returns a call outside the grant as blockedByGrant", async () => {
    fetchMock
      .mockResolvedValueOnce(outsideGrant())
      .mockResolvedValueOnce(ok({ rows: [] }));
    expect(await client().runAction("u1", action)).toMatchObject({
      status: 403,
      blockedByGrant: true,
      refusal: "grant",
    });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OneConnectError,
  createOneConnect,
  type OneConnectTokenStore,
  type OneConnectTokens,
  type OneConnectUserStore,
} from "@withone/connect/server";

const api = {
  clientId: "client-1",
  clientSecret: "secret-1",
  redirectUri: "https://app.example.com/callback",
  oneApiUrl: "https://api.example.test/",
};
const connectUserId = `cu_${"a1".repeat(32)}`;
const users: OneConnectUserStore = {
  saveUser: async () => {},
  loadUser: async () => connectUserId,
  clearUser: async () => {},
};
const row = (id: string) => ({
  _id: id,
  title: id,
  method: "post",
  path: `/${id}`,
});
const page = (rows: ReturnType<typeof row>[], pages = 1) =>
  new Response(JSON.stringify({ rows, pages }));
const paths = (mock: typeof fetchMock) =>
  mock.mock.calls.map(([url]) => new URL(String(url)));
const fetchMock = vi.fn<typeof fetch>();
const keyClient = () =>
  createOneConnect({
    ...api,
    connectKey: "sk_live_connect_key",
    userStore: users,
  });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("listActions pagination", () => {
  it("loads all pages in order and keeps the action response shape", async () => {
    fetchMock
      .mockResolvedValueOnce(page([row("first")], 3))
      .mockResolvedValueOnce(page([row("second")], 3))
      .mockResolvedValueOnce(page([row("third")], 3));
    await expect(keyClient().listActions("u1", "gmail")).resolves.toEqual(
      ["first", "second", "third"].map((id) => ({
        _id: id,
        title: id,
        method: "POST",
        path: `/${id}`,
      })),
    );
    expect(paths(fetchMock).map((url) => url.searchParams.get("page"))).toEqual(
      ["1", "2", "3"],
    );
    expect(
      fetchMock.mock.calls.every(
        ([, init]) =>
          new Headers(init?.headers).get("x-one-connect-user-id") ===
          connectUserId,
      ),
    ).toBe(true);
  });

  it("classifies a later-page HTTP refusal like a first-page refusal", async () => {
    fetchMock
      .mockResolvedValueOnce(page([row("first")], 2))
      .mockResolvedValueOnce(new Response("unavailable", { status: 503 }));
    await expect(keyClient().listActions("u1", "gmail")).rejects.toMatchObject({
      code: "request_failed",
      status: 503,
      message: "One refused the action catalog request (HTTP 503).",
    });
  });

  it("preserves a typed key-mode grant refusal on a later page", async () => {
    fetchMock
      .mockResolvedValueOnce(page([row("first")], 2))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            correlationId: "revoked-grant",
            type: "secret_middleware_error",
            message:
              "No live grant connects this application to that user. Ask the user to connect again.",
            status: 403,
          }),
          { status: 403 },
        ),
      );
    await expect(keyClient().listActions("u1", "gmail")).rejects.toMatchObject({
      code: "reconnect_required",
      status: 403,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("propagates a later-page network failure", async () => {
    const failure = new TypeError("network unavailable");
    fetchMock
      .mockResolvedValueOnce(page([row("first")], 2))
      .mockRejectedValueOnce(failure);
    await expect(keyClient().listActions("u1", "gmail")).rejects.toBe(failure);
  });

  it("propagates malformed JSON from a later page", async () => {
    fetchMock
      .mockResolvedValueOnce(page([row("first")], 2))
      .mockResolvedValueOnce(new Response("{broken"));
    await expect(keyClient().listActions("u1", "gmail")).rejects.toBeInstanceOf(
      SyntaxError,
    );
  });

  it("keeps existing first-page refusal behavior", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("unavailable", { status: 503 }),
    );
    await expect(keyClient().listActions("u1", "gmail")).rejects.toMatchObject({
      code: "request_failed",
      status: 503,
      message: "One refused the action catalog request (HTTP 503).",
    });
  });

  it("caps the catalog at 20 pages and keeps page order", async () => {
    fetchMock.mockImplementation(async (url) => {
      const number = Number(new URL(String(url)).searchParams.get("page"));
      return page([row(`action-${number}`)], 25);
    });
    const actions = await keyClient().listActions("u1", "gmail");
    expect(actions.map((action) => action._id)).toEqual(
      Array.from({ length: 20 }, (_, index) => `action-${index + 1}`),
    );
    expect(fetchMock).toHaveBeenCalledTimes(20);
  });

  it("propagates a typed refresh failure from a later page and clears only that user's tokens", async () => {
    const tokens = new Map<string, OneConnectTokens>([
      [
        "u1",
        {
          accessToken: "old",
          refreshToken: "refresh",
          expiresAt: Date.now() + 86400000,
        },
      ],
      [
        "u2",
        {
          accessToken: "other",
          refreshToken: "other-refresh",
          expiresAt: Date.now() + 86400000,
        },
      ],
    ]);
    const tokenStore: OneConnectTokenStore = {
      saveTokens: async (userId, next) => {
        tokens.set(userId, next);
      },
      loadTokens: async (userId) => tokens.get(userId) ?? null,
      clearTokens: async (userId) => {
        tokens.delete(userId);
      },
    };
    fetchMock.mockImplementation(async (url) => {
      const parsed = new URL(String(url));
      if (parsed.pathname === "/oauth/token")
        return new Response(JSON.stringify({ error: "invalid_grant" }), {
          status: 400,
        });
      if (parsed.searchParams.get("page") === "1")
        return page([row("first")], 3);
      return new Response(
        JSON.stringify({
          correlationId: "refused-token",
          type: "oauth_middleware_error",
          message: "Authentication required",
          status: 401,
        }),
        { status: 401 },
      );
    });
    const error = await createOneConnect({ ...api, tokenStore })
      .listActions("u1", "gmail")
      .catch((caught) => caught);
    expect(error).toBeInstanceOf(OneConnectError);
    expect(error).toMatchObject({ code: "refresh_failed", status: 400 });
    expect(tokens.has("u1")).toBe(false);
    expect(tokens.has("u2")).toBe(true);
    expect(
      paths(fetchMock).filter((url) => url.pathname === "/oauth/token"),
    ).toHaveLength(1);
  });
});

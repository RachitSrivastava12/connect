/**
 * Types for `@withone/connect/server`: the half of the SDK that runs on
 * the app's server and holds the client secret.
 */

/**
 * How the app holds a user's grant.
 *
 * - `"key"`: the app's connect key plus a permanent id per user. Nothing
 *   expires, so there is nothing to refresh. The default.
 * - `"token"`: an access token and a refresh token per user, which the
 *   SDK keeps fresh.
 */
export type OneConnectMode = "key" | "token";

/** Key mode: who a stored user is to One, and where their grant lives. */
export interface OneConnectUserReference {
  /** One's permanent id for this user, for this app: `cu_…`. */
  connectUserId: string;
  /** The organization the user granted from; absent for their personal
   *  space. */
  organizationId?: string;
  /** The project the user granted from, when it was one. */
  projectId?: string;
}

/**
 * Key mode: where the app keeps the one value the SDK gives it per user.
 * A single string, written when the user connects and the same until
 * they connect again, so one column on the app's user row is enough.
 * `userId` is the app's own id for its user.
 *
 * It is an identifier, not a credential: it does nothing without the
 * app's connect key. No lock is needed, because nothing rotates.
 */
export interface OneConnectUserStore {
  saveUser: (userId: string, reference: string) => Promise<void>;
  loadUser: (userId: string) => Promise<string | null>;
  clearUser: (userId: string) => Promise<void>;
}

/** What the app stores per user after the exchange. */
export interface OneConnectTokens {
  accessToken: string;
  refreshToken: string;
  /** Epoch milliseconds when the access token expires. */
  expiresAt: number;
}

/**
 * Where the app keeps each user's tokens: its database, a cache, an
 * encrypted cookie. The SDK never sees a token outside these calls.
 * `userId` is the app's own id for its user.
 */
export interface OneConnectTokenStore {
  saveTokens: (userId: string, tokens: OneConnectTokens) => Promise<void>;
  loadTokens: (userId: string) => Promise<OneConnectTokens | null>;
  /**
   * Deletes the user's tokens.
   *
   * `failed` is set when the SDK clears because One declared that pair
   * dead. Delete only when the stored refresh token is still
   * `failed.refreshToken`: a newer pair saved in the meantime (a
   * reconnect, another server's refresh) must survive. `failed` is
   * undefined for `disconnect`, which always deletes.
   */
  clearTokens: (userId: string, failed?: OneConnectTokens) => Promise<void>;
  /**
   * Runs `run` while holding a lock on this user that every server and
   * worker of the app shares: a Postgres advisory lock, a Redis lock, a
   * row lock. The SDK loads, refreshes and saves the user's tokens
   * inside it.
   *
   * Required when the app runs more than one process (serverless,
   * several instances, a background worker). One rotates the refresh
   * token on every use and treats a second use of the old one as theft,
   * revoking the whole grant, so two processes refreshing the same user
   * at once disconnect that user. Without a lock the SDK can only stop
   * that inside a single process.
   *
   * Hold it for at least 60 seconds before any timeout: it spans one
   * call to One's token endpoint.
   */
  withLock?: <T>(userId: string, run: () => Promise<T>) => Promise<T>;
}

/**
 * A short-lived bearer for One's remote MCP server, acting for one user
 * within their grant. Hand `accessToken` and `url` to the agent's MCP
 * client on the server; never send them to a browser or a log.
 */
export interface OneConnectMcpToken {
  /** Send as `Authorization: Bearer <accessToken>`. */
  accessToken: string;
  /** Epoch milliseconds when the token stops working. */
  expiresAt: number;
  /** The MCP endpoint the token works at, e.g. https://mcp.withone.ai/mcp. */
  url: string;
}

export interface GetMcpTokenOptions {
  /** Skip the bearer kept from an earlier call and mint a new one. Pass
   *  it after One's MCP server answered `401` to the kept one: it was
   *  revoked, or it ran out. */
  fresh?: boolean;
}

export interface RefreshIfExpiringOptions {
  /** Refresh when the access token or the refresh token expires within
   *  this many milliseconds. One minute when omitted. A refresh token
   *  that has already run out cannot be refreshed: the pair is returned
   *  as it is while its access token still works. */
  withinMs?: number;
}

/** What every app configures, whichever mode it uses. */
export interface OneConnectBaseConfig {
  /** The app's client id from the dashboard. */
  clientId: string;
  /** The app's client secret. Server only. */
  clientSecret: string;
  /** Exactly the callback URL registered on the app, character for
   *  character, for example "https://yourapp.com/api/one/callback". */
  redirectUri: string;
  /** The ask (permission set) to open the consent card on. Omit to ask
   *  for everything the user has connected. */
  permissionSet?: string;
  /** One's API origin. Production when omitted. */
  oneApiUrl?: string;
  /** One's MCP server origin, for `getMcpToken`. Production when
   *  omitted. */
  oneMcpUrl?: string;
  /** Where the callback sends the browser afterwards. "/" when omitted;
   *  the outcome is appended as `?one_connect=…`. */
  returnTo?: string;
  /** OAuth scopes. When omitted: `user:profile:read` (who connected) and
   *  the connections scopes of all three tenancy tiers, so the user may
   *  grant from any space. */
  scopes?: string[];
}

/**
 * Key mode, the default: pass the app's connect key and a place to keep
 * one value per user.
 */
export interface OneConnectKeyConfig extends OneConnectBaseConfig {
  mode?: "key";
  /** The app's connect key, minted on the app's page in the dashboard.
   *  Server only. Connect keys work in Production. */
  connectKey: string;
  userStore: OneConnectUserStore;
  tokenStore?: never;
}

/**
 * Token mode: pass a token store and the SDK keeps each user's tokens
 * fresh.
 */
export interface OneConnectTokenConfig extends OneConnectBaseConfig {
  mode?: "token";
  tokenStore: OneConnectTokenStore;
  connectKey?: never;
  userStore?: never;
}

/**
 * The mode is whichever credential is configured: a `connectKey` is key
 * mode, a `tokenStore` alone is token mode. Set `mode` to say so
 * explicitly.
 */
export type OneConnectServerConfig =
  OneConnectKeyConfig | OneConnectTokenConfig;

/** The transaction cookie the authorize leg sets and the callback reads. */
export interface OneConnectCookie {
  name: string;
  value: string;
  options: {
    httpOnly: true;
    secure: boolean;
    sameSite: "lax";
    maxAge: number;
    path: string;
  };
}

export interface StartAuthorizationInput {
  /** Pre-fills the sign-in email on One's page. Never locks it. */
  loginHint?: string;
  /** Where this one flow returns to: a path on your app ("/chat/42").
   *  Kept in the flow's cookie, never sent to One. Anything that is not
   *  a plain path is ignored and the configured `returnTo` applies. */
  returnTo?: string;
}

export interface StartAuthorizationResult {
  /** Send the browser here with a 302. */
  redirectUrl: string;
  /** Set this cookie on the same response. */
  cookie: OneConnectCookie;
}

export interface CompleteAuthorizationInput {
  /** The app's user the grant belongs to. */
  userId: string;
  /** The full callback URL One redirected to, with its query string. */
  url: string;
  /** Reads a cookie by name from the incoming request. */
  getCookie: (name: string) => string | undefined;
}

import type { ConnectFailureCode } from "../types";
export type { ConnectFailureCode };

export type AuthorizationOutcome = "connected" | "declined" | "failed";

export interface CompleteAuthorizationResult {
  outcome: AuthorizationOutcome;
  /** Why it failed, as the code the browser receives. Only the code goes
   *  on the return URL; the browser shows fixed text for it. */
  code?: ConnectFailureCode;
  /** What happened, for your logs. Never put it in front of the user. */
  message?: string;
  /** Send the browser here with a 302; it carries `?one_connect=…`. */
  redirectUrl: string;
  /** Delete this cookie on the same response, when one was involved. */
  clearCookieName?: string;
}

/** One connection the grant reaches, with the access it confers. */
export interface ReachableConnection {
  key: string;
  platform: string;
  name?: string;
  title?: string;
  image?: string;
  access: ConnectionAccess;
}

/** What an action does to the user's data. A grant judges every action by
 *  this, never by its HTTP method: a search sent as a POST is a `read`, and
 *  a GET that changes something is a `write`. */
export type ActionAccessLevel = "read" | "write" | "delete";

export type ConnectionAccess =
  | { policy: "full" }
  | {
      policy: "methods";
      /** The levels named by their HTTP verbs: GET reads, POST, PUT and
       *  PATCH write, DELETE deletes. */
      methods: string[];
      /** The levels `methods` stand for: an action runs when its own
       *  `access` is one of them, whatever method it sends. */
      access?: ActionAccessLevel[];
    }
  | {
      policy: "actions";
      actions: {
        actionId: string;
        title: string;
        method: string;
        access?: ActionAccessLevel;
      }[];
    };

/** One catalog action for a platform. */
export interface PlatformAction {
  _id: string;
  title: string;
  /** The HTTP verb the request goes out with. A grant does not judge by it;
   *  `access` is what decides. */
  method: string;
  path: string;
  /** What the action does to the user's data, as a grant judges it. */
  access?: ActionAccessLevel;
  /** One's tags for the action. "custom" marks an action One itself
   *  serves, which takes the connection key in its body. */
  tags?: string[];
}

export interface ListConnectionsOptions {
  /** Return just this page, 1-based. Omit it (and `limit`) to get every
   *  connection the grant reaches. */
  page?: number;
  /** Connections per page when asking for one page. One caps it at 150;
   *  20 when omitted. */
  limit?: number;
}

export interface SearchActionsOptions {
  /** How many candidates to return. Five when omitted. */
  limit?: number;
  /** What the search ranks for: actions to run now (the default), or
   *  actions to write code and flows against. */
  mode?: "execute" | "knowledge";
}

/**
 * Everything One knows about one action: the guide a caller reads before
 * running it (`knowledge`, Markdown), the shape of its input, and the
 * method and path the SDK runs it with.
 */
export interface ActionKnowledge extends PlatformAction {
  tags: string[];
  /** The action's documentation: what it does, every field it takes,
   *  what it answers. Markdown. */
  knowledge: string;
  /** The input and output shape, when One has one. */
  ioSchema?: unknown;
  /** The platform the action belongs to. */
  platform?: string;
}

export type ActionBodyEncoding = "json" | "form" | "multipart";

export interface RunActionInput {
  /** From `listConnections`. */
  connectionKey: string;
  /** From `searchActions`, `listActions` or `getActionKnowledge`. */
  actionId: string;
  /** The action's method. Looked up from `actionId` when omitted. */
  method?: string;
  /** The action's path, appended to /v1/passthrough. Looked up from
   *  `actionId` when omitted. */
  path?: string;
  /** Values for the path's `{{placeholders}}`, such as `{ calendarId: "primary" }`. */
  pathParams?: Record<string, string | number | boolean>;
  body?: unknown;
  query?: Record<string, string | string[]>;
  /** Extra request headers an action's knowledge asks for, such as a
   *  provider's version header. */
  headers?: Record<string, string>;
  /** How `body` is sent. JSON when omitted; "form" for providers that
   *  take `application/x-www-form-urlencoded` (nested fields in bracket
   *  notation); "multipart" for file-style uploads. */
  encoding?: ActionBodyEncoding;
}

/**
 * Why One itself turned a call down, when it did. A provider's own error
 * (Gmail's 404, Stripe's 400) is not One's refusal and reads `null`.
 *
 * - `grant`: the call is outside what the user granted (403). Do not retry.
 * - `plan_limit`: your One plan is at its monthly limit (402, "Please try
 *   again later or upgrade your plan"). The limit is counted across all of
 *   your app's users, so it is not about the grant or this user. Stop
 *   calling rather than retrying: an upgrade or the next billing period
 *   lifts it.
 * - `rate_limit`: too many calls (429). Wait and retry later.
 * - `one_error`: any other error from One (for example a 5xx). Retry with
 *   a backoff.
 */
export type OneRefusal = "grant" | "plan_limit" | "rate_limit" | "one_error";

/**
 * One's rate limit for the user a call was made for, as One reported it on
 * that call. The app owner's plan sets the size; each of the app's users
 * has a bucket of their own. Any value One didn't send is `null`.
 */
export interface RateLimit {
  /** Calls this user may make a minute. `null` when nothing limits them. */
  limit: number | null;
  /** Calls left in the current minute. `null` when nothing limits them. */
  remaining: number | null;
  /** Seconds until the minute resets. */
  resetsIn: number | null;
  /** Seconds to wait before trying again. Set on a 429 only. */
  retryAfter: number | null;
}

export interface RunActionResult {
  status: number;
  ok: boolean;
  /** True only when One refused the call because it is outside the grant
   *  (a 403). The provider was never called. Do not retry. The same in
   *  key mode and token mode. One's other refusals (plan limit, rate
   *  limit, its own errors) are not about the grant: see `refusal`. */
  blockedByGrant: boolean;
  /** Why One turned the call down, or `null` when it didn't (the call
   *  succeeded, or the provider answered with its own error). */
  refusal: OneRefusal | null;
  /** One's rate limit for this user after the call, or `null` when One
   *  sent none of its rate-limit headers. The rate limit is per user. A
   *  `refusal` of `"plan_limit"` (402) is not: it means your One plan is
   *  at its monthly limit, counted across all of your app's users. Stop
   *  calling rather than retrying. */
  rateLimit: RateLimit | null;
  data: unknown;
}

/**
 * - `not_connected`: nothing is stored for this user.
 * - `reconnect_required` (key mode): the user's grant is gone. They revoked
 *   it, or left the space they granted from. What the app stored is kept;
 *   ask the user to connect again.
 * - `refresh_failed` (token mode): One declared the grant dead (revoked,
 *   expired or reused). The tokens were cleared; ask the user to connect
 *   again.
 * - `app_paused` (key mode): the app is paused in the One dashboard. Its
 *   owner resumes it there; users need not connect again.
 * - `invalid_key`: One did not accept the app's own credential. Key mode:
 *   the connect key is wrong, was deleted, or its app was deleted. Token
 *   mode: the client secret is wrong or was regenerated, or the app is
 *   paused or deleted. Nothing stored was changed.
 * - `request_failed`: One answered with an error or could not be
 *   reached. Nothing stored was changed, so retry later.
 */
export type OneConnectErrorCode =
  | "not_connected"
  | "reconnect_required"
  | "refresh_failed"
  | "app_paused"
  | "invalid_key"
  | "request_failed";

export class OneConnectError extends Error {
  readonly code: OneConnectErrorCode;
  readonly status?: number;

  constructor(code: OneConnectErrorCode, message: string, status?: number) {
    super(message);
    this.name = "OneConnectError";
    this.code = code;
    this.status = status;
  }
}

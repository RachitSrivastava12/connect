/**
 * How One words a refusal of the credential itself, rather than of the
 * call it carried, and what the SDK tells the app for each.
 *
 * One answers a credential it will not accept with its JSON error body:
 *
 *   { "type": "secret_middleware_error", "key": "secret_middleware_error",
 *     "status": 403, "message": "…", "correlationId": "…" }
 *
 * Every refusal of a connect key shares that `type`, so the `message`
 * tells them apart. The texts below are One's own, word for word; the
 * contract test pins them. Older One APIs answered with the bare status
 * line ("403 Forbidden") instead, which is still read.
 */

/** One's type for a refused connect key (key mode). */
export const KEY_REFUSAL_TYPE = "secret_middleware_error";
/** One's types for a refused access token (token mode). */
export const TOKEN_REFUSAL_TYPES: readonly string[] = [
  "oauth_middleware_error",
  "session_error",
];

/** One's words, exactly as it sends them. */
export const ONE_SAYS = {
  /** 403: no live grant joins the app to this user. One gives the same
   *  answer for a revoked grant and for one that never existed. */
  grantNotFound:
    "No live grant connects this application to that user. Ask the user to connect again.",
  /** 403: the user left the organization or project they granted from. */
  tenantLeft:
    "That user no longer belongs to an organization or project their grant names.",
  /** 403: the app is paused (deactivated) in the One dashboard. */
  appDeactivated: "This application has been deactivated.",
  /** 403: a key that is not a connect key was sent as one. */
  notAConnectKey:
    "This key cannot act for a connected user. Use the key issued for the connect flow.",
} as const;

export const RECONNECT_REQUIRED_MESSAGE =
  "This user's grant is gone: they revoked it, or left the space they granted from. Ask them to connect again.";
export const APP_PAUSED_MESSAGE =
  "This app is paused in the One dashboard. Resume it there. Users don't need to connect again.";
export const INVALID_KEY_MESSAGE =
  "One didn't accept the connect key: it's wrong, it was deleted, or its app was deleted. Make a new key on the app's page in the One dashboard and update ONE_CONNECT_KEY.";
/** Token mode's `invalid_key`: the refresh named a client One refused. */
export const INVALID_CLIENT_MESSAGE =
  "One didn't accept the app's client id and secret: the secret is wrong or was regenerated, or the app is paused or deleted. Check the app in the One dashboard. The tokens were kept.";
/** The bare 403 of older One APIs, which did not say which it was. */
export const LEGACY_RECONNECT_MESSAGE =
  "One will not act for this user: their consent was revoked, or the app is deactivated. Ask the user to connect again. If every user fails, check that the connect key is for this environment and that the app is active.";

export interface OneErrorBody {
  type: string;
  status?: number;
  message: string;
}

/** One's own JSON error body, or null for anything else: a provider's
 *  answer, a bare status line, a proxy page. */
export function oneErrorBody(body: string): OneErrorBody | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const { type, status, message, correlationId } = parsed as Record<
    string,
    unknown
  >;
  if (typeof correlationId !== "string" || typeof type !== "string")
    return null;
  return {
    type,
    status: typeof status === "number" ? status : undefined,
    message: typeof message === "string" ? message : "",
  };
}

/** The bare status line older One APIs answered a credential with. */
export const isBareRefusal = (
  status: number,
  body: string,
  reason: string,
): boolean => body.trim() === `${status} ${reason}`;

/** One refusing a call it will not let through: the bare `403 Forbidden`
 *  and nothing else. A provider's own 403 carries its own body. */
export const isBareForbidden = (status: number, body: string): boolean =>
  status === 403 && isBareRefusal(status, body, "Forbidden");

/** One refusing a token-mode access token: its JSON refusal, or the bare
 *  `401 Unauthorized` of older APIs. A provider's 401 is neither. */
export function isTokenRefusal(status: number, body: string): boolean {
  if (status !== 401) return false;
  if (isBareRefusal(status, body, "Unauthorized")) return true;
  const one = oneErrorBody(body);
  return one !== null && TOKEN_REFUSAL_TYPES.includes(one.type);
}

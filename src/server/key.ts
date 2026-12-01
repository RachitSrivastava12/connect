/**
 * Key mode: the app holds one connect key, and one permanent id per
 * user. Both go on every call; One reads the user's consent live each
 * time. Nothing expires, so there is nothing to refresh, rotate or lock.
 *
 *   X-One-Secret:           the app's connect key
 *   X-One-Connect-User-Id:  cu_… for the user being acted for
 *
 * The id comes from the one code exchange the callback makes. It is the
 * same for a user for the life of the app, through revocation and
 * re-consent, so it is saved once and never deleted by the SDK.
 */
import type { Credential, TokenResponse } from "./credential";
import { tenancyHeaders } from "./oauth";
import {
  APP_PAUSED_MESSAGE,
  INVALID_KEY_MESSAGE,
  KEY_REFUSAL_TYPE,
  LEGACY_RECONNECT_MESSAGE,
  ONE_SAYS,
  RECONNECT_REQUIRED_MESSAGE,
  isBareRefusal,
  oneErrorBody,
} from "./refusal";
import {
  OneConnectError,
  type OneConnectUserReference,
  type OneConnectUserStore,
} from "./types";

/** `cu_` and a hex HMAC-SHA256, as One derives it. */
const CONNECT_USER_ID = /^cu_[0-9a-f]{64}$/;
const ORGANIZATION = "org=";
const PROJECT = "project=";
const SEPARATOR = ";";

export const SECRET_HEADER = "X-One-Secret";
export const CONNECT_USER_HEADER = "X-One-Connect-User-Id";
const ORGANIZATION_HEADER = "X-One-Organization-Id";
const PROJECT_HEADER = "X-One-Project-Id";

/**
 * The one value an app stores per user, as a string for one column:
 * `cu_…`, then the space the user granted from when it is not their
 * personal one (`cu_…;org=<id>;project=<id>`).
 *
 * The space travels with the id so every call names it. A call that names
 * none acts in the space the grant covers when it covers exactly one, so
 * a bare id reaches the space the user granted from; naming it keeps the
 * call there whatever the grant covers. In token mode the access token
 * names the space on every call; here there is no token after the
 * exchange, so it is kept.
 */
export function encodeUserReference(reference: OneConnectUserReference): string {
  const parts = [reference.connectUserId];
  if (reference.organizationId) parts.push(`${ORGANIZATION}${reference.organizationId}`);
  if (reference.projectId) parts.push(`${PROJECT}${reference.projectId}`);
  return parts.join(SEPARATOR);
}

/** Reads a stored value back. Null when it is not one this SDK wrote. */
export function parseUserReference(value: string): OneConnectUserReference | null {
  const [connectUserId, ...rest] = value.trim().split(SEPARATOR);
  if (!CONNECT_USER_ID.test(connectUserId)) return null;
  const reference: OneConnectUserReference = { connectUserId };
  for (const part of rest) {
    if (part.startsWith(ORGANIZATION)) reference.organizationId = part.slice(ORGANIZATION.length);
    else if (part.startsWith(PROJECT)) reference.projectId = part.slice(PROJECT.length);
  }
  return reference;
}

/**
 * One's refusal of the connect key or the user it names, as the error the
 * app handles; null when the answer is about the call instead.
 */
export function keyRefusal(status: number, body: string): OneConnectError | null {
  const one = oneErrorBody(body);
  if (one?.type === KEY_REFUSAL_TYPE) {
    // The key itself, or a connect user id One cannot read.
    if (status === 401)
      return new OneConnectError("invalid_key", INVALID_KEY_MESSAGE, status);
    if (status === 403) {
      switch (one.message) {
        case ONE_SAYS.grantNotFound:
        case ONE_SAYS.tenantLeft:
          return new OneConnectError(
            "reconnect_required",
            RECONNECT_REQUIRED_MESSAGE,
            status,
          );
        case ONE_SAYS.appDeactivated:
          return new OneConnectError("app_paused", APP_PAUSED_MESSAGE, status);
        case ONE_SAYS.notAConnectKey:
          return new OneConnectError("invalid_key", INVALID_KEY_MESSAGE, status);
      }
    }
    return null;
  }
  // Older One APIs: the bare status line. A 403 then meant a consent that
  // is gone, an app that is deactivated, or a call outside the grant; the
  // caller asks One which before it reports this.
  if (status === 403 && isBareRefusal(status, body, "Forbidden"))
    return new OneConnectError(
      "reconnect_required",
      LEGACY_RECONNECT_MESSAGE,
      status,
    );
  if (status === 401 && isBareRefusal(status, body, "Unauthorized"))
    return new OneConnectError("invalid_key", INVALID_KEY_MESSAGE, status);
  return null;
}

export interface KeyCredential extends Credential {
  getConnectUserId: (userId: string) => Promise<string | null>;
}

export function createKeyCredential(
  connectKey: string,
  userStore: OneConnectUserStore,
): KeyCredential {
  const load = async (userId: string): Promise<OneConnectUserReference | null> => {
    const stored = await userStore.loadUser(userId);
    return stored ? parseUserReference(stored) : null;
  };

  return {
    connected: async (userId, response: TokenResponse) => {
      const connectUserId = response.connect_user_id;
      if (!connectUserId || !CONNECT_USER_ID.test(connectUserId)) {
        throw new OneConnectError(
          "request_failed",
          "One did not return a connect user id for this user, so key mode cannot act for them.",
        );
      }
      // The space the user granted from, read once from the token that
      // named it. The token itself is not kept.
      const space = tenancyHeaders(response.access_token);
      await userStore.saveUser(
        userId,
        encodeUserReference({
          connectUserId,
          organizationId: space[ORGANIZATION_HEADER],
          projectId: space[PROJECT_HEADER],
        }),
      );
    },

    headers: async (userId) => {
      const reference = await load(userId);
      if (!reference)
        throw new OneConnectError("not_connected", "This user is not connected.");
      const headers: Record<string, string> = {
        [SECRET_HEADER]: connectKey,
        [CONNECT_USER_HEADER]: reference.connectUserId,
      };
      if (reference.organizationId) headers[ORGANIZATION_HEADER] = reference.organizationId;
      if (reference.projectId) headers[PROJECT_HEADER] = reference.projectId;
      return headers;
    },

    isConnected: async (userId) => (await load(userId)) !== null,
    disconnect: (userId) => userStore.clearUser(userId),

    // The saved id is kept whatever One says: it is the same id after a
    // reconnect.
    refusal: keyRefusal,

    getConnectUserId: async (userId) => (await load(userId))?.connectUserId ?? null,
  };
}

# Changelog

Every release of `@withone/connect`. From 1.0, the package follows semantic versioning: a breaking change ships only in a major version. Before 1.0, a minor version could remove APIs an earlier minor had deprecated.

## Unreleased

### Fixed
- **Incomplete action catalogs on page failures.** `listActions` now fails when a later page is refused, unreachable, or malformed, rather than returning the pages it managed to load. Later-page refusals use the same error classification as the first page, including token refresh failures after a revoked grant.

## 1.1.0 · 2026-12-01

### New
- **`app_paused`.** A call for a paused app now throws `app_paused` (`403`), in key mode and from `getMcpToken`. It used to throw `reconnect_required`, which sent every user through a reconnect that could not help: the app's owner resumes it in the One dashboard, and users need not connect again.
- **`invalid_key`.** A connect key One does not accept (wrong, deleted, or its app deleted) now throws `invalid_key` (`401`) instead of `request_failed`, from every call and from `getMcpToken`. The message says to make a new key on the app's page. In token mode, a refresh One refuses with `invalid_client` (a wrong or regenerated client secret, or a paused or deleted app) throws `invalid_key` too, and keeps the tokens.

### Fixed
- **A revoke reads as a revoke again.** One now answers a revoked grant with a JSON body (`No live grant connects this application to that user.`) where it used to send a bare `403 Forbidden`. The SDK only read the bare line, so a revoke came back as `request_failed` from `listConnections`, the catalog and `getActionKnowledge`, and `runAction` with `method` and `path` returned it as `blockedByGrant: true`, `refusal: "grant"`, as if the user had declined that one action. Every call now throws `reconnect_required`. A user who left the space they granted from reads the same. The bare `403` of older One APIs is still read.
- **A refusal of the credential is never "the grant".** `runAction` no longer labels One's refusal of the key or token `refusal: "grant"`; only a call outside the grant (One's bare `403 Forbidden`) is.
- **Token mode finds a revoke on the first failing call.** When One refuses the access token, the client refreshes the pair once and sends the call again. A revoked grant then throws `refresh_failed` (and clears the tokens) on that call, instead of each call failing with `401` until the token expired. `oneConnect.fetch` is unchanged and does not retry.

### Docs
- The bundled skill's error table adds `app_paused` and `invalid_key`, and its mode table says what a revoke and a pause throw in each mode.
- The skill says a bare `cu_…` id reaches the space the user granted from (it said the personal space), and to name the config `one.connect.mts` when `package.json` says `"type": "commonjs"`.

## 1.0.1 · 2026-11-27

### Docs
- **The npm listing.** The package description now matches the repository's, and the keywords grow from four to sixteen: `oauth2`, `authentication`, `ai-agents`, `agent-skills`, `sdk`, `typescript`, `react`, `nextjs`, `vue`, `svelte`, `express` and `one` join `oauth`, `integrations`, `agents` and `withone`. No code change.

## 1.0.0 · 2026-11-27

The first stable release. The API is the one 0.27.2 shipped: nothing is removed or renamed, and an app on 0.27 upgrades without a code change.

### Changed
- **MIT license.** `@withone/connect` is released under the MIT license from this version. The 0.x versions already published stay under GPL-3.0.
- **Semantic versioning.** From 1.0, a breaking change ships only in a major version. A deprecation is marked in the types and listed here before it is removed. The deprecated `connector` option (renamed `openApp`) still works in 1.x.

### Fixed
- **What a `402` means.** The types said a `refusal` of `"plan_limit"` means the user's calls for the month are used up. One counts the monthly limit against the app's plan, across all of its users; what it counts per user is the rate limit (`429`). The comments on `OneRefusal` and `RunActionResult`, the README and the bundled skill now say so: stop calling rather than retrying, and an upgrade or the next billing period lifts it. The SDK's behavior is unchanged.

### Docs
- **A shorter README.** It opens with the agent route (`npx skills add withoneai/connect`, then ask the agent to add One Connect), followed by the five steps by hand, what your users see and what you can build. The full reference lives at [withone.ai/docs/connect](https://withone.ai/docs/connect).
- **The bundled skill.** A new first section covers setup: Node 22, installing and signing in to the One CLI, and the prompt the One dashboard gives for an app that already exists. The less common cases moved to five reference files beside `SKILL.md` (`routes`, `button`, `agent-tools`, `token-mode`, `troubleshooting`). Fixed: custom action names appeared before the step that supplies them, the plain link listed its parts in the wrong order, and the CLI route did not say where the user's stored string comes from.
- **Contacts.** Security reports go to security@withone.ai, as `SECURITY.md` now says. Everything else goes to support@withone.ai.

## 0.27.2 · 2026-11-27

### Fixed
- **A call outside the grant reads the same in token mode.** `runAction` returned `blockedByGrant: false` and `refusal: null` in token mode for a call One refused because it is outside the grant, so the app could not tell it from the provider's own `403`. One answers that call with a bare `403 Forbidden` in both modes. Token mode now asks One whether the user's grant still stands, as key mode does: if it does, the result is `blockedByGrant: true`, `refusal: "grant"`. If One refuses the token there too, the SDK refreshes it, which throws `refresh_failed` (and clears the tokens) when the grant is gone. A provider's own `403` carries a body and is unchanged.

## 0.27.1 · 2026-11-24

### Docs
- **Your agent on the One CLI.** The README and the bundled skill show how an app's own agent runs the One CLI (2.18.0 or later) as a connected user, in key mode: `ONE_SECRET` set to the connect key and `ONE_CONNECT_USER_ID` to the string the `userStore` saved, with a folder per user in `ONE_HOME`. `list` and `actions find` show only what the grant reaches, and `actions execute` refuses the rest. The process holds the connect key, so the model gets a tool that runs only `whoami`, `list` and `actions` commands, never a shell holding the key or `one flow`, whose bash and code steps run on the server; an agent that needs a raw shell should use One's MCP server.

## 0.27.0 · 2026-11-20

### New
- **Each action's level.** `searchActions`, `listActions` and `getActionKnowledge` now return `access`: `read`, `write` or `delete`, the level One judges the action by. One sends it; the SDK used to drop it. A search sent as a POST is a `read`.
- **Each grant's levels.** `ConnectionAccess` types what One already sends: a `methods` grant carries `access` (the levels its methods stand for), and each action of an `actions` grant carries its own `access`.
- `ActionAccessLevel` is exported from `@withone/connect/server`.

### Docs
- The README and the bundled skill say how a grant decides: by the action's `access`, never its HTTP method. Compare levels, not methods, when planning a call.

## 0.26.0 · 2026-11-20

### Changed
- **Node 22 or later.** `engines` and the supported versions now say Node 22, like the One CLI, and the server builds target it. Node 18 and 20 are past end of life, and the test toolchain no longer runs on 18. CI runs every change on Node 22 and 24. Browsers are unchanged.

## 0.25.1 · 2026-11-20

### Fixed
- **ES module imports work in plain Node.** The ES module builds are now `.mjs` (`dist/server/index.mjs` and so on). They were `.js` in a package without `"type": "module"`, so Node read them as CommonJS: an app that loads the package as an ES module without a bundler (Express with `"type": "module"`, a `.mjs` script) failed with `SyntaxError: Named export … not found` on Node 18, and on Node 22 and 24 printed a `MODULE_TYPELESS_PACKAGE_JSON` warning on every start. Apps built with Next.js, Vite or another bundler, and `require`, are unchanged.
- The build check now imports every entry by name, as an ES module and through `require`, and fails on that warning.

## 0.25.0 · 2026-11-20

### New
- **Your agent on One's MCP server.** `oneConnect.getMcpToken(userId)` returns `{ accessToken, expiresAt, url }`: a bearer for One's remote MCP server (`https://mcp.withone.ai/mcp`) that acts for the user within their grant, minted from the connect key. Hand `url` and `Authorization: Bearer <accessToken>` to your agent's MCP client, on your server. The bearer lasts 15 minutes with no refresh token; the client keeps it per user and mints another a minute before it runs out, one mint at a time per user. After the MCP server answers `401`, `getMcpToken(userId, { fresh: true })` mints a new one. The user revoking, the key being deleted or the app being paused ends a bearer on its next call. Refusals are the usual codes: `reconnect_required` when One will not act for the user, `request_failed` when the key is not accepted or One could not mint. A grant replaced mid-mint is retried once. In token mode it returns the user's own access token, refreshed first when it is about to expire; `fresh: true` refreshes it, and a revoked grant throws `refresh_failed`.
- **`oneMcpUrl`** sets One's MCP server origin, like `oneApiUrl`. Production when omitted.

## 0.24.3 · 2026-11-18

### Docs
- **A Manage button for each app.** `openApp` on an app the user already connected now opens One's list with that app first and expanded: its accounts, its access, and "Connect another … account". The README and the bundled skill show the pattern: group `listConnections` by `platform`, then one button per app with `openApp`. They no longer say such a slug is ignored.

## 0.24.2 · 2026-11-17

### Docs
- **`returnTo` is a path, never a full URL.** The README and the bundled skill now say it outright: pass `/chat/42`, not `http://localhost:3000/chat/42`. A full URL is ignored and the user lands on the server's `returnTo`. The path is joined to the site of your redirect URI, so the same value works on localhost and in production.

## 0.24.1 · 2026-11-17

### Security
- **A malformed request can no longer stop a Node server.** The `@withone/connect/node` handlers answer `400` to a request they cannot read (a broken `Host` or `X-Forwarded-*` header) and `500` when anything later throws. They used to reject, which ends the process on plain `http` and Express 4. A malformed flow cookie, or a `state` this SDK did not make, now reads as an expired attempt.
- **`returnTo` always stays on your app.** A path with a tab or a newline near the start (`/<tab>/other.site`) passed the check and then resolved to another site. The check now resolves the path the way the callback does and keeps it only when it stays on the app.
- **`disconnect` waits for a refresh in flight.** A token refresh running at the same moment could save tokens back after `disconnect` resolved, or replace the pair a reconnect just saved. Store changes for one user now run one after another, with or without `withLock`.
- **Flow cookies are bounded.** A `returnTo` longer than 512 characters is ignored, and a browser keeps at most five unfinished flows; starting another expires the oldest. A crafted page could otherwise fill a user's cookies until the app answered `431`.

## 0.24.0 · 2026-11-13

### New
- **`runAction` returns the rate limit.** Every result now carries `rateLimit: { limit, remaining, resetsIn, retryAfter }`, read from One's `X-RateLimit-*` and `Retry-After` headers: calls a minute for that user (the app owner's plan sets the size; each user has their own bucket), calls left, seconds until the minute resets, and on a `429` seconds to wait. A value One didn't send is `null`, and `rateLimit` is `null` when it sent none, so nothing breaks on a reply without them. "No limit" reads as `null` too.

### Docs
- A `402` (`refusal: "plan_limit"`) means the user's calls for the month are used up: back off for the month instead of retrying.

## 0.23.1 · 2026-11-10

### Fixed
- **White text on brand buttons.** With `accent` and no `accentText`, the button now uses white text unless the colour is too pale for it (yellow, lime, pastels). It used to pick black on mid-tones such as red, orange and blue. The choice is measured with APCA; `accentText` still sets the text yourself.

## 0.23.0 · 2026-11-09

### New
- **`listConnections` returns every connection.** It used to return One's first page, 20 connections. With no options it now reads every page (150 per call) and returns them all; if any page fails, the call throws instead of returning part of the list. Pass `{ limit, page }` to get one page instead: `page` is 1-based, `limit` is 20 when omitted and capped at 150 by One.

## 0.22.1 · 2026-11-09

### Changed
- The app logos on the button are bigger in their chips (16px in the medium chip, was 14px; small 14px, large 19px), so they read at a glance. The chips themselves are the same size.

## 0.22.0 · 2026-11-09

### New
- **Your brand colour as a prop.** `accent="#F4A938"` (attribute `accent` on `<one-connect-button>`) paints the button in your colour, and `accentText` (`accent-text`) sets the text on it. Leave `accentText` out with a hex colour and the button picks dark or white text, whichever reads. `accent` alone switches the button to the `accent` variant; an explicit `variant` still wins. The Connected state keeps the same colours. The props set `--one-connect-accent` and `--one-connect-accent-fg` on the button through the CSSOM, so they work under a strict `style-src` and win over the same variables set on the host, which keep working.

## 0.21.0 · 2026-11-04

### New
- **`openApp` opens one app first.** `openApp: "gmail"` (attribute `open-app` on `<one-connect-button>`) sends the user to that app's connect screen right after sign-in and the space step, then the usual list. It is the new name for `connector`, and the link now carries `#one_open_app=` instead of `#one_connector=`. `connector` and `#one_connector` keep working; One's page reads both. It now also works for an app that asks for everything: One's page looks the app up in its full catalog, where before it opened the list.

### Removed
- The `platforms` prop, its `platforms` attribute and the `ConnectButtonPlatform` / `ConnectButtonPlatformInput` types, deprecated since 0.15. Use `logos`, `ConnectButtonLogo` and `ConnectButtonLogoInput`.

### Docs
- `ONE_PERMISSION_SET` never changes: switching an app between specific apps and everything edits the same permission set, so a server that still sends the ID keeps working.

## 0.20.0 · 2026-11-03

### Changed
- **`ask` says what the app asks for, always.** In `defineConnectApp`, `ask` is now required and is either a map of tools or `"everything"`. `"everything"` is the dashboard's "Everything the user has connected": users see every connection they have at full access, can connect any other app from Popular apps or Browse all, and can narrow any of them. A config without `ask` no longer type-checks: add `ask: "everything"` to keep what leaving it out meant. With the One CLI (2.11.0 or later), `one connect create` can now switch an existing app from a list of tools to everything, and removes `ONE_PERMISSION_SET` from `.env` when it does.
- The deprecated `platforms` prop and `ConnectButtonPlatform*` types now say "removed in 0.21.0".

## 0.19.1 · 2026-10-29

Docs only; no code changes.

- README and skill: a call outside the grant comes back the same in token mode as in key mode, `403` with `blockedByGrant: true` and `refusal: "grant"`. They said `blockedByGrant` stayed `false` in token mode, which stopped being true in 0.17.1.

## 0.19.0 · 2026-10-28

### New
- **The app as code.** `@withone/connect/config` exports `defineConnectApp` and its types, so `one.connect.ts` describes a Connect app: name, logo, redirect URIs, branding, and what it asks for per tool (`read-only`, `read-write`, `full-access`, or `custom` with named actions). The One CLI (2.10.0 or later) turns it into an app with `one connect create`, which you approve in your signed-in browser, and `one connect types` makes tool slugs and action names autocomplete. Types only; nothing in it calls One.

### Changed
- The deprecated `platforms` prop and `ConnectButtonPlatform*` types now say "removed in 0.20.0".

## 0.18.0 · 2026-10-23

### New
- **Who connected.** The default scopes now include `user:profile:read`, so the app can read the connected user's name and email: `oneConnect.fetch(userId, "/users/whoami")` in key mode (`{ user: { id, name, email }, organization, project }`), `"/users/me"` in token mode. Users who connected with an earlier version did not grant it and get `403` until they connect again. An app that passes its own `scopes` is unchanged.

### Changed
- The deprecated `platforms` prop and `ConnectButtonPlatform*` types now say "removed in 0.19.0".

## 0.17.2 · 2026-10-19

Docs only; no code changes.

- README and skill count 1,000+ platforms (was 900+), and the README 130,000+ actions, matching the live catalog.

## 0.17.1 · 2026-10-13

### Fixed
- **`blockedByGrant` is true only for a grant refusal.** It was true for every error One itself returned, because each one carries a `correlationId`. A plan limit (`402`, "Please try again later or upgrade your plan"), a rate limit (`429`) or a One error (`5xx`) came back as `blockedByGrant: true`, so apps told the user to reconnect and stopped, when they should have waited and retried. Now only a `403` sets it.
- `runAction` also returns `refusal`: `"grant"`, `"plan_limit"`, `"rate_limit"`, `"one_error"`, or `null` when One did not refuse the call (a success, or the provider's own error). README and skill say what to do with each.

## 0.17.0 · 2026-10-07

### New
- **One connector first.** `connector: "gmail"` on `ConnectButton`, `useOneConnect` and `createConnectFlow` (and `#one_connector=gmail` on a plain link) makes One's page open that connector's connect screen as soon as the user is signed in and has chosen a space. The list with everything connected follows as always. Needs One's connect page from 2026-10-07 or later; an older page shows the list.
- **A return path per flow.** `returnTo: "/chat/42"` on the same three sends the user back to that page instead of the server's `returnTo`. The authorize route reads `?one_return_to=` and keeps the path in the flow's cookie; only a path on your app is accepted.
- `startAuthorization({ returnTo })` on the server client, for routes you write yourself.

### Changed
- The deprecated `platforms` prop and the `ConnectButtonPlatform*` types now say "removed in 0.18.0".

## 0.16.1 · 2026-10-06

Docs only; no code changes.

- README and skill explain what `identifyUser` is: your app's own signed-in user, not the email One's page asks for.
- Troubleshooting: a redirect URI that is not registered makes One answer `invalid redirect_uri` before its page; `failed` most often means a wrong or rotated client secret.
- New Supported versions (Node, React, Vue, Svelte, server runtimes, browsers, versioning policy) and Support sections.
- New SECURITY.md and this changelog.

## 0.16.0 · 2026-10-06

### Docs
- **Choose your mode first.** Key mode and token mode are compared side by side, near the top of the README and the skill.
- **Your own button**, in the button section:
  - React: `useOneConnect`
  - any framework: `createConnectFlow`
  - no SDK in the browser: a plain link + the `?one_connect=` return params
- New **Security**, **Troubleshooting** and **API reference** sections. Every public option and method is now documented.
- Permission set is described as the dashboard's **Permission set ID**.
- Live connector-count badge.

### Fixes
- **Node adapter (`@withone/connect/node`):** concurrent `/authorize` requests could pre-fill one user's email on another user's One sign-in page when `loginHintFor` was set. Each request now keeps its own context.

### New
- `onComplete({ userId, result })` on `createOneConnectRoutes` and `createOneConnectHandlers`: log why a connection failed. The browser only ever gets a code.

### Breaking (deprecated since 0.12)
- Removed the root-entry aliases `useOneConnect`, `OneConnectOptions` and `OneConnectHandle`. Use `createConnectFlow` / `OneConnectFlowOptions` / `OneConnectFlow`. `useOneConnect` from `@withone/connect/react` is unchanged.

## 0.15.0 · 2026-10-01

### The button's props, trimmed

- **`logos` replaces `platforms`.** The list only ever drew logos on the button; the old name read as if it chose which tools One asks for. What One asks for comes from your app's permission set. `platforms` still works in this release, marked deprecated, and is removed in the next minor. The types `ConnectButtonLogoInput` and `ConnectButtonLogo` replace the `…Platform…` names, which remain as deprecated aliases.
- **`accentColor` is removed.** The accent variant takes its colours from two CSS variables on the host, which already existed: `--one-connect-accent` (the fill) and `--one-connect-accent-fg` (the text). One way to style it, not two.
- **`appTheme` is removed.** It was deprecated in 0.12; use `connectTheme`.

The same applies to Vue, Svelte and `<one-connect-button>` (`logos` attribute; `app-theme` and `accent-color` are no longer read).

### Upgrading

```diff
- <ConnectButton platforms={["gmail"]} variant="accent" accentColor="#1B2A5C" appTheme="dark" />
+ <ConnectButton logos={["gmail"]} variant="accent" connectTheme="dark" style={{ "--one-connect-accent": "#1B2A5C", "--one-connect-accent-fg": "#fff" }} />
```

Removing `accentColor` and `appTheme` is the breaking change behind the minor bump. If your coding agent installed the skill, refresh it with `npx skills add withoneai/connect`.

## 0.14.0 · 2026-10-01

### Actions: find, read, run, the way the One CLI does

Works the same in key mode and token mode.

- **`searchActions(userId, platform, query, { limit, mode })`**: the actions that fit a request in words, best first, five by default. `listActions` still lists a whole catalog.
- **`getActionKnowledge(userId, actionId)`**: the action's guide (Markdown), its input schema, method, path and tags. Read it before running an action for the first time. Cached per client.
- **`runAction` finishes the request for you.** Pass `actionId` and the input; the method and path come from the action, `{{placeholders}}` are filled from `pathParams`, an action One serves itself gets the connection key in its body, and the body goes as `json`, `form` (bracket notation) or `multipart` per `encoding`. Extra `headers` are carried. Calls that pass `method` and `path` keep working unchanged.

```ts
const [action] = await oneConnect.searchActions(userId, "stripe", "list invoice items");
const guide = await oneConnect.getActionKnowledge(userId, action._id);
const reply = await oneConnect.runAction(userId, { connectionKey, actionId: action._id, body: { limit: 10 } });
```

Also exported: `fillPath`, `formEncode`. New types: `ActionKnowledge`, `SearchActionsOptions`, `ActionBodyEncoding`.

### Known limit

In key mode, `searchActions` is refused by One today (a `request_failed` error with status 403 that says so): One's action search does not yet accept the connect key. `getActionKnowledge` and `runAction` work in both modes. Token mode can search now.

### Upgrading

No breaking changes. If your coding agent installed the skill, refresh it with `npx skills add withoneai/connect`.

## 0.13.2 · 2026-10-01

### Docs

No code change.

- **Key mode is the default.** Your server holds one connect key for the app and saves one id per user; nothing expires and nothing is refreshed. One's action catalog now accepts the connect key, so `listActions` works in key mode.

  ```ts
  createOneConnect({ clientId, clientSecret, redirectUri, connectKey, userStore });
  ```

- **Token mode** remains fully supported, as the alternative: the token store, `withLock`, the daily `refreshIfExpiring` job.

### Upgrading

Nothing changes in the code. If your coding agent installed the skill, refresh it with `npx skills add withoneai/connect`.

## 0.13.1 · 2026-09-30

### Docs

No code change.

- The README and the bundled agent skill (`skills/one-connect`) now lead with **token mode**: your server stores each user's tokens.
- **Keeping users connected** is its own step. The package refreshes a token before a call when it is about to expire. Your app runs a daily job for users who have not called in a while:

  ```ts
  await oneConnect.refreshIfExpiring(userId, { withinMs: 3 * 24 * 3_600_000 });
  ```

- **Key mode** has its own short section, with its two limits today: `listActions` does not work in it yet, and it works in Production only.

### Upgrading

Nothing changes in the code. If your coding agent installed the skill, refresh it with `npx skills add withoneai/connect`.

## 0.13.0 · 2026-09-30

### Key mode

Your server can now hold a user's grant with one **connect key** for the app and one permanent id per user. Nothing expires and nothing is refreshed.

```ts
createOneConnect({
  clientId, clientSecret, redirectUri,
  connectKey: process.env.ONE_CONNECT_KEY!,
  userStore: { saveUser, loadUser, clearUser },
});
```

- Create the connect key on your app's page in the dashboard: **Credentials → Connect key**. It is shown once.
- `userStore` saves one short string per user. One column on your user row is enough.
- When a user revokes access, the next call throws `reconnect_required`. Ask them to connect again.
- The button, the two routes and every call are the same as before.

Key mode is the default for new integrations. The README has a "Choose a mode" section with the code for each.

### Token mode

Unchanged, and still fully supported. An app that passes a `tokenStore` keeps running in token mode with no code change.

- Fixed: with a Token lifetime longer than 30 days, a user was asked to reconnect when the refresh token ran out although the access token still worked. The pair is now kept while the access token works.
- Run `refreshIfExpiring(userId, { withinMs: 3 * 24 * 3_600_000 })` once a day to keep idle users connected.

### Upgrading

```bash
npm install @withone/connect@0.13.0
```

Nothing to change for existing apps. If your coding agent installed the skill, refresh it with `npx skills add withoneai/connect`.

## 0.12.2 · 2026-09-29

### Docs

- The README and the bundled agent skill (`skills/one-connect`) are rewritten to cover only what you do to integrate Connect: create the app, add the button, add the two routes, call One, and store the tokens.

### Upgrading

Nothing changes in the code. If your coding agent installed the skill, refresh it with `npx skills add withoneai/connect`.

## 0.12.1 · 2026-09-29

### Fixed

- `<one-connect-button>` in a server-rendered React page caused a hydration mismatch warning. The element upgrades before React hydrates, and it wrote `data-variant` and a `style` attribute onto itself. The button now never writes to its host. Accent colours are custom properties on the button inside the shadow root, and the host's layout rules read the element's own `variant` and `full-width` attributes.
- `fullWidth` and the block card did not fill a flex container. The React and Vue components wrapped the button in a `<div>` that shrank to its content. They now render the host themselves, as `<span class="one-connect" data-variant data-full-width>`, so the server and client HTML agree and the host is the flex item. React's `className` and `style` now apply to that host. `mountConnectButton` sets the same attributes on the span it creates.

### Added

- `renderConnectButton(host, props)`, for wrappers that render their own host element.

### Upgrading

Nothing is required. If you styled the old wrapper `<div>` through `className`, those styles now land on the host `<span class="one-connect">`.

## 0.12.0 · 2026-09-29

### Breaking

- `mountConnectButton(el, props)` takes the same flat props as every wrapper. The nested `{ connect: { authorizeUrl, onSuccess, … }, label, … }` shape is gone.
- The handle is `{ update(props), destroy() }`. `setState` is removed; pass `connected` instead.
- No longer exported: `optionsFromProps`, `propsIdentity`, `ConnectButtonCallbacks`, `ConnectButtonOptions`, `normalizePlatform`, `normalizePlatforms`, `parsePlatformsAttribute`. They were plumbing for the wrappers.
- The callback route now returns `?one_connect=error&one_connect_error=declined|expired|failed`. It no longer puts free text on the URL. `onError` receives the SDK's fixed text for the code, and `completeAuthorization().message` is for your logs only.
- "Connected" keeps the button's own colour and shows a tick. It no longer switches to spring green.

### Fixed

- The label rendered at the browser's default 13.33px, weight 400. The `font` shorthand used `inherit` as the family, which is invalid CSS, so the browser dropped the whole declaration. It now renders at 14.5px, weight 500.
- Pressing Back on One's page left the button stuck on "Connecting…" and disabled once the browser restored the page from its back-forward cache. It returns to idle and fires `onCancel`.
- The return was handed to the first button instance only. Under React StrictMode no button ever showed "Connected", and a second button on the page never got `onSuccess`. The outcome is now read once per page load and every button shows it. The callbacks fire once, on the first button still mounted.
- The button lost all styling under a strict Content Security Policy (`style-src 'self'`). It now renders in a shadow root with a constructed stylesheet (`adoptedStyleSheets`) and no style attributes.
- `accentColor` always got black text, which was unreadable on dark brand colours. The text is now black or white, whichever has the higher WCAG contrast.
- Importing `@withone/connect/react` into a Next.js Server Component crashed (`useRef is not a function`). The React bundles now start with `"use client"`.
- The focus ring was 1.65:1 on white. It now uses ink on light pages and lime on dark ones.
- While connecting, the button is busy, not disabled, so it keeps keyboard focus. State changes are announced through a polite live region. The block card is named by its title and described by its sub-line, and forced-colors mode is supported.

### Added

- Props: `connected` (the truth from your server, so the button stays right after a reload), `disabled`, `size` (`sm` · `md` · `lg`), `fullWidth`, `theme="auto"`, `connectTheme`, `onCancel`, and `onError(message, code)`.
- Styling hooks: `--one-connect-font`, `--one-connect-radius`, `::part(button)` and `::part(label)` on `one-connect-button` or `.one-connect`.
- `useOneConnect()` in `@withone/connect/react`, a real hook returning `{ open, status, error }`.
- `createConnectFlow()` and `readConnectReturn()` in the core.
- `handle.update(props)` updates in place and keeps state and focus. React, Vue, Svelte and `<one-connect-button>` now use it instead of remounting.
- The custom element takes `connected`, `disabled`, `size`, `full-width`, `theme="auto"` and `connect-theme`, and dispatches `cancel`. The `error` event's detail is `{ message, code }`.
- Chip names use each brand's own spelling (`hubspot` → HubSpot).

### Deprecated

Each of these still works and will be removed in the next minor:

- `useOneConnect` from `@withone/connect` → `createConnectFlow`
- `appTheme` / `app-theme` → `connectTheme`
- `OneConnectOptions` / `OneConnectHandle` → `OneConnectFlowOptions` / `OneConnectFlow`

### Upgrading

- `mountConnectButton(el, { connect: { authorizeUrl, onSuccess }, label })` becomes `mountConnectButton(el, { authorizeUrl, onSuccess, label })`.
- `handle.setState("connected")` becomes the `connected` prop, or `handle.update({ …props, connected: true })`.
- If you displayed `one_connect_message`, or server text from `onError`, show the `message` argument instead and branch on `code`.
- Pass `connected` from your server. For example: `connected={await oneConnect.isConnected(userId)}`.
- Under a strict CSP, allow `https://assets.withone.ai` in `img-src` for the connector logos.

Code that used only the documented `ConnectButton` props for React, Vue, Svelte or `<one-connect-button>` works unchanged.

## 0.11.0 · 2026-09-29

### Fixed

- Two processes refreshing the same user no longer disconnect them. One rotates the refresh token on every refresh and revokes the whole grant when an old one is spent again; the client only serialised refreshes inside one process. `tokenStore.withLock` now carries that across processes (see Added).
- A failed refresh no longer deletes the tokens unless One says the grant is dead. Only `400 invalid_grant`, or a refresh token whose own `exp` has passed, clears them and throws `refresh_failed`. Network errors, 5xx, 429 and `invalid_client` keep the tokens and throw `request_failed`, so a brief outage no longer forces every user to reconnect.
- A reconnect during a failing refresh no longer wipes the new pair. Before clearing, the client re-reads the store and returns a newer pair when one has landed.
- `refreshTokens` no longer rotates a pair another caller rotated a moment earlier; it returns that pair.

### Added

- `tokenStore.withLock(userId, run)`, optional. Every refresh, and the callback's save, runs under it, and the store is re-read inside it. Required when more than one process can refresh (serverless, several instances, a worker). The README has a Postgres `pg_advisory_xact_lock` version.
- `refreshIfExpiring(userId, { withinMs })` refreshes only when the access token or the refresh token expires within the window. Run it on a schedule to keep access tokens warm, and daily with a window of days so idle users' 30-day refresh tokens renew.
- `clearTokens(userId, failed)` receives the pair that failed, so a store can delete only if that pair is still the stored one. `disconnect` passes no `failed` and always deletes.
- `refreshTokenExpiresAt(refreshToken)` exported from `@withone/connect/server`.
- README §5 "Tokens": lifetimes, schema, the lock, background jobs, the error table, and asking for more tools by editing the permission set.

### Upgrading

Nothing is required: every addition is optional and existing stores keep working. If your app runs more than one process, add `withLock` to your token store.

## 0.10.0 · 2026-09-26

### Breaking

- `moreCount` (and the `more-count` attribute) is removed. The `+N` chip now counts only the platforms passed beyond the first three, so it can never claim a number unrelated to the list beside it: three apps render three logos and no chip, four render three and `+1`, twelve render three and `+9`.

### Fixed

- The block button's "Secured by One" foot drew a placeholder circle next to a hand-typed lowercase "one". It now renders One's real lockup, inlined with every fill set to `currentColor`, so one copy serves the light and dark button and takes the colour the button already sets. Inlined rather than fetched, so the trust mark still draws behind a strict content policy or offline.

### Upgrading

Delete `moreCount` / `more-count` from your button. Nothing else changes.

## 0.9.0 · 2026-09-18

### Server half

- `@withone/connect/server`: `createOneConnect(config)` with a `tokenStore` you own (`saveTokens` / `loadTokens` / `clearTokens`), `startAuthorization`, `completeAuthorization`, `getAccessToken`, `refreshTokens` (single-flight per user), `listConnections`, `listActions`, `runAction` (`blockedByGrant` on grant 403s), `fetch`, `disconnect`.
- `@withone/connect/next`: `createOneConnectRoutes(oneConnect, { identifyUser, loginHintFor?, signInUrl? })` serves `/authorize` and `/callback` from one route file.
- `@withone/connect/node`: `createOneConnectHandlers(oneConnect, …)` returns `{ authorize, callback }` for Express and plain Node.
- `ONE_API_URL` replaces the three endpoint variables.

### Browser half

- `useOneConnect` returns `{ open }`; full-tab redirect, return via `?one_connect=` params.
- `<one-connect-button>` custom element plus React, Vue and Svelte wrappers that share one core copy.
- `platforms` accepts slugs (`"stripe, notion"` or arrays); logos come from `assets.withone.ai`.
- `onClose` / `close()` removed.

### Packaging

- Declarations generated by `tsc`; hand-written `*.d.ts` files removed.
- `scripts/verify-build.js` checks all eight entry points; vitest suites for browser and server.
- Skill `skills/one-connect/SKILL.md` and README rewritten for this API.

## 0.8.3 · 2026-09-03

ConnectButton derives connector logos from platform names when imageUrl is omitted (fallback to first-letter).

## 0.8.2 · 2026-09-02

The +N overflow chip's number is now dark and visible (was white-on-white).

## 0.8.1 · 2026-09-02

Provider chip stack caps at 3 icons + a +N chip, so the ConnectButton stays clean when an app requests many platforms.

## 0.8.0 · 2026-09-01

**Full Changelog**: https://github.com/withoneai/connect/compare/v0.7.1...v0.8.0

## 0.7.1 · 2026-09-01

Redirect-mode return detection now fires onSuccess/onError only (URL still scrubbed) — One's hosted page shows the result screen itself before redirecting, so the arrival overlay double-announced. Modal mode keeps the overlay.

## 0.7.0 · 2026-09-01

`open()` and the ConnectButton now navigate the same tab to One's hosted connect page by default — first-party cookies, so the flow works in every browser (Safari/Firefox/incognito included). The SDK detects the return (`?one_connect=…`) on the next load, scrubs the URL, fires callbacks and paints the result card. `mode: "modal"` keeps the legacy in-page iframe.

## 0.6.2 · 2026-08-31

Result overlay padding now matches event-link-frontend's success screen (20px horizontal, was 48px) — the Close button and copy span the card the same way authkit's do.

## 0.6.1 · 2026-08-31

The result overlay (Access granted / Connection failed) now survives the trigger button unmounting — hosts that conditionally render the button on connect state no longer wipe the confirmation a few hundred ms after it appears.

## 0.6.0 · 2026-08-31

Errors now render in the SDK's own overlay (red ✕, 'Connection failed', message, close-only) exactly like the success card — result states live in the widget surface, with onError still firing for the host. Docs: one_tx cookies must be SameSite=None+Secure (iframe callback rides a cross-site redirect chain; Lax gets dropped).

## 0.5.0 · 2026-08-31

`import { ConnectButton } from "@withone/connect/vue"` (Vue 3 component, @success/@error/@close emits) and `import { connectButton } from "@withone/connect/svelte"` (a Svelte action: `<div use:connectButton={…} />`). Same flat props as the React subpath; core stays zero-dependency.

## 0.4.0 · 2026-08-31

New subpath export: `import { ConnectButton } from "@withone/connect/react"` — a real React component with idiomatic props over the same core. react is an optional peer dependency of the subpath only; the zero-dependency core and `<one-connect-button>` element are unchanged for every other framework.

## 0.3.1 · 2026-08-31

authorize.url / authorize-url may now be a relative path ("/api/one/authorize") — resolved against the host page origin.

## 0.3.0 · 2026-08-31

The optional pre-built button is now a custom element: `<one-connect-button authorize-url=… />` works identically in React/Next/Vue/Svelte/plain HTML. Auto-registered on import, SSR-safe, CustomEvents + function props, card-matching Secured-by-one foot. `mountConnectButton` remains for programmatic control.

## 0.2.0 · 2026-08-31

Adds `mountConnectButton` — an optional, framework-agnostic pre-built trigger (default/accent/block variants, provider chip stack with hover fan, self-managed Connect→Connecting→Connected states). Zero new dependencies, zero One URLs; bring-your-own-button via `useOneConnect` unchanged.

## 0.1.2 · 2026-08-28

Close button spans the card's full padded width.

## 0.1.1 · 2026-08-28

Success card matches the flow's 520×520 geometry with the secured-by strip; dismissal floors (Escape, scrim click) and focus management.

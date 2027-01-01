import type { User } from "@schema";
import { defineMiddleware } from "void";
import type { CloudContext } from "void";

import { APP_PATH, SIGN_IN_PATH } from "@/lib/brand";
import { safePath } from "@/lib/safe-path";
/**
 * Access rules. middleware/01.clerk.ts only identifies the user; each handler decides access:
 * - API routes:   export const GET = defineHandler(requireUser, (c) => …)
 * - Page loaders: export const loader = defineHandler(requirePageUser, (c) => …)
 * Inside a guarded handler, signedInUser(c) returns the row.
 */
import { screenUrl } from "@/server/screen-url";

import "./context";
import { apiError } from "./errors";

/** API guard: 401 JSON without a signed-in user. */
export const requireUser = defineMiddleware(async (c, next) => {
  if (!c.get("currentUser")) return c.json(apiError("unauthorized", "Sign in required"), 401);
  return next();
});

/**
 * For routes that change data: the browser's Origin must be this app's own, and the body JSON. The session cookie
 * is sent by the browser itself, so without this another site could post as the signed-in user (CSRF).
 */
export const requireSameOriginJson = defineMiddleware(async (c, next) => {
  if (c.req.header("origin") !== new URL(c.req.url).origin) {
    return c.json(apiError("bad_origin", "Request not allowed from this origin"), 403);
  }
  if (!c.req.header("content-type")?.toLowerCase().startsWith("application/json")) {
    return c.json(apiError("unsupported_media_type", "Send JSON"), 415);
  }
  return next();
});

/** Sign-in URL that returns to `path` afterwards (same-site paths only). */
export function signInPath(path: string): string {
  const target = safePath(path) ?? APP_PATH;
  return `${SIGN_IN_PATH}?${new URLSearchParams({ redirect: target })}`;
}

/** Page guard: sends visitors to sign-in and back to this page afterwards. */
export const requirePageUser = defineMiddleware(async (c, next) => {
  if (!c.get("currentUser")) {
    const url = screenUrl(new URL(c.req.url));
    return c.redirect(signInPath(url.pathname + url.search) as never);
  }
  return next();
});

/** The user of a guarded handler (throws if the guard is missing). */
export function signedInUser(c: CloudContext): User {
  const user = c.get("currentUser");
  if (!user) {
    throw new Error("signedInUser() needs requireUser or requirePageUser before the handler");
  }
  return user;
}

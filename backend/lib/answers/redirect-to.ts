import type { Context } from "hono";
import type { RedirectStatusCode } from "hono/utils/http-status";

/** Redirects to an address built at runtime or on another host; Void's own `c.redirect` only takes this app's routes. */
export const redirectTo = (c: Context, location: string, status?: RedirectStatusCode): Response =>
  c.redirect(location, status);

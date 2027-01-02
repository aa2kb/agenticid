import type { Context } from "hono";

/** Redirects to a page of the console. Void's typed `redirect` knows only the routes of this repository, not its pages. */
export const redirectTo = (c: Context, path: string): Response => c.redirect(path);

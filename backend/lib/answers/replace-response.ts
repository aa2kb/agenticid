import type { Context } from "hono";

/**
 * Puts another answer in place of the one already made. Hono copies the headers of the old answer onto the new one, which
 * would keep a redirect's Location, so the old answer goes first.
 */
export function replaceResponse(c: Context, response: Response): void {
  c.res = undefined;
  c.res = response;
}

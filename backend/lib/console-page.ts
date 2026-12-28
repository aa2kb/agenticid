import { defineHandler, type CloudContext } from "void";
import "./context";

const prefix = "/api/console";

/** Clerk and page guards must return a browser to the screen, never to its JSON endpoint. */
export function screenUrl(url: URL) {
  const screen = new URL(url);
  if (screen.pathname === prefix || screen.pathname.startsWith(prefix + "/")) {
    screen.pathname = screen.pathname.slice(prefix.length) || "/";
  }
  return screen;
}

/** Read-only screen data. Use the same session, workspace checks and projection as the original page. */
export function consolePage(load: (c: CloudContext) => unknown) {
  return defineHandler(async (c) => {
    const result = await load(c);
    c.header("cache-control", "private, no-store");
    // Void turns composed loaders into Responses. Preserve redirects and errors without exposing them as props.
    if (result instanceof Response && !result.ok) return result;
    const props = result instanceof Response ? await result.json() : result;
    // Guarded loaders finalize c.res. Replace the consumed body before outer middleware reads it.
    c.res = c.json({ props, shared: c.get("shared") });
    return c.res;
  });
}

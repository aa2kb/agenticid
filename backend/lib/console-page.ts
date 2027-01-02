import { defineHandler } from "void";
import type { CloudContext, TypedHandler } from "void";

import { consolePart } from "./console-parts";
import { consoleShell } from "./console-shell";
import { screenUrl } from "./screen-url";
import "./context";

/** Read-only screen data. Use the same session, workspace checks and projection as the original page. */
export function consolePage(
  load: (c: CloudContext) => unknown,
): TypedHandler<TypedHandler["__validators"], never> {
  return defineHandler(async (c) => {
    c.header("cache-control", "private, no-store");
    const part = c.req.header("x-console-part");
    if (part && c.req.path === "/api/console") return consolePart(c, part);
    if (c.req.header("x-console-shell") === "1") {
      const props = await consoleShell(c, screenUrl(new URL(c.req.url)).pathname);
      if (props) return c.json({ props, shared: c.get("shared") });
    }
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

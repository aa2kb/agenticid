import type { Context } from "hono";

import type { ApiEnv } from "../api/route";
import { consoleContext } from "./console-context";
import type { ItemContext } from "./context";
import { keyContext } from "./key-context";

/** Who asks in this request: the signed-in person of the console, or the agent of the key. */
export function contextOf(c: Context<ApiEnv>): ItemContext {
  const { actor, caller } = c.var;
  return actor.userId ? consoleContext(actor, caller) : keyContext(actor, caller);
}

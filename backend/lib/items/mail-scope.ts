import { messages } from "@schema";
import { and, eq } from "void/db";
import type { SQL } from "void/db";

import type { ItemContext } from "./context";

/** Mail: the read subject defaults to the calling agent; the console reads the workspace's mail like the Inbox does. */
export function mailScope(ctx: ItemContext): SQL | undefined {
  const inWorkspace = eq(messages.workspaceId, ctx.workspaceId);
  return ctx.console
    ? inWorkspace
    : and(inWorkspace, eq(messages.agentId, ctx.agentId ?? ctx.me.id));
}

import type { ItemContext } from "./context";

/** What may change a list or a task: a workspace admin, or an agent that is party to it (opening it has already checked that). */
export const mayChange = (ctx: ItemContext): boolean =>
  ctx.caller.admin || (ctx.caller.agentId !== null && !ctx.console);

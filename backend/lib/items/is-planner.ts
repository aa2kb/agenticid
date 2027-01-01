import type { ItemContext } from "./context";

/** Whether the asker may open every agent's calendar: a workspace admin, or a read-only member of the console. */
export const isPlanner = (ctx: ItemContext): boolean => ctx.caller.admin || ctx.caller.readAll;

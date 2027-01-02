import type { z } from "@hono/zod-openapi";

import type { Actor } from "../keys/actor";

/** What a tool answers. Mark it untrusted when it holds text from outside. */
export type ToolResult = { data: unknown; untrusted?: boolean };

/** How much a call changes, so an agent's app knows when to ask first. */
type Effects = { destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean };

/** Arguments that passed the tool's own check, ready to run, or what is wrong with them. */
export type PreparedCall = { run: (actor: Actor) => Promise<ToolResult> } | { problem: string };

/** A tool as the server lists and calls it. */
export type Tool = {
  name: string;
  title: string;
  description: string;
  input: z.ZodType;
  annotations: { readOnlyHint: boolean } & Effects;
  prepare: (args: unknown) => PreparedCall;
};

/** A tool as it is written down: its arguments and the function that gets them. */
export type ToolDefinition<Input> = Pick<Tool, "name" | "title" | "description"> & {
  input: z.ZodType<Input>;
  run: (actor: Actor, input: Input) => Promise<ToolResult>;
};
/** A tool that changes something also says how much. */
export type WriteDefinition<Input> = ToolDefinition<Input> & { effects: Effects };

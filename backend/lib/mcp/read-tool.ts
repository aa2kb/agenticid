import { forReading } from "../keys/for-reading";
import { prepareCall } from "./prepare-call";
import type { Tool, ToolDefinition } from "./tool";

const READING = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

/** A tool that only reads. With `agent` in its arguments it reads as that agent, which needs an Admin's key. */
export function readTool<Input extends { agent?: string | undefined }>({
  input,
  run,
  ...shown
}: ToolDefinition<Input>): Tool {
  const readAsAsked: typeof run = async (actor, args) =>
    run(await forReading(actor, args.agent), args);
  return {
    ...shown,
    input,
    annotations: READING,
    prepare: (args) => prepareCall({ input, run: readAsAsked }, args),
  };
}

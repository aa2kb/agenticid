import { prepareCall } from "./prepare-call";
import type { Tool, WriteDefinition } from "./tool";

/** A tool that changes something, always as the key's own agent. Refused while the service is read-only. */
export const writeTool = <Input>({
  effects,
  input,
  run,
  ...shown
}: WriteDefinition<Input>): Tool => ({
  ...shown,
  input,
  annotations: { readOnlyHint: false, ...effects },
  prepare: (args) => prepareCall({ input, run }, args),
});

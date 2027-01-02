import { isRecord } from "@/lib/is-record";

import { toolByName } from "./tools";

/** Whether a message calls a tool that is not known to only read. */
export function changesData(message: unknown): boolean {
  if (!isRecord(message) || message.method !== "tools/call") return false;
  const name = isRecord(message.params) ? message.params.name : undefined;
  return !toolByName.get(name)?.annotations.readOnlyHint;
}

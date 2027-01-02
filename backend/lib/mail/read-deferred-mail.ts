import { z } from "zod";

import { DEFERRED_PREFIX } from "./deferred-prefix";

const header = z.object({
  id: z.string(),
  at: z.number(),
  recipient: z.object({ workspaceId: z.string(), agentId: z.string(), mailboxId: z.string() }),
  envelope: z.object({ from: z.string(), to: z.string() }),
});

export type DeferredMail = z.output<typeof header> & { raw: ArrayBuffer };

const LINE_FEED = "\n".codePointAt(0) ?? 0;

/** Reads a stored delivery back. Refuses one without a complete envelope, and one stored under another message's name. */
export function readDeferredMail(key: string, bytes: Uint8Array): DeferredMail {
  const boundary = bytes.indexOf(LINE_FEED);
  if (boundary < 1) throw new Error("Invalid archived envelope");
  const line = new TextDecoder().decode(bytes.subarray(0, boundary));
  const envelope = header.safeParse(JSON.parse(line));
  if (!envelope.success) throw new Error("Invalid archived envelope", { cause: envelope.error });
  if (DEFERRED_PREFIX + envelope.data.id !== key) throw new Error("Delivery ID mismatch");
  return { ...envelope.data, raw: bytes.slice(boundary + 1).buffer };
}

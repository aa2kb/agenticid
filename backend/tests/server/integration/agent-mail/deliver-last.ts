import { expect } from "vitest";

import { ingestRawMessage } from "@/server/mail/ingest";

import type { Outbox } from "../../../support/mail-test";
import { required } from "./required-value";

/** Hands the last captured message to the receiving agent's mailbox, as Email Routing would. */
export async function deliverLast(outbox: Outbox, to: string): Promise<Outbox["messages"][number]> {
  const sent = required(outbox.messages.at(-1));
  const result = await ingestRawMessage(
    { from: sent.from.email, to },
    async () => new Uint8Array(sent.raw).buffer,
  );
  expect(result.accepted).toBe(true);
  return sent;
}

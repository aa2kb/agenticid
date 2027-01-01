import { expect } from "vitest";
import { z } from "zod";

import type { Outbox } from "../../../support/mail-test";
import { call } from "./call";
import { rpc } from "./rpc";

/** Check API-level errors, invalid senders, and the JSON-RPC unknown-tool error. */
export async function checkErrors(key: string, outbox: Outbox): Promise<void> {
  const missing = await call(key, "get_message", { id: "msg_nothing" });
  expect(missing).toMatchObject({ isError: true });
  expect(JSON.parse(missing.content[0].text)).toEqual({
    error: { code: "not_found", message: "Not found" },
  });
  const invalid = await call(key, "send_email", {
    to: ["not-an-address"],
    subject: "s",
    text: "t",
  });
  expect(invalid.isError).toBe(true);
  expect(JSON.parse(invalid.content[0].text)).toMatchObject({ error: { code: "invalid_request" } });
  const from = await call(key, "send_email", {
    to: ["a@example.com"],
    subject: "s",
    text: "t",
    from: "boss@mail.agenticid.cloud",
  });
  expect(from.isError).toBe(true);
  expect(outbox.messages).toHaveLength(0);
  const unknown = await rpc(key, {
    jsonrpc: "2.0",
    id: 9,
    method: "tools/call",
    params: { name: "delete_everything" },
  });
  expect(z.object({ error: z.object({ code: z.number() }) }).parse(unknown.body).error.code).toBe(
    -32_602,
  );
}

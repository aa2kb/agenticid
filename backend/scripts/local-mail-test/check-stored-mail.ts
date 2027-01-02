import { isDeepStrictEqual } from "node:util";

import { z } from "zod";

import { CheckFailureError } from "./check-failure-error.ts";

const rowsSchema = z.array(z.object({ id: z.string(), raw_key: z.string() }));

/** What the Worker kept, read when a check needs it. */
export type MailStore = {
  listMessages: () => Promise<readonly unknown[]>;
  readObject: (key: string) => Promise<Uint8Array | undefined>;
  countObjects: () => Promise<number>;
};

function failStorage(message: string): CheckFailureError {
  return new CheckFailureError(message, { isWorkerFailure: false });
}

/** Checks for one message row and one object with the delivered bytes. Returns the line to report. */
export async function checkStoredMail(store: MailStore, mail: Uint8Array): Promise<string> {
  const rows = rowsSchema.parse(await store.listMessages());
  const [message, ...others] = rows;
  if (!message || others.length > 0) {
    throw new CheckFailureError(`FAIL: ${rows.length} message rows`, { isWorkerFailure: true });
  }
  const { id, raw_key: key } = message;
  const stored = await store.readObject(key);
  if (!stored) throw failStorage(`FAIL: no object ${key}`);
  if (!isDeepStrictEqual(stored, mail)) {
    throw failStorage("FAIL: stored object differs from the delivered mail");
  }
  const count = await store.countObjects();
  if (count !== 1) throw failStorage(`FAIL: ${count} objects`);
  return `PASS: 1 message row (${id}), 1 R2 object (${key}), same bytes`;
}

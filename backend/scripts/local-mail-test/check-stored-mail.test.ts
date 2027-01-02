import { describe, expect, it } from "vitest";

import { checkStoredMail } from "./check-stored-mail.ts";
import type { MailStore } from "./check-stored-mail.ts";

const MAIL = new TextEncoder().encode("Hello.\r\n");
const ROW = { id: "msg_1", raw_key: "raw/msg_1" };

/** Storage without the object. */
async function findNothing(): Promise<undefined> {
  await Promise.resolve();
}

function createStore(changes: Partial<MailStore> = {}): MailStore {
  return {
    listMessages: () => Promise.resolve([ROW]),
    readObject: () => Promise.resolve(new Uint8Array(MAIL)),
    countObjects: () => Promise.resolve(1),
    ...changes,
  };
}

describe("checkStoredMail", () => {
  it("reports the row and the object", async () => {
    await expect(checkStoredMail(createStore(), MAIL)).resolves.toBe(
      "PASS: 1 message row (msg_1), 1 R2 object (raw/msg_1), same bytes",
    );
  });

  it.each([
    { rows: [], message: "FAIL: 0 message rows" },
    { rows: [ROW, ROW], message: "FAIL: 2 message rows" },
  ])("refuses a number of rows other than one: $message", async ({ rows, message }) => {
    const store = createStore({ listMessages: () => Promise.resolve(rows) });
    await expect(checkStoredMail(store, MAIL)).rejects.toMatchObject({
      message,
      isWorkerFailure: true,
    });
  });

  it.each<[string, Partial<MailStore>]>([
    ["FAIL: no object raw/msg_1", { readObject: findNothing }],
    [
      "FAIL: stored object differs from the delivered mail",
      { readObject: () => Promise.resolve(new TextEncoder().encode("Hello.\n")) },
    ],
    ["FAIL: 0 objects", { countObjects: () => Promise.resolve(0) }],
    ["FAIL: 2 objects", { countObjects: () => Promise.resolve(2) }],
  ])("refuses storage that is not right: %s", async (message, changes) => {
    await expect(checkStoredMail(createStore(changes), MAIL)).rejects.toMatchObject({
      message,
      isWorkerFailure: false,
    });
  });
});

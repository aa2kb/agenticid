import "./setup";
import { attachments, messages } from "@schema";
import { describe, expect, it, vi } from "vitest";
import { db } from "void/db";
import { storage } from "void/storage";

import { drainDeferredMail } from "@/server/mail/drain-deferred-mail";

import { REJECT_REASON } from "../../../../email/_default";
import { storedKeys, storedText } from "../../../support/stored-files";
import { deliverMail, MAIL_WITH_FILE, TEST_MAILBOX } from "./deliver-mail";
import { switchState } from "./switch-state";

describe("inbound mail", () => {
  it("saves a paused delivery, retries cleanup after a commit and never duplicates mail", async () => {
    switchState.on = true;
    try {
      expect(await deliverMail(TEST_MAILBOX, MAIL_WITH_FILE)).not.toHaveBeenCalled();
      await drainDeferredMail();
      expect(await db.select().from(messages)).toHaveLength(0);
      expect(await storedKeys()).toEqual([expect.stringMatching(/^deferred-mail/)]);
      vi.spyOn(storage, "put").mockRejectedValueOnce(new Error("storage unavailable"));
      await expect(deliverMail(TEST_MAILBOX)).rejects.toThrow("storage unavailable");
      expect(await deliverMail("unknown@example.com")).toHaveBeenCalledWith(REJECT_REASON);
    } finally {
      switchState.on = false;
      vi.restoreAllMocks();
    }
    vi.spyOn(storage, "delete").mockRejectedValueOnce(new Error("retry"));
    await drainDeferredMail();
    vi.restoreAllMocks();
    await drainDeferredMail();
    const rows = await db.select().from(messages);
    expect(rows).toHaveLength(1);
    expect(await storedText(rows[0]!.rawKey)).toBe(MAIL_WITH_FILE);
    expect(await db.select().from(attachments)).toHaveLength(1);
    expect((await storedKeys()).some((key) => key.startsWith("deferred-mail/"))).toBe(false);
  });
});

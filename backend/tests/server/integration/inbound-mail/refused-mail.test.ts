import "./setup";
import { agents, mailboxes, messages, workspaces } from "@schema";
import { describe, expect, it, vi } from "vitest";
import { db } from "void/db";

import { REJECT_REASON } from "../../../../email/_default";
import { storedKeys } from "../../../support/stored-files";
import { deliverMail, MAIL_WITH_FILE, TEST_MAILBOX } from "./deliver-mail";

describe("inbound mail", () => {
  it.each(["nobody.sampletenant@mail.agenticid.cloud", "test.unknown@mail.agenticid.cloud"])(
    "rejects unknown recipient %s",
    async (to) => {
      const select = vi.spyOn(db, "select");
      expect(await deliverMail(to)).toHaveBeenCalledWith(REJECT_REASON);
      expect(select).toHaveBeenCalledTimes(1); // the recipient lookup only: nothing is counted
      select.mockRestore();
      expect(await db.select().from(messages)).toEqual([]);
      expect(await storedKeys()).toHaveLength(0);
    },
  );

  it.each([
    [
      "workspace",
      () => db.update(workspaces).set({ status: "suspended" }),
      () => db.update(workspaces).set({ status: "active" }),
    ],
    [
      "agent",
      () => db.update(agents).set({ status: "suspended" }),
      () => db.update(agents).set({ status: "active" }),
    ],
    [
      "mailbox",
      () => db.update(mailboxes).set({ status: "disabled" }),
      () => db.update(mailboxes).set({ status: "active" }),
    ],
  ])("rejects when the %s is not active", async (_name, off, on) => {
    await off();
    const select = vi.spyOn(db, "select");
    expect(await deliverMail(TEST_MAILBOX)).toHaveBeenCalledWith(REJECT_REASON);
    expect(select).toHaveBeenCalledTimes(1);
    select.mockRestore();
    expect(await storedKeys()).toHaveLength(0);
    await on();
  });

  it("removes the stored objects when the database write fails", async () => {
    const batch = vi.spyOn(db, "transaction").mockRejectedValueOnce(new Error("Database down"));
    await expect(deliverMail(TEST_MAILBOX, MAIL_WITH_FILE)).rejects.toThrow("Database down");
    expect(await storedKeys()).toHaveLength(0);
    batch.mockRestore();
  });
});

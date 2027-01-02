import "./setup";
import { agents, attachments, auditLog, mailboxes, messages } from "@schema";
import { describe, expect, it, vi } from "vitest";
import { db } from "void/db";

import { ingestRawMessage } from "@/server/mail/ingest";
import {
  MAILBOX_FULL_REASON,
  MAX_MESSAGES_PER_MAILBOX_PER_DAY as LIMIT,
} from "@/server/mail/limits";

import { storedKeys } from "../../../support/stored-files";
import { deliverMail, MAIL_WITH_FILE, TEST_MAILBOX } from "./deliver-mail";
import { seedEarlierMail } from "./seed-mail";

describe("inbound mail", () => {
  it("accepts the last message of the daily limit", async () => {
    await seedEarlierMail(LIMIT - 1);
    expect(await deliverMail(TEST_MAILBOX)).not.toHaveBeenCalled();
    expect(await db.select().from(messages)).toHaveLength(LIMIT);
  });

  it.each([LIMIT, 250])(
    "refuses mail to a mailbox with %i messages today, reading and writing nothing",
    async (total) => {
      await seedEarlierMail(total);
      const raw = vi.fn();
      const result = await ingestRawMessage({ from: "ada@example.com", to: TEST_MAILBOX }, raw);
      expect(result).toEqual({ accepted: false, reason: "mailbox_full" });
      expect(raw).not.toHaveBeenCalled();
      expect(await deliverMail(TEST_MAILBOX, MAIL_WITH_FILE)).toHaveBeenCalledWith(
        MAILBOX_FULL_REASON,
      );
      expect(await storedKeys()).toHaveLength(0);
      expect(await db.select().from(messages)).toHaveLength(total);
      expect(await db.select().from(attachments)).toEqual([]);
      expect(await db.select().from(auditLog)).toEqual([]);
    },
  );

  it("does not count mail older than 24 hours", async () => {
    await seedEarlierMail(LIMIT, { receivedAt: new Date(Date.now() - 25 * 60 * 60 * 1000) });
    expect(await deliverMail(TEST_MAILBOX)).not.toHaveBeenCalled();
  });

  it("does not count another agent's mail", async () => {
    await db.insert(agents).values({
      id: "ag_busy",
      workspaceId: "ws_sampletenant",
      slug: "busy",
      displayName: "busy",
      createdAt: new Date(),
    });
    await db.insert(mailboxes).values({
      id: "mb_busy",
      workspaceId: "ws_sampletenant",
      agentId: "ag_busy",
      address: "busy.sampletenant@mail.agenticid.cloud",
      createdAt: new Date(),
    });
    await seedEarlierMail(LIMIT, { agentId: "ag_busy", mailboxId: "mb_busy" });
    expect(await deliverMail(TEST_MAILBOX)).not.toHaveBeenCalled();
    expect(await deliverMail("busy.sampletenant@mail.agenticid.cloud")).toHaveBeenCalledWith(
      MAILBOX_FULL_REASON,
    );
  });
});

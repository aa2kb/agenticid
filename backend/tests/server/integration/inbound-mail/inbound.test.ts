import "./setup";
import { auditLog, messages } from "@schema";
import { describe, expect, it } from "vitest";
import { db } from "void/db";
import { createInboundTestHarness } from "void/email/testing";

import handler from "../../../../email/_default";
import { storedKeys, storedText } from "../../../support/stored-files";
import { deliverMail, PLAIN_MAIL, TEST_MAILBOX } from "./deliver-mail";

describe("inbound mail", () => {
  it("stores one row and one raw object for a known recipient", async () => {
    const reject = await deliverMail("Test.SAMPLETENANT@Mail.AgenticID.cloud");
    expect(reject).not.toHaveBeenCalled();
    const [row, ...rest] = await db.select().from(messages);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({
      workspaceId: "ws_sampletenant",
      agentId: "ag_sampletenant",
      mailboxId: "mb_sampletenant",
      envelopeFrom: "bounce@example.com",
      envelopeTo: TEST_MAILBOX,
      fromAddress: "ada@example.com",
      fromName: "Ada",
      subject: "Hello",
      snippet: "First line.",
      messageIdHeader: "<m1@example.com>",
      attachmentCount: 0,
      sizeBytes: PLAIN_MAIL.length,
    });
    expect(row?.rawKey).toMatch(
      new RegExp(`^ws/ws_sampletenant/mail/ag_sampletenant/\\d{4}/\\d{2}/${row?.id}\\.eml$`),
    );
    expect(await storedKeys()).toEqual([row?.rawKey]);
    expect(await storedText(row!.rawKey)).toBe(PLAIN_MAIL);
    expect(await db.select().from(auditLog)).toMatchObject([
      { workspaceId: "ws_sampletenant", action: "message.received", targetId: row?.id },
    ]);
  });

  it("works through the email handler entry point", async () => {
    const harness = createInboundTestHarness({ slug: null, routes: { _default: handler } });
    await harness.deliver({
      from: "ada@example.com",
      to: TEST_MAILBOX,
      subject: "Hi",
      text: "Hello",
    });
    expect(harness.rejects).toEqual([]);
    expect(await db.select().from(messages)).toHaveLength(1);
  });
});

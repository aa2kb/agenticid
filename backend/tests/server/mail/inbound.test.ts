import { agents, attachments, auditLog, mailboxes, messages, workspaces } from "@schema";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";
import { createInboundTestHarness } from "void/email/testing";
import { storage } from "void/storage";

import handler, { REJECT_REASON } from "../../../email/_default";
import { bodyText } from "../../../lib/inbox/body-text";
import { drainDeferredMail } from "../../../lib/mail/drain-deferred-mail";
import { ingestRawMessage } from "../../../lib/mail/ingest";
import {
  MAILBOX_FULL_REASON,
  MAX_MESSAGES_PER_MAILBOX_PER_DAY as LIMIT,
} from "../../../lib/mail/limits";
import { storedKeys, storedText } from "../../support/stored-files";

const switchState = vi.hoisted(() => ({ on: false }));
vi.mock("../../../lib/cutover", async (original) => ({
  ...(await original<typeof import("../../../lib/cutover")>()),
  readOnly: () => switchState.on,
}));
vi.mock("void/db", async () => (await import("../../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../../support/storage")).voidStorageMock());

const createdAt = new Date();

async function seed(slug: string, mailbox = "test"): Promise<void> {
  const workspaceId = `ws_${slug}`;
  await db
    .insert(workspaces)
    .values({ id: workspaceId, slug, name: slug, mailDomain: "mail.agenticid.cloud", createdAt });
  await db
    .insert(agents)
    .values({ id: `ag_${slug}`, workspaceId, slug: mailbox, displayName: mailbox, createdAt });
  await db.insert(mailboxes).values({
    id: `mb_${slug}`,
    workspaceId,
    agentId: `ag_${slug}`,
    address: `${mailbox}.${slug}@mail.agenticid.cloud`,
    createdAt,
  });
}

const eml = (extra: string[] = []): string =>
  [
    "From: Ada <Ada@example.com>",
    "To: test.sampletenant@mail.agenticid.cloud",
    "Subject: Hello",
    "Message-ID: <m1@example.com>",
    ...extra,
    "",
    "First line.",
    "",
  ].join("\r\n");

const withAttachment = [
  "From: ada@example.com",
  "Subject: Files",
  'Content-Type: multipart/mixed; boundary="b"',
  "",
  "--b",
  "Content-Type: text/html",
  "",
  "<style>p{}</style><p>See <b>file</b></p>",
  "--b",
  "Content-Type: text/plain",
  'Content-Disposition: attachment; filename="../../notes.txt"',
  "",
  "notes",
  "--b--",
  "",
].join("\r\n");

async function deliver(to: string, source = eml()) {
  const setReject = vi.fn();
  const message = { from: "Bounce@example.com", to, raw: new Response(source).body!, setReject };
  await handler(message as never, {}, {} as never);
  return setReject;
}

/** Earlier mail of one agent of the sampletenant workspace, written straight to D1. */
async function fill(
  total: number,
  receivedAt = new Date(),
  agentId = "ag_sampletenant",
  mailboxId = "mb_sampletenant",
): Promise<void> {
  for (let i = 0; i < total; i++) {
    const id = `msg_${agentId}_${receivedAt.getTime()}_${i}`;
    await db.insert(messages).values({
      id,
      workspaceId: "ws_sampletenant",
      agentId,
      mailboxId,
      envelopeFrom: "flood@example.com",
      envelopeTo: "test.sampletenant@mail.agenticid.cloud",
      fromAddress: "flood@example.com",
      sizeBytes: 1,
      rawKey: `filler/${id}`,
      receivedAt,
    });
  }
}

beforeAll(async () => {
  await seed("sampletenant");
  await seed("other");
});

beforeEach(async () => {
  await db.delete(attachments);
  await db.delete(messages);
  await db.delete(auditLog);
  await storage.delete(await storedKeys());
});

describe("inbound mail", () => {
  it("saves a paused delivery, retries cleanup after a commit and never duplicates mail", async () => {
    switchState.on = true;
    try {
      expect(
        await deliver("test.sampletenant@mail.agenticid.cloud", withAttachment),
      ).not.toHaveBeenCalled();
      await drainDeferredMail();
      expect(await db.select().from(messages)).toHaveLength(0);
      expect(await storedKeys()).toEqual([expect.stringMatching(/^deferred-mail/)]);
      vi.spyOn(storage, "put").mockRejectedValueOnce(new Error("storage unavailable"));
      await expect(deliver("test.sampletenant@mail.agenticid.cloud")).rejects.toThrow(
        "storage unavailable",
      );
      expect(await deliver("unknown@example.com")).toHaveBeenCalledWith(REJECT_REASON);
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
    expect(await storedText(rows[0]!.rawKey)).toBe(withAttachment);
    expect(await db.select().from(attachments)).toHaveLength(1);
    expect((await storedKeys()).some((k) => k.startsWith("deferred-mail/"))).toBe(false);
  });

  it("stores one row and one raw object for a known recipient", async () => {
    const reject = await deliver("Test.SAMPLETENANT@Mail.AgenticID.cloud");
    expect(reject).not.toHaveBeenCalled();
    const [row, ...rest] = await db.select().from(messages);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({
      workspaceId: "ws_sampletenant",
      agentId: "ag_sampletenant",
      mailboxId: "mb_sampletenant",
      envelopeFrom: "bounce@example.com",
      envelopeTo: "test.sampletenant@mail.agenticid.cloud",
      fromAddress: "ada@example.com",
      fromName: "Ada",
      subject: "Hello",
      snippet: "First line.",
      messageIdHeader: "<m1@example.com>",
      attachmentCount: 0,
      sizeBytes: eml().length,
    });
    expect(row?.rawKey).toMatch(
      new RegExp(`^ws/ws_sampletenant/mail/ag_sampletenant/\\d{4}/\\d{2}/${row?.id}\\.eml$`),
    );
    expect(await storedKeys()).toEqual([row?.rawKey]);
    expect(await storedText(row!.rawKey)).toBe(eml());
    expect(await db.select().from(auditLog)).toMatchObject([
      { workspaceId: "ws_sampletenant", action: "message.received", targetId: row?.id },
    ]);
  });

  it("works through the email handler entry point", async () => {
    const harness = createInboundTestHarness({ slug: null, routes: { _default: handler } });
    await harness.deliver({
      from: "ada@example.com",
      to: "test.sampletenant@mail.agenticid.cloud",
      subject: "Hi",
      text: "Hello",
    });
    expect(harness.rejects).toEqual([]);
    expect(await db.select().from(messages)).toHaveLength(1);
  });

  it("stores attachments under server-chosen keys", async () => {
    await deliver("test.sampletenant@mail.agenticid.cloud", withAttachment);
    const [row] = await db.select().from(messages);
    const [file] = await db.select().from(attachments);
    expect(row).toMatchObject({ attachmentCount: 1, snippet: "See file" });
    expect(file).toMatchObject({
      workspaceId: "ws_sampletenant",
      messageId: row?.id,
      filename: "../../notes.txt",
    });
    expect(file?.r2Key).toContain(`/att/${row?.id}/att_`);
    expect(file?.r2Key).not.toContain("notes");
    expect(await storedKeys()).toHaveLength(2);
  });

  it("indexes and shows the words of an HTML-only mail, never its markup", async () => {
    const html =
      '<script>alert(1)</script><p>Your code is <b>1234</b>.</p><img src="https://t.example/p.png" onerror="x()"><a href="javascript:y()">Open</a>';
    await deliver(
      "test.sampletenant@mail.agenticid.cloud",
      ["From: ada@example.com", "Subject: Code", "Content-Type: text/html", "", html, ""].join(
        "\r\n",
      ),
    );
    const [row] = await db.select().from(messages);
    expect(row?.snippet).toBe("Your code is 1234. Open");
    expect(await bodyText(row!.rawKey)).toBe("Your code is 1234.\nOpen");
  });

  it("prefers the sender's own text part to the HTML one", async () => {
    const both = [
      "From: ada@example.com",
      'Content-Type: multipart/alternative; boundary="b"',
      "",
      "--b",
      "Content-Type: text/plain",
      "",
      "Plain words.",
      "--b",
      "Content-Type: text/html",
      "",
      "<p>Rich words.</p>",
      "--b--",
      "",
    ].join("\r\n");
    await deliver("test.sampletenant@mail.agenticid.cloud", both);
    const [row] = await db.select().from(messages);
    expect(row?.snippet).toBe("Plain words.");
    expect(await bodyText(row!.rawKey)).toBe("Plain words.");
  });

  it("keeps each workspace's mail in that workspace", async () => {
    await deliver("test.other@mail.agenticid.cloud");
    expect(
      await db.select().from(messages).where(eq(messages.workspaceId, "ws_sampletenant")),
    ).toEqual([]);
    expect(
      await db.select().from(messages).where(eq(messages.workspaceId, "ws_other")),
    ).toHaveLength(1);
    expect((await storedKeys()).every((k) => k.startsWith("ws/ws_other/"))).toBe(true);
  });

  it("refuses rows that point into another workspace", async () => {
    const row = {
      id: "mb_x",
      workspaceId: "ws_other",
      agentId: "ag_sampletenant",
      address: "x.other@mail.agenticid.cloud",
      createdAt,
    };
    const error = await db
      .insert(mailboxes)
      .values(row)
      .then(
        () => undefined,
        (error_: Error) => error_,
      );
    expect(error?.cause).toMatchObject({ code: "23503" });
  });

  it.each(["nobody.sampletenant@mail.agenticid.cloud", "test.unknown@mail.agenticid.cloud"])(
    "rejects unknown recipient %s",
    async (to) => {
      const select = vi.spyOn(db, "select");
      expect(await deliver(to)).toHaveBeenCalledWith(REJECT_REASON);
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
    expect(await deliver("test.sampletenant@mail.agenticid.cloud")).toHaveBeenCalledWith(
      REJECT_REASON,
    );
    expect(select).toHaveBeenCalledTimes(1);
    select.mockRestore();
    expect(await storedKeys()).toHaveLength(0);
    await on();
  });

  it("removes the stored objects when the database write fails", async () => {
    const batch = vi.spyOn(db, "transaction").mockRejectedValueOnce(new Error("Database down"));
    await expect(deliver("test.sampletenant@mail.agenticid.cloud", withAttachment)).rejects.toThrow(
      "Database down",
    );
    expect(await storedKeys()).toHaveLength(0);
    batch.mockRestore();
  });

  it("accepts the last message of the daily limit", async () => {
    await fill(LIMIT - 1);
    expect(await deliver("test.sampletenant@mail.agenticid.cloud")).not.toHaveBeenCalled();
    expect(await db.select().from(messages)).toHaveLength(LIMIT);
  });

  it.each([LIMIT, 250])(
    "refuses mail to a mailbox with %i messages today, reading and writing nothing",
    async (total) => {
      await fill(total);
      const raw = vi.fn();
      const result = await ingestRawMessage(
        { from: "ada@example.com", to: "test.sampletenant@mail.agenticid.cloud" },
        raw,
      );
      expect(result).toEqual({ accepted: false, reason: "mailbox_full" });
      expect(raw).not.toHaveBeenCalled();
      expect(
        await deliver("test.sampletenant@mail.agenticid.cloud", withAttachment),
      ).toHaveBeenCalledWith(MAILBOX_FULL_REASON);
      expect(await storedKeys()).toHaveLength(0);
      expect(await db.select().from(messages)).toHaveLength(total);
      expect(await db.select().from(attachments)).toEqual([]);
      expect(await db.select().from(auditLog)).toEqual([]);
    },
  );

  it("does not count mail older than 24 hours", async () => {
    await fill(LIMIT, new Date(Date.now() - 25 * 60 * 60 * 1000));
    expect(await deliver("test.sampletenant@mail.agenticid.cloud")).not.toHaveBeenCalled();
  });

  it("does not count another agent's mail", async () => {
    await db.insert(agents).values({
      id: "ag_busy",
      workspaceId: "ws_sampletenant",
      slug: "busy",
      displayName: "busy",
      createdAt,
    });
    await db.insert(mailboxes).values({
      id: "mb_busy",
      workspaceId: "ws_sampletenant",
      agentId: "ag_busy",
      address: "busy.sampletenant@mail.agenticid.cloud",
      createdAt,
    });
    await fill(LIMIT, new Date(), "ag_busy", "mb_busy");
    expect(await deliver("test.sampletenant@mail.agenticid.cloud")).not.toHaveBeenCalled();
    expect(await deliver("busy.sampletenant@mail.agenticid.cloud")).toHaveBeenCalledWith(
      MAILBOX_FULL_REASON,
    );
  });
});

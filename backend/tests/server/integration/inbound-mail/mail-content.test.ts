import "./setup";
import { attachments, messages } from "@schema";
import { describe, expect, it } from "vitest";
import { db } from "void/db";

import { bodyText } from "@/server/inbox/body-text";

import { storedKeys } from "../../../support/stored-files";
import { deliverMail, MAIL_WITH_FILE, TEST_MAILBOX } from "./deliver-mail";

describe("inbound mail", () => {
  it("stores attachments under server-chosen keys", async () => {
    await deliverMail(TEST_MAILBOX, MAIL_WITH_FILE);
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
    await deliverMail(
      TEST_MAILBOX,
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
    await deliverMail(TEST_MAILBOX, both);
    const [row] = await db.select().from(messages);
    expect(row?.snippet).toBe("Plain words.");
    expect(await bodyText(row!.rawKey)).toBe("Plain words.");
  });
});

import "./setup";
import { mailboxes, messages } from "@schema";
import { describe, expect, it } from "vitest";
import { db, eq } from "void/db";

import { storedKeys } from "../../../support/stored-files";
import { deliverMail } from "./deliver-mail";

describe("inbound mail", () => {
  it("keeps each workspace's mail in that workspace", async () => {
    await deliverMail("test.other@mail.agenticid.cloud");
    expect(
      await db.select().from(messages).where(eq(messages.workspaceId, "ws_sampletenant")),
    ).toEqual([]);
    expect(
      await db.select().from(messages).where(eq(messages.workspaceId, "ws_other")),
    ).toHaveLength(1);
    expect((await storedKeys()).every((key) => key.startsWith("ws/ws_other/"))).toBe(true);
  });

  it("refuses rows that point into another workspace", async () => {
    const row = {
      id: "mb_x",
      workspaceId: "ws_other",
      agentId: "ag_sampletenant",
      address: "x.other@mail.agenticid.cloud",
      createdAt: new Date(),
    };
    await expect(db.insert(mailboxes).values(row)).rejects.toMatchObject({
      cause: { code: "23503" },
    });
  });
});

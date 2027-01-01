import "./setup";
import { workspaces } from "@schema";
import { expect, it } from "vitest";
import { db, eq } from "void/db";

import { request } from "../../../support/app";
import { inboxPage, page, pages } from "./page";

it("shows only the session workspace's agents and messages", async () => {
  const { console, inbox } = await inboxPage("/inbox?message=msg_alpha", "alpha");
  expect(console.workspaceName).toBe("Name alpha");
  expect(inbox.agents.map((entry) => entry.slug)).toEqual(["bot-alpha"]);
  expect(inbox.messages.map((entry) => entry.id)).toEqual(["msg_alpha"]);
  expect(inbox.selected).toMatchObject({
    body: "Body of alpha.",
    rawHref: "/api/messages/msg_alpha/raw",
  });
  expect(inbox.selected?.files).toMatchObject([
    { href: "/api/messages/msg_alpha/attachments/att_alpha" },
  ]);
  const { agents: list } = await page("/agents", "alpha", pages.agents);
  expect(list).toEqual([
    {
      slug: "bot-alpha",
      avatar: { shape: "cloud", eyes: "round", color: "blue" },
      name: "Bot alpha",
      title: "",
      team: "",
      manager: null,
      status: "active",
      address: "bot-alpha.alpha@mail.agenticid.cloud",
      messageCount: 1,
    },
  ]);
});

it("finds nothing for another workspace's message or agent", async () => {
  const { inbox } = await inboxPage("/inbox?message=msg_beta&agent=bot-beta", "alpha");
  expect(inbox.selected).toBeNull();
  expect(inbox.agentFilter).toBeNull();
  expect(JSON.stringify(inbox)).not.toContain("beta");
});

it("shows nothing to an unlinked organization or a suspended workspace", async () => {
  expect((await inboxPage("/inbox", "unlinked")).inbox.messages).toEqual([]);
  await db.update(workspaces).set({ status: "suspended" }).where(eq(workspaces.id, "ws_beta"));
  const { console, inbox } = await inboxPage("/inbox?message=msg_beta", "beta");
  expect(console.workspaceName).toBeNull();
  expect(inbox).toEqual({
    agents: [],
    agentFilter: null,
    q: "",
    messages: [],
    next: null,
    selected: null,
    deliveryOn: false,
  });
  await db.update(workspaces).set({ status: "active" }).where(eq(workspaces.id, "ws_beta"));
});

it("serves the public sample inbox without a session or any stored mail", async () => {
  const res = await request("/demo/inbox?message=msg_invoice", { document: true });
  expect(res.status).toBe(200);
  const body = pages.sample.parse(await res.json());
  expect(body.console).toMatchObject({ mode: "sample", account: null });
  expect(body.delivery).toBeUndefined(); // webhooks are not built: the sample shows no deliveries
  expect(JSON.stringify(body)).not.toContain("Secret");
});

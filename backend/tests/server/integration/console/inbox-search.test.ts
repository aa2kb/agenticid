import "./setup";
import { agents, mailboxes, messages } from "@schema";
import { beforeAll, it, expect } from "vitest";
import { db } from "void/db";
import { z } from "zod";

import { newId } from "../../../../lib/ids";
import { PAGE_SIZE } from "../../../../lib/inbox/list-messages";
import { MAX_QUERY_CHARS } from "../../../../lib/inbox/search-text";
import { request } from "../../../support/app";
import { testEnv } from "../../../support/clerk";
import { member, page, inboxPage, pages } from "./page";
import { created, seed } from "./seed";

const result = z.looseObject({
  messages: z.array(z.looseObject({ id: z.string(), subject: z.string() })),
  next: z.string().nullable(),
});

async function messagesFor(
  query: Record<string, string>,
  org: string,
): Promise<{ res: Response; body: z.output<typeof result> }> {
  const res = await request(`/api/messages?${new URLSearchParams(query)}`, { cookie: member(org) });
  return { res, body: result.parse(await res.json()) };
}
const total = PAGE_SIZE + 3;

beforeAll(async () => {
  await seed("gamma");
  const createdAt = created();
  await db.insert(agents).values({
    id: "ag_second",
    workspaceId: "ws_gamma",
    slug: "second",
    displayName: "Second",
    createdAt,
  });
  await db.insert(mailboxes).values({
    id: "mb_second",
    workspaceId: "ws_gamma",
    agentId: "ag_second",
    address: "second.gamma@mail.agenticid.cloud",
    createdAt,
  });
  // Real message ids, and pairs that share a time, so a page can end between two of them.
  for (let i = 0; i < total - 1; i++) {
    await db.insert(messages).values({
      id: newId("msg"),
      workspaceId: "ws_gamma",
      agentId: "ag_second",
      mailboxId: "mb_second",
      envelopeFrom: "news@example.com",
      envelopeTo: "second.gamma@mail.agenticid.cloud",
      fromAddress: "news@example.com",
      fromName: "Weekly News",
      subject: `Report ${i} 100% done`,
      sizeBytes: 1,
      rawKey: `raw/gamma-${i}.eml`,
      receivedAt: new Date(createdAt.getTime() + 1000 * Math.floor(i / 2) + 1000),
    });
  }
});

it("pages through all mail, newest first, with no repeat and no gap", async () => {
  const { inbox } = await inboxPage("/inbox", "gamma");
  expect(inbox.messages).toHaveLength(PAGE_SIZE);
  const { res, body } = await messagesFor({ before: z.string().parse(inbox.next) }, "gamma");
  expect(res.headers.get("cache-control")).toBe("private, no-store");
  expect(body.next).toBeNull();
  const ids = [...inbox.messages, ...body.messages].map((entry) => entry.id);
  expect(new Set(ids).size).toBe(total);
});

it("finds mail by subject, sender name or address, ignoring case, with no wildcards", async () => {
  const subjects = async (query: string): Promise<string[]> =>
    (await messagesFor({ q: query }, "gamma")).body.messages.map((message) => message.subject);
  expect(await subjects("  secret GAMMA ")).toEqual(["Secret gamma"]);
  expect(await subjects("sender@example")).toEqual(["Secret gamma"]);
  expect(await subjects("report 7 100%")).toEqual(["Report 7 100% done"]);
  expect(await subjects("100_")).toEqual([]);
  expect(await subjects("weekly news")).toHaveLength(PAGE_SIZE);
  const { inbox } = await inboxPage(`/inbox?q=${"x".repeat(MAX_QUERY_CHARS + 50)}`, "gamma");
  expect(inbox.q).toHaveLength(MAX_QUERY_CHARS);
});

it("combines the agent filter with the search", async () => {
  expect((await messagesFor({ agent: "bot-gamma" }, "gamma")).body.messages).toHaveLength(1);
  expect((await messagesFor({ agent: "bot-gamma", q: "report" }, "gamma")).body.messages).toEqual(
    [],
  );
  const { inbox } = await inboxPage("/inbox?agent=second&q=report", "gamma");
  expect(inbox).toMatchObject({ agentFilter: "second", q: "report" });
  expect(
    (
      await messagesFor(
        { agent: "second", q: "report", before: z.string().parse(inbox.next) },
        "gamma",
      )
    ).body.messages,
  ).toHaveLength(total - 1 - PAGE_SIZE);
});

it("never returns another workspace's mail through a search, filter or cursor", async () => {
  const cursor = z.string().parse((await inboxPage("/inbox", "gamma")).inbox.next);
  const queries: Record<string, string>[] = [
    { q: "gamma" },
    { q: "report" },
    { agent: "second" },
    { before: cursor },
  ];
  for (const query of queries) {
    const { body } = await messagesFor(query, "alpha");
    expect(JSON.stringify(body), JSON.stringify(query)).not.toMatch(/gamma|Report/);
  }
  expect((await messagesFor({}, "unlinked")).body).toEqual({ messages: [], next: null });
});

it("answers 401 without a session", async () => {
  expect((await request("/api/messages")).status).toBe(401);
});

it("says delivery is on only when the setting is exactly on", async () => {
  for (const [value, on] of [
    ["on", true],
    ["off", false],
    [undefined, false],
  ] as const) {
    testEnv.MAIL_DELIVERY = value;
    expect((await inboxPage("/inbox", "alpha")).inbox.deliveryOn).toBe(on);
    expect((await page("/", "alpha", pages.home)).home.deliveryOn).toBe(on);
  }
});

it("lists the workspace's own agents for the console search", async () => {
  const { console } = await page("/settings", "alpha", pages.settings);
  expect(console.agents.map((entry) => entry.slug)).toContain("bot-alpha");
  expect(JSON.stringify(console)).not.toMatch(/beta|gamma/);
});

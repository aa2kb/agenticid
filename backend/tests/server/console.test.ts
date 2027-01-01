/** The console reads only the session's workspace: pages and downloads, across two customers. */
import {
  agents,
  apiKeys,
  attachments,
  auditLog,
  mailboxes,
  messages,
  users,
  workspaces,
} from "@schema";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";
import { storage } from "void/storage";

import { newId } from "../../lib/ids";
import { MAX_QUERY_CHARS, PAGE_SIZE } from "../../lib/inbox/queries";
import { request, TEST_ORIGIN } from "../support/app";
import { sessionToken, testEnv } from "../support/clerk";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

const createdAt = new Date("2026-12-08T10:00:00Z");

async function seed(slug: string) {
  const workspaceId = `ws_${slug}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug,
    name: `Name ${slug}`,
    clerkOrgId: `org_${slug}`,
    mailDomain: "mail.agenticid.cloud",
    createdAt,
  });
  await db.insert(agents).values({
    id: `ag_${slug}`,
    workspaceId,
    slug: `bot-${slug}`,
    displayName: `Bot ${slug}`,
    createdAt,
  });
  await db.insert(mailboxes).values({
    id: `mb_${slug}`,
    workspaceId,
    agentId: `ag_${slug}`,
    address: `bot-${slug}.${slug}@mail.agenticid.cloud`,
    createdAt,
  });
  await db.insert(messages).values({
    id: `msg_${slug}`,
    workspaceId,
    agentId: `ag_${slug}`,
    mailboxId: `mb_${slug}`,
    envelopeFrom: "sender@example.com",
    envelopeTo: `bot-${slug}.${slug}@mail.agenticid.cloud`,
    fromAddress: "sender@example.com",
    subject: `Secret ${slug}`,
    sizeBytes: 10,
    rawKey: `raw/${slug}.eml`,
    attachmentCount: 1,
    receivedAt: createdAt,
  });
  await db.insert(attachments).values({
    id: `att_${slug}`,
    workspaceId,
    messageId: `msg_${slug}`,
    filename: 'invoice "x".html',
    contentType: "text/html",
    sizeBytes: 5,
    r2Key: `att/${slug}`,
  });
  await db.insert(auditLog).values({
    id: `au_${slug}`,
    workspaceId,
    actorType: "system",
    action: "message.received",
    targetType: "message",
    targetId: `msg_${slug}`,
    createdAt,
  });
  await storage.put(
    `raw/${slug}.eml`,
    new TextEncoder().encode(`Subject: Secret ${slug}\r\n\r\nBody of ${slug}.\r\n`),
  );
  await storage.put(`att/${slug}`, new TextEncoder().encode(`<b>${slug}</b>`));
}

const member = (org: string) =>
  sessionToken({ sub: `user_${org}`, email: `member@${org}.example`, o: { id: `org_${org}` } });

const page = async (path: string, org: string) =>
  (await (await request(path, { cookie: member(org), document: true })).json()) as Record<
    string,
    any
  >;

beforeAll(async () => {
  await seed("alpha");
  await seed("beta");
});

describe("console pages", () => {
  it("shows only the session workspace's agents and messages", async () => {
    const { console, inbox } = await page("/inbox?message=msg_alpha", "alpha");
    expect(console.workspaceName).toBe("Name alpha");
    expect(inbox.agents.map((a: { slug: string }) => a.slug)).toEqual(["bot-alpha"]);
    expect(inbox.messages.map((m: { id: string }) => m.id)).toEqual(["msg_alpha"]);
    expect(inbox.selected).toMatchObject({
      body: "Body of alpha.",
      rawHref: "/api/messages/msg_alpha/raw",
    });
    expect(inbox.selected.files).toMatchObject([
      { href: "/api/messages/msg_alpha/attachments/att_alpha" },
    ]);
    const { agents: list } = await page("/agents", "alpha");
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
    const { inbox } = await page("/inbox?message=msg_beta&agent=bot-beta", "alpha");
    expect(inbox.selected).toBeNull();
    expect(inbox.agentFilter).toBeNull();
    expect(JSON.stringify(inbox)).not.toContain("beta");
  });

  it("shows nothing to an unlinked organization or a suspended workspace", async () => {
    expect((await page("/inbox", "unlinked")).inbox.messages).toEqual([]);
    await db.update(workspaces).set({ status: "suspended" }).where(eq(workspaces.id, "ws_beta"));
    const { console, inbox } = await page("/inbox?message=msg_beta", "beta");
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
    const body = (await res.json()) as Record<string, any>;
    expect(body.console).toMatchObject({ mode: "sample", account: null });
    expect(body.delivery).toBeUndefined(); // webhooks are not built: the sample shows no deliveries
    expect(JSON.stringify(body)).not.toContain("Secret");
  });
});

describe("home, org chart, profile and settings", () => {
  it("counts, charts and records only the session workspace", async () => {
    const { home } = await page("/", "alpha");
    expect(home).toMatchObject({
      agentCount: 1,
      activeAgents: 1,
      messageCount: 1,
      storedBytes: 15,
      deliveryOn: false,
    });
    expect(home.activity).toMatchObject([{ id: "au_alpha" }]);
    expect(JSON.stringify(home)).not.toContain("beta");
    expect((await page("/org-chart", "alpha")).agents.map((a: { slug: string }) => a.slug)).toEqual(
      ["bot-alpha"],
    );
    const { settings } = await page("/settings", "alpha");
    expect(settings.domain).toEqual({
      name: "mail.agenticid.cloud",
      addressPattern: "<agent>.alpha@mail.agenticid.cloud",
    });
    expect(settings.audit).toMatchObject([
      { id: "au_alpha", actor: "system", target: "message “Secret alpha”" },
    ]);
    expect(settings).toMatchObject({ members: null, apiKeys: null });
    expect(JSON.stringify(settings)).not.toContain("beta");
  });

  it("shows a profile only for an agent of the session workspace", async () => {
    expect((await page("/agents/bot-alpha", "alpha")).agent).toMatchObject({ name: "Bot alpha" });
    const other = await page("/agents/bot-beta", "alpha");
    expect(other.agent).toBeNull();
    expect(JSON.stringify(other)).not.toContain("Bot beta");
  });

  it("links a manager and its reports, and refuses a manager from another workspace", async () => {
    await db.insert(agents).values({
      id: "ag_report",
      workspaceId: "ws_alpha",
      slug: "report",
      displayName: "Report",
      managerId: "ag_alpha",
      createdAt,
    });
    await db.insert(mailboxes).values({
      id: "mb_report",
      workspaceId: "ws_alpha",
      agentId: "ag_report",
      address: "report.alpha@mail.agenticid.cloud",
      createdAt,
    });
    const profile = await page("/agents/bot-alpha", "alpha");
    expect(profile.reports).toMatchObject([
      { slug: "report", manager: { slug: "bot-alpha", name: "Bot alpha" } },
    ]);
    for (const managerId of ["ag_beta", "ag_report", "ag_missing"]) {
      await expect(
        db.update(agents).set({ managerId }).where(eq(agents.id, "ag_report")),
      ).rejects.toThrow();
    }
    await expect(
      db.insert(agents).values({
        id: "ag_cross",
        workspaceId: "ws_beta",
        slug: "cross",
        displayName: "Cross",
        managerId: "ag_alpha",
        createdAt,
      }),
    ).rejects.toThrow();
  });
});

const PAGES = [
  "/",
  "/agents",
  "/agents/bot-beta",
  "/org-chart",
  "/inbox?message=msg_beta",
  "/webhooks",
  "/settings",
];
const FILES = ["/api/messages/msg_beta/raw", "/api/messages/msg_beta/attachments/att_beta"];

/** Every page that shows something of workspace beta, and every file that is not refused. */
async function betaLeaks(cookie: string) {
  const leaks: string[] = [];
  for (const path of PAGES) {
    const res = await request(path, { cookie, document: true });
    const body = (await res.json()) as Record<string, any>;
    if (body.console.workspaceName === "Name beta") leaks.push(`${path}: workspace name`);
    // The profile path itself names the agent, so look for the stored values.
    for (const stored of ["Name beta", "Bot beta", "Secret beta", "Body of beta", "msg_beta"]) {
      if (JSON.stringify(body).includes(stored)) leaks.push(`${path}: ${stored}`);
    }
  }
  for (const path of FILES) {
    const { status } = await request(path, { cookie });
    if (status !== 404) leaks.push(`${path}: ${status}`);
  }
  return leaks;
}

describe("losing access", () => {
  it("gives nothing once the session no longer carries the organization", async () => {
    expect((await request(FILES[0]!, { cookie: member("beta") })).status).toBe(200);
    expect(
      await betaLeaks(sessionToken({ sub: "user_beta", email: "member@beta.example" })),
    ).toEqual([]);
  });

  it("gives nothing from any page or download while the workspace is suspended", async () => {
    await db.update(workspaces).set({ status: "suspended" }).where(eq(workspaces.id, "ws_beta"));
    expect(await betaLeaks(member("beta"))).toEqual([]);
    await db.update(workspaces).set({ status: "active" }).where(eq(workspaces.id, "ws_beta"));
  });

  it("gives nothing to an unlinked organization, or to the other workspace", async () => {
    expect(await betaLeaks(member("unlinked"))).toEqual([]);
    expect(await betaLeaks(member("alpha"))).toEqual([]);
  });
});

describe("mail downloads", () => {
  it("sends the workspace's own files as opaque attachments", async () => {
    const res = await request("/api/messages/msg_alpha/attachments/att_alpha", {
      cookie: member("alpha"),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/octet-stream");
    expect(res.headers.get("content-disposition")).toMatch(
      /^attachment; filename="invoice _x_\.html"/,
    );
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toContain("sandbox");
    expect(await res.text()).toBe("<b>alpha</b>");
    const raw = await request("/api/messages/msg_alpha/raw", { cookie: member("alpha") });
    expect(await raw.text()).toContain("Body of alpha.");
  });

  it.each([
    "/api/messages/msg_beta/raw",
    "/api/messages/msg_beta/attachments/att_beta",
    "/api/messages/msg_alpha/attachments/att_beta",
  ])("answers 404 to another workspace for %s", async (path) => {
    const res = await request(path, { cookie: member("alpha") });
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("answers 401 without a session", async () => {
    expect((await request("/api/messages/msg_alpha/raw")).status).toBe(401);
  });
});

const api = async (query: Record<string, string>, org: string) => {
  const res = await request(`/api/messages?${new URLSearchParams(query)}`, { cookie: member(org) });
  return {
    res,
    body: (await res.json()) as {
      messages: { id: string; subject: string }[];
      next: string | null;
    },
  };
};

describe("inbox search, filter and older pages", () => {
  const total = PAGE_SIZE + 3;

  beforeAll(async () => {
    await seed("gamma");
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
    const { inbox } = await page("/inbox", "gamma");
    expect(inbox.messages).toHaveLength(PAGE_SIZE);
    const { res, body } = await api({ before: inbox.next }, "gamma");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(body.next).toBeNull();
    const ids = [...inbox.messages, ...body.messages].map((m: { id: string }) => m.id);
    expect(new Set(ids).size).toBe(total);
  });

  it("finds mail by subject, sender name or address, ignoring case, with no wildcards", async () => {
    const subjects = async (q: string) =>
      (await api({ q }, "gamma")).body.messages.map((m) => m.subject);
    expect(await subjects("  secret GAMMA ")).toEqual(["Secret gamma"]);
    expect(await subjects("sender@example")).toEqual(["Secret gamma"]);
    expect(await subjects("report 7 100%")).toEqual(["Report 7 100% done"]);
    expect(await subjects("100_")).toEqual([]);
    expect(await subjects("weekly news")).toHaveLength(PAGE_SIZE);
    const { inbox } = await page(`/inbox?q=${"x".repeat(MAX_QUERY_CHARS + 50)}`, "gamma");
    expect(inbox.q).toHaveLength(MAX_QUERY_CHARS);
  });

  it("combines the agent filter with the search", async () => {
    expect((await api({ agent: "bot-gamma" }, "gamma")).body.messages).toHaveLength(1);
    expect((await api({ agent: "bot-gamma", q: "report" }, "gamma")).body.messages).toEqual([]);
    const { inbox } = await page("/inbox?agent=second&q=report", "gamma");
    expect(inbox).toMatchObject({ agentFilter: "second", q: "report" });
    expect(
      (await api({ agent: "second", q: "report", before: inbox.next }, "gamma")).body.messages,
    ).toHaveLength(total - 1 - PAGE_SIZE);
  });

  it("never returns another workspace's mail through a search, filter or cursor", async () => {
    const cursor = (await page("/inbox", "gamma")).inbox.next as string;
    const queries: Record<string, string>[] = [
      { q: "gamma" },
      { q: "report" },
      { agent: "second" },
      { before: cursor },
    ];
    for (const query of queries) {
      const { body } = await api(query, "alpha");
      expect(JSON.stringify(body), JSON.stringify(query)).not.toMatch(/gamma|Report/);
    }
    expect((await api({}, "unlinked")).body).toEqual({ messages: [], next: null });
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
      expect((await page("/inbox", "alpha")).inbox.deliveryOn).toBe(on);
      expect((await page("/", "alpha")).home.deliveryOn).toBe(on);
    }
  });

  it("lists the workspace's own agents for the console search", async () => {
    const { console } = await page("/settings", "alpha");
    expect(console.agents.map((a: { slug: string }) => a.slug)).toContain("bot-alpha");
    expect(JSON.stringify(console)).not.toMatch(/beta|gamma/);
  });
});

describe("one person, two workspaces", () => {
  const both = (org: string, ttlSeconds?: number) =>
    sessionToken(
      {
        sub: "user_both",
        email: "both@example.com",
        first_name: "Bo",
        last_name: "Th",
        o: { id: `org_${org}`, rol: "admin" },
      },
      ttlSeconds,
    );
  const read = async (path: string, org: string) =>
    (await request(path, { cookie: both(org), document: true })).text();

  it("shows, downloads and writes only in the active one", async () => {
    for (const [active, other] of [
      ["beta", "alpha"],
      ["alpha", "beta"],
    ] as const) {
      for (const path of [
        "/",
        "/agents",
        `/agents/bot-${other}`,
        `/inbox?message=msg_${other}&agent=bot-${other}`,
        "/settings",
      ]) {
        const body = await read(path, active);
        expect(body).toContain(`Name ${active}`);
        expect(body).not.toMatch(
          new RegExp(`Name ${other}|Secret ${other}|Body of ${other}|\\.${other}@`),
        );
      }
      for (const file of [
        `/api/messages/msg_${other}/raw`,
        `/api/messages/msg_${other}/attachments/att_${other}`,
      ]) {
        expect((await request(file, { cookie: both(active) })).status).toBe(404);
      }
      expect(
        (await request(`/api/messages/msg_${active}/raw`, { cookie: both(active) })).status,
      ).toBe(200);
    }
  });

  it("adds an agent to the active one", async () => {
    const res = await request("/api/agents", {
      cookie: both("beta"),
      method: "POST",
      headers: { origin: TEST_ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ firstName: "Second", lastName: "Home", slug: "second-home" }),
    });
    expect(await res.json()).toMatchObject({
      agent: { address: "second-home.beta@mail.agenticid.cloud" },
    });
    const [added] = await db.select().from(agents).where(eq(agents.slug, "second-home"));
    expect(added?.workspaceId).toBe("ws_beta");
    await db.delete(mailboxes).where(eq(mailboxes.agentId, added!.id));
    await db.delete(agents).where(eq(agents.id, added!.id));
  });

  // Removal reaches the app with the next session token: Clerk issues one without the organization.
  it("stops once the old session token has expired", async () => {
    expect(
      (await request("/api/messages/msg_beta/raw", { cookie: both("beta", -120) })).status,
    ).toBe(401);
  });
});

describe("sent mail in the console inbox (issue #32)", () => {
  beforeAll(async () => {
    await seed("sigma");
    await db.insert(messages).values({
      id: "msg_sigma_out",
      workspaceId: "ws_sigma",
      agentId: "ag_sigma",
      mailboxId: "mb_sigma",
      envelopeFrom: "bot-sigma.sigma@mail.agenticid.cloud",
      envelopeTo: "sender@example.com",
      fromAddress: "bot-sigma.sigma@mail.agenticid.cloud",
      fromName: "Bot sigma",
      subject: "Re: Secret sigma",
      sizeBytes: 10,
      rawKey: "sent/sigma.json",
      direction: "out",
      threadId: "msg_sigma",
      toJson: JSON.stringify([{ address: "sender@example.com", name: "The Sender" }]),
      receivedAt: new Date(createdAt.getTime() + 60_000),
    });
    await storage.put(
      "sent/sigma.json",
      new TextEncoder().encode(JSON.stringify({ text: "We will pay on Friday." })),
    );
  });

  it("lists sent and received mail together, newest first", async () => {
    const { inbox } = await page("/inbox", "sigma");
    expect(
      inbox.messages.map((m: { id: string; direction: string }) => [m.id, m.direction]),
    ).toEqual([
      ["msg_sigma_out", "out"],
      ["msg_sigma", "in"],
    ]);
    expect(inbox.messages[0]).toMatchObject({
      toName: "The Sender",
      toAddress: "sender@example.com",
      agent: { slug: "bot-sigma" },
    });
  });

  it("finds sent mail by its recipient", async () => {
    const { inbox } = await page("/inbox?q=the%20sender", "sigma");
    expect(inbox.messages.map((m: { id: string }) => m.id)).toEqual(["msg_sigma_out"]);
  });

  it("opens a sent message with its text, recipients and the whole conversation, and offers no raw download", async () => {
    const { inbox } = await page("/inbox?message=msg_sigma_out", "sigma");
    expect(inbox.selected).toMatchObject({
      body: "We will pay on Friday.",
      rawHref: null,
      recipients: [{ address: "sender@example.com", name: "The Sender" }],
    });
    expect(inbox.selected.conversation.map((m: { id: string }) => m.id)).toEqual([
      "msg_sigma",
      "msg_sigma_out",
    ]);
    expect(
      (await request("/api/messages/msg_sigma_out/raw", { cookie: member("sigma") })).status,
    ).toBe(404);
    const received = (await page("/inbox?message=msg_sigma", "sigma")).inbox.selected;
    expect(received.conversation.map((m: { id: string }) => m.id)).toEqual([
      "msg_sigma",
      "msg_sigma_out",
    ]);
  });

  it("does not show another workspace's conversation", async () => {
    const { inbox } = await page("/inbox?message=msg_sigma_out", "alpha");
    expect(inbox.selected).toBeNull();
  });
});

describe("audit log names", () => {
  it("shows people, agents, keys and teams by name, and falls back to the id for what is gone", async () => {
    await seed("named");
    const at = (minutes: number) => new Date(createdAt.getTime() + minutes * 60_000);
    await db.insert(users).values({
      id: "us_named",
      clerkUserId: "user_named",
      email: "gina@example.com",
      firstName: "Gina",
      lastName: "Gamma",
      createdAt,
      updatedAt: createdAt,
    });
    await db.insert(apiKeys).values({
      id: "key_named",
      workspaceId: "ws_named",
      agentId: "ag_named",
      hash: "hash-named",
      prefix: "aid_ab12",
      scopes: "mail:read",
      createdAt,
    });
    const row = (
      n: number,
      actorType: "agent" | "member",
      actorId: string,
      action: string,
      targetType: string,
      targetId: string,
    ) => ({
      id: `au_named_${n}`,
      workspaceId: "ws_named",
      actorType,
      actorId,
      action,
      targetType,
      targetId,
      createdAt: at(n),
    });
    await db
      .insert(auditLog)
      .values([
        row(1, "member", "us_named", "agent.created", "agent", "ag_named"),
        row(2, "member", "us_named", "api_key.issued", "api_key", "key_named"),
        row(3, "agent", "ag_named", "workspace.created", "workspace", "ws_named"),
        row(4, "member", "us_gone", "agent.created", "agent", "ag_gone"),
      ]);
    const { settings } = await page("/settings", "named");
    const byId = Object.fromEntries(
      settings.audit.map((a: { id: string; actor: string; target: string }) => [a.id, a]),
    );
    expect(byId.au_named_1).toMatchObject({ actor: "Gina Gamma", target: "agent Bot named" });
    expect(byId.au_named_2).toMatchObject({
      actor: "Gina Gamma",
      target: "key aid_ab12… (Bot named)",
    });
    expect(byId.au_named_3).toMatchObject({ actor: "agent Bot named", target: "team Name named" });
    expect(byId.au_named_4).toMatchObject({ actor: "a team member", target: "agent ag_gone" });
  });
});

describe("independent console reads", () => {
  const headers = { "x-console-shell": "1" };
  const part = (name: string, query = "", cookie = member("alpha")) =>
    request(`/api/console${query}`, { cookie, headers: { "x-console-part": name } });
  it.each([
    "",
    "/inbox",
    "/settings",
    "/agents",
    "/keys",
    "/tasks",
    "/calendar",
    "/databases",
    "/repositories",
    "/drive",
    "/search",
  ])("serves a guarded shell for %s", async (path) => {
    const res = await request(`/api/console${path}`, { cookie: member("alpha"), headers });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const data = await res.text();
    expect(data).toContain('"progressive":true');
    expect(data).not.toContain("Secret alpha");
    if (!["/tasks", "/calendar", "/drive", "/databases"].includes(path)) {
      expect(data).not.toContain("bot-alpha");
    }
  });
  it("keeps old clients working and refuses unsigned or mismatched reads", async () => {
    expect((await request("/api/console", { headers })).status).toBe(302);
    expect(
      (await request("/api/console", { headers: { "x-console-part": "counts" } })).status,
    ).toBe(401);
    expect(
      (
        await request("/api/console", {
          cookie: member("alpha"),
          headers: { "x-console-part": "counts", "x-console-org": "org_beta" },
        })
      ).status,
    ).toBe(403);
    expect((await part("unknown")).status).toBe(400);
    expect((await part("directory", "?offset=-1")).status).toBe(400);
    for (const name of ["people", "keys"]) expect((await part(name)).status).toBe(403);
  });
  it("only returns the requested section within the selected workspace", async () => {
    const admin = sessionToken({
      sub: "user_alpha",
      email: "member@alpha.example",
      o: { id: "org_alpha", rol: "admin" },
    });
    for (const name of [
      "counts",
      "days",
      "total",
      "storage",
      "busiest",
      "activity",
      "audit",
      "domain",
      "people",
      "keys",
      "org",
      "agent",
      "reports",
      "directory",
      "message",
    ]) {
      const res = await part(name, "?slug=bot-alpha&message=msg_alpha", admin);
      expect(res.status, name).toBe(200);
      expect(res.headers.get("cache-control")).toContain("no-store");
      const body = await res.text();
      expect(body).not.toContain("beta");
      expect(body).not.toContain('"shared"');
      if (name === "message") expect(body).toContain("Body of alpha.");
      if (name === "agent") {
        expect(JSON.parse(body)).toMatchObject([{ slug: "bot-alpha", messageCount: 1 }]);
      }
    }
    expect(await (await part("message", "?message=msg_beta")).json()).toBeNull();
    expect(await (await part("agent", "?slug=bot-beta")).json()).toEqual([]);
  });
});

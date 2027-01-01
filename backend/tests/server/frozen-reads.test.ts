import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import * as schema from "@schema";
import { getTableName, is, Table } from "drizzle-orm";
import { Hono } from "hono";
import { expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { apiDocument } from "@/server/api/app";
import { useStore } from "@/server/databases/store";
import { memoryStore, useStore as useDrive } from "@/server/drive/store";
import { tools } from "@/server/mcp/tools";
import { useRepoStorage } from "@/server/repos/backend";

import hosts from "../../middleware/00.hosts";
import clerk from "../../middleware/01.clerk";
import { request, TEST_ORIGIN } from "../support/app";
import { sessionToken, testEnv } from "../support/clerk";
import { artifactsSimulator, git, gitHttpServer } from "../support/git-server";
import { memoryD1 } from "../support/memory-d1";
import { objects } from "../support/storage";
import { api, seedWorld } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);
vi.mock("@/server/clerk-orgs", () => ({
  accountEnabled: async () => true,
  memberClerkIds: async () => [],
  organizationIdsOf: async () => ["org_read"],
}));

async function snapshot() {
  const result = new Map<string, string[]>();
  for (const table of Object.values(schema)) {
    if (!is(table, Table)) continue;
    const rows = await db.select().from(table as never);
    result.set(getTableName(table), rows.map((row) => JSON.stringify(row)).sort());
  }
  expect(result.size).toBe(42);
  return result;
}

// Mount every GET export, including handlers omitted from the ordinary test harness.
const modules = import.meta.glob<{ GET?: (c: never) => unknown }>("../../routes/**/*.ts", {
  eager: true,
});
it("freezes all 42 tables across every GET, read-only MCP tool and a real git fetch", async () => {
  const artifacts = await artifactsSimulator();
  const http = await gitHttpServer();
  const dir = await mkdtemp(join(tmpdir(), "paused-fetch-"));
  const state = testEnv as typeof testEnv & { CUTOVER_READ_ONLY?: string };
  const customer = memoryD1();
  useRepoStorage(artifacts.storage);
  useStore(customer);
  useDrive(memoryStore());
  try {
    const w = await seedWorld();
    const { boss, workspaceId } = w;
    const cookie = sessionToken({
      azp: TEST_ORIGIN,
      sub: "user_read",
      email: "reader@example.com",
      o: { id: "org_read", rol: "admin" },
    });
    await db
      .update(schema.workspaces)
      .set({ clerkOrgId: "org_read" })
      .where(eq(schema.workspaces.id, workspaceId));
    expect((await request("/api/me", { cookie })).status).toBe(200);
    const post = async (url: string, body: unknown) => {
      const res = await api(boss, "POST", `/v1/${url}`, body);
      expect(res.ok, url).toBe(true);
      return res.data;
    };
    const repo = (await post("repos", { name: "paused" })).repository.id;
    const secret = (await post(`repos/${repo}/tokens`, { scope: "write" })).secret;
    const remote = `${http.url}/git/${repo}/paused.git`;
    async function run(...args: string[]) {
      const r = await git(dir, secret, ...args);
      expect(r.ok, r.output).toBe(true);
    }
    await run("init", "-b", "main");
    await writeFile(join(dir, "readme"), "hello");
    await run("add", "readme");
    await run("commit", "-m", "First");
    await run("push", remote, "HEAD:main");
    const database = (await post("databases", { name: "Orders" })).database.id;
    const rows = `databases/${database}/tables/requests/rows`;
    await post(`databases/${database}/tables`, {
      key: "requests",
      fields: [{ name: "title", type: "short_text" }],
    });
    const row = (await post(rows, { data: { title__text: "Review" } })).row.id;
    const list = (await post("tasks/lists", { name: "Launch" })).list.id;
    const task = (await post("tasks", { list, title: "Invoice review" })).task.id;
    const team = (await post("teams", { name: "Crew" })).team.id;
    const event = (
      await post("calendar/events", {
        title: "Standup",
        start: "2026-12-14T09:00:00Z",
        end: "2026-12-14T09:30:00Z",
      })
    ).event.id;
    const drive = (await post("drives", { name: "Research" })).drive.id;
    const uploaded = await request(`/v1/drives/${drive}/files?name=notes.txt`, {
      method: "POST",
      bearer: boss.key,
      body: "hello",
      headers: { "content-type": "text/plain" },
    });
    const nodeId = ((await uploaded.json()) as { node: { id: string } }).node.id;
    const message = "msg_read";
    const attachmentId = "att_read";
    const ref = `task/${task}`;
    await db.insert(schema.messages).values({
      id: message,
      workspaceId,
      agentId: boss.id,
      mailboxId: `mb_${boss.id}`,
      threadId: message,
      envelopeFrom: "sender@example.com",
      envelopeTo: "boss@example.com",
      fromAddress: "sender@example.com",
      subject: "Invoice",
      sizeBytes: 5,
      rawKey: "mail",
      attachmentCount: 1,
      receivedAt: new Date(),
    });
    await db.insert(schema.attachments).values({
      id: attachmentId,
      workspaceId,
      messageId: message,
      filename: "hello.txt",
      contentType: "text/plain",
      sizeBytes: 5,
      r2Key: "file",
    });
    objects.set("file", new TextEncoder().encode("hello"));
    objects.set("mail", new TextEncoder().encode("Subject: Invoice\r\n\r\nhello"));
    await db.update(schema.apiKeys).set({ lastUsedAt: null });
    await db.update(schema.repoTokens).set({ lastUsedAt: null });
    const before = await snapshot();
    const customerData = () =>
      [...customer.databases.values()].map(({ sqlite }) =>
        sqlite
          .prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name")
          .all()
          .map(({ name }) => [
            name,
            sqlite.prepare(`SELECT * FROM "${String(name).replaceAll('"', '""')}"`).all(),
          ]),
      );
    const previous = customerData();
    const errors = vi.spyOn(console, "error");
    state.CUTOVER_READ_ONLY = "on";
    const ids: Record<string, string> = {
      databases: database,
      teams: team,
      agents: boss.id,
      repos: repo,
      drives: drive,
      lists: list,
      tasks: task,
      events: event,
      messages: message,
      threads: message,
    };
    const values: Record<string, string> = {
      nodeId,
      attachmentId,
      row,
      table: "requests",
      field: "title__text",
      slug: "boss",
      ref,
    };
    function fill(pattern: string) {
      const url = pattern.replaceAll(/\{(\w+)\}/g, (_match, k: string, i: number) =>
        k === "id"
          ? (ids[
              pattern
                .slice(0, i - 1)
                .split("/")
                .pop()!
            ] ?? "missing")
          : (values[k] ?? "missing"),
      );
      if (url.endsWith("/search")) {
        return `${url}?query=invoice${url.startsWith("/api/") ? "&agent=boss" : ""}`;
      }
      if (url.includes("/items/")) return `${url}?ref=${encodeURIComponent(ref)}`;
      if (/^\/api\/(drives|databases|tasks)$/.test(url)) return `${url}?agent=boss`;
      if (url.includes("/repos/") && /\/(content|file)$/.test(url)) return `${url}?path=readme`;
      if (url.endsWith("/events")) return `${url}?from=2026-12-10&to=2026-12-20`;
      if (url.endsWith("/availability")) return `${url}?slug=test-check`;
      return url;
    }
    const files = Object.entries(modules).filter(([, m]) => m.GET);
    expect(files.length).toBeGreaterThanOrEqual(60);
    const paths = Object.entries(apiDocument().paths ?? {})
      .filter(([, v]) => v.get)
      .map(([p]) => fill(p));
    const mirrors = paths
      .filter((p) =>
        /^\/v1\/(teams|agents|tasks|databases|drives|repos|invitations|items|workspace|calendar|search)\b/.test(
          p,
        ),
      )
      .map((p) => `${p.replace("/v1/", "/api/") + (p.includes("?") ? "&" : "?")}agent=boss`);
    for (const [file, mod] of files) {
      const route = file.slice("../../routes".length).replace(/(\/index)?\.ts$/, "");
      const pattern = route.replaceAll(/\[\.\.\.\w+\]/g, "*").replaceAll(/\[(\w+)\]/g, ":$1");
      const app = new Hono()
        .use("*", hosts as never)
        .use("*", clerk as never)
        .get(pattern, async (c) => {
          const result = await mod.GET!(c as never);
          return result instanceof Response ? result : c.json(result ?? null);
        });
      expect(app.routes.at(-1)?.method).toBe("GET");
      const base = pattern.split("/*")[0]!;
      const targets =
        pattern === "/v1/*"
          ? [...paths, "/v1/openapi.json"]
          : pattern === "/git/*"
            ? [`/git/${repo}/paused.git/info/refs?service=git-upload-pack`]
            : pattern.includes("*")
              ? mirrors.filter((p) => p.startsWith(`${base}/`))
              : [];
      if (targets.length === 0) {
        targets.push(
          fill(route.replaceAll(/\[\.\.\.\w+\]/g, "agent/boss").replaceAll(/\[(\w+)\]/g, "{$1}")),
        );
      }
      for (const url of targets) {
        const headers: Record<string, string> =
          url.startsWith("/v1/") || url === "/mcp"
            ? { authorization: `Bearer ${boss.key}` }
            : url.startsWith("/git/")
              ? { authorization: "Basic " + btoa("git:" + secret) }
              : {
                  cookie:
                    "__session=" +
                    cookie +
                    "; __client_uat=" +
                    (Math.floor(Date.now() / 1000) - 10),
                };
        const response = await app.request(TEST_ORIGIN + url, { headers });
        if (url === "/api/search?query=invoice&agent=boss") expect(response.ok).toBe(true);
        expect(response.status, url).toBeLessThan(500);
        if (
          [
            "/v1/search?",
            `/v1/databases/${database}/usage`,
            "/v1/me/messages",
            "/git/",
            "/api/health",
          ].some((p) => url.startsWith(p))
        ) {
          expect(response.ok, url).toBe(true);
        }
        await response.arrayBuffer();
      }
    }
    const args: Record<string, object> = {
      whoami: {},
      list_messages: {},
      get_message: { id: message },
      list_threads: {},
      get_thread: { id: message },
      get_attachment: { id: message, attachmentId },
      search: { query: "invoice" },
      resolve_item: { ref },
      list_item_comments: { ref },
    };
    const readers = tools.filter((t) => t.annotations.readOnlyHint);
    for (const { name } of readers) {
      expect(args[name], name).toBeDefined();
      const res = await request("/mcp", {
        method: "POST",
        bearer: boss.key,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          method: "tools/call",
          id: 1,
          params: { name, arguments: args[name] },
        }),
      });
      expect(await res.json(), name).toMatchObject({ result: { isError: false } });
    }
    // A fresh object store forces a real upload-pack POST, not just remote discovery.
    await run("init", "empty");
    await run("-C", "empty", "fetch", remote, "main");
    await run("-C", "empty", "cat-file", "-e", "FETCH_HEAD:readme");
    expect(await snapshot()).toEqual(before);
    expect(customerData()).toEqual(previous);
    expect(errors).not.toHaveBeenCalled();
    console.log(
      "unchanged: 42 tables,",
      files.length,
      "GET exports,",
      paths.length,
      "OpenAPI reads,",
      readers.length,
      "MCP reads and Git fetch",
    );
  } finally {
    delete state.CUTOVER_READ_ONLY;
    vi.restoreAllMocks();
    useRepoStorage(undefined);
    useStore(null);
    useDrive(null);
    http.server.close();
    await artifacts.close();
    await rm(dir, { recursive: true, force: true });
  }
}, 60_000);

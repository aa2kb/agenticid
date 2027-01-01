import { mkdtemp, rm, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * Repository parity (issue #212): one scenario, allowed and refused, run through the HTTP API, the real CLI and the
 * console API, must give identical traces. API and CLI act as agents, the console as signed-in people; both kinds are
 * named by their part (owner, member, stranger), so only real differences in behaviour show.
 */
import { agents, users, workspaces } from "@schema";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { apiDocument } from "@/server/api/app";

import { request, TEST_ORIGIN } from "../support/app";
import { sessionToken } from "../support/clerk";
import { artifactsSimulator, git, gitHttpServer } from "../support/git-server";
import { installRepoStorage } from "../support/stores";
import { api, cli, seedWorld } from "../support/teams-world";
import type { Outcome, World } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);
const orgMembers = vi.hoisted(() => new Map<string, string[]>());
vi.mock("@/server/clerk-orgs", () => ({
  accountEnabled: async () => true,
  memberClerkIds: async (orgId: string) => orgMembers.get(orgId) ?? [],
  organizationIdsOf: async (clerkUserId: string) =>
    [...orgMembers].filter(([, ids]) => ids.includes(clerkUserId)).map(([org]) => org),
}));

type Actor = { id: string; type: "agent" | "user"; key: string; cookie: string };
type Grant = { subjectType: "agent" | "user"; subjectId: string; role: string };
type Surface = {
  list: (who: Actor, scope?: string) => Promise<Outcome>;
  create: (who: Actor, name: string, description?: string) => Promise<Outcome>;
  get: (who: Actor, id: string) => Promise<Outcome>;
  connect: (who: Actor, id: string) => Promise<Outcome>;
  branches: (who: Actor, id: string) => Promise<Outcome>;
  files: (who: Actor, id: string, ref?: string) => Promise<Outcome>;
  content: (who: Actor, id: string, file: string) => Promise<Outcome>;
  file: (who: Actor, id: string, file: string) => Promise<Outcome>;
  commits: (who: Actor, id: string) => Promise<Outcome>;
  commit: (who: Actor, id: string, sha: string) => Promise<Outcome>;
  access: (who: Actor, id: string) => Promise<Outcome>;
  candidates: (who: Actor, id: string) => Promise<Outcome>;
  grant: (who: Actor, id: string, grant: Grant) => Promise<Outcome>;
  update: (who: Actor, id: string, grantId: string, role: string) => Promise<Outcome>;
  revoke: (who: Actor, id: string, grantId: string) => Promise<Outcome>;
  tokens: (who: Actor, id: string) => Promise<Outcome>;
  mint: (who: Actor, id: string, scope: string, expiresIn?: number) => Promise<Outcome>;
  unmint: (who: Actor, id: string, tokenId: string) => Promise<Outcome>;
  activity: (who: Actor, id: string) => Promise<Outcome>;
};

const q = (o: Record<string, string | undefined>) => {
  const params = new URLSearchParams(
    Object.entries(o).filter((e): e is [string, string] => e[1] !== undefined),
  );
  return params.size > 0 ? `?${params}` : "";
};

/** The HTTP API and the console API are the same paths under /v1 and /api. */
function http(
  base: "/v1" | "/api",
  send: (who: Actor, method: string, url: string, body?: unknown) => Promise<Outcome>,
): Surface {
  const repo = (id: string) => `${base}/repos/${id}`;
  return {
    list: (who, scope) => send(who, "GET", `${base}/repos${q({ scope })}`),
    create: (who, name, description) =>
      send(who, "POST", `${base}/repos`, { name, ...(description ? { description } : {}) }),
    get: (who, id) => send(who, "GET", repo(id)),
    connect: (who, id) => send(who, "GET", `${repo(id)}/connection`),
    branches: (who, id) => send(who, "GET", `${repo(id)}/branches`),
    files: (who, id, ref) => send(who, "GET", `${repo(id)}/files${q({ ref })}`),
    content: async (who, id, file) => {
      const response = await request(`${repo(id)}/content${q({ path: file })}`, {
        cookie: who.cookie,
        bearer: who.key,
        headers: { range: "bytes=0-2" },
      });
      if (!response.ok) {
        return {
          ok: false,
          code: ((await response.json()) as { error: { code: string } }).error.code,
          data: null,
        };
      }
      expect(response.status).toBe(206);
      expect(await response.text()).toBe("# W");
      expect(response.headers.get("content-security-policy")).toContain("sandbox");
      return { ok: true, code: null, data: { file } };
    },
    file: (who, id, file) => send(who, "GET", `${repo(id)}/file${q({ path: file })}`),
    commits: (who, id) => send(who, "GET", `${repo(id)}/commits`),
    commit: (who, id, sha) => send(who, "GET", `${repo(id)}/commits/${sha}`),
    access: (who, id) => send(who, "GET", `${repo(id)}/access`),
    candidates: (who, id) => send(who, "GET", `${repo(id)}/access/candidates`),
    grant: (who, id, grant) => send(who, "POST", `${repo(id)}/access`, grant),
    update: (who, id, grantId, role) =>
      send(who, "PATCH", `${repo(id)}/access/${grantId}`, { role }),
    revoke: (who, id, grantId) => send(who, "DELETE", `${repo(id)}/access/${grantId}`),
    tokens: (who, id) => send(who, "GET", `${repo(id)}/tokens`),
    mint: (who, id, scope, expiresIn) =>
      send(who, "POST", `${repo(id)}/tokens`, {
        scope,
        ...(expiresIn === undefined ? {} : { expiresIn }),
      }),
    unmint: (who, id, tokenId) => send(who, "DELETE", `${repo(id)}/tokens/${tokenId}`),
    activity: (who, id) => send(who, "GET", `${repo(id)}/activity`),
  };
}

const viaApi = http("/v1", (who, method, url, body) => api(who, method, url, body));
const viaConsole = http("/api", async (who, method, url, body) => {
  const response = await request(url, {
    cookie: who.cookie,
    method: method === "GET" ? undefined : (method as "POST"),
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      origin: TEST_ORIGIN,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
  });
  const data = (await response.json()) as any;
  return { ok: response.ok, code: response.ok ? null : data.error.code, data };
});
const viaCli: Surface = {
  list: (who, scope) => cli(who, "repos", "list", ...(scope ? ["--scope", scope] : [])),
  create: (who, name, description) =>
    cli(who, "repos", "create", name, ...(description ? ["--description", description] : [])),
  get: (who, id) => cli(who, "repos", "get", id),
  connect: (who, id) => cli(who, "repos", "connect", id),
  branches: (who, id) => cli(who, "repos", "branches", "list", id),
  files: (who, id, ref) => cli(who, "repos", "files", "list", id, ...(ref ? ["--ref", ref] : [])),
  content: (who, id, file) =>
    cli(who, "repos", "download", id, "--path", file, "--range", "bytes=0-2", "--out", file),
  file: (who, id, file) => cli(who, "repos", "files", "get", id, file),
  commits: (who, id) => cli(who, "repos", "commits", "list", id),
  commit: (who, id, sha) => cli(who, "repos", "commits", "get", id, sha),
  access: (who, id) => cli(who, "repos", "access", "list", id),
  candidates: (who, id) => cli(who, "repos", "access", "candidates", id),
  grant: (who, id, grant) =>
    cli(
      who,
      "repos",
      "access",
      "grant",
      id,
      `--${grant.subjectType}`,
      grant.subjectId,
      "--role",
      grant.role,
    ),
  update: (who, id, grantId, role) =>
    cli(who, "repos", "access", "update", id, grantId, "--role", role),
  revoke: (who, id, grantId) => cli(who, "repos", "access", "revoke", id, grantId),
  tokens: (who, id) => cli(who, "repos", "tokens", "list", id),
  mint: (who, id, scope, expiresIn) =>
    cli(
      who,
      "repos",
      "tokens",
      "create",
      id,
      "--scope",
      scope,
      ...(expiresIn === undefined ? [] : ["--expires-in", String(expiresIn)]),
    ),
  unmint: (who, id, tokenId) => cli(who, "repos", "tokens", "revoke", id, tokenId),
  activity: (who, id) => cli(who, "repos", "activity", id),
};

let simulator: Awaited<ReturnType<typeof artifactsSimulator>>;
let server: { url: string; server: Server };
let dir: string;

beforeAll(async () => {
  simulator = await artifactsSimulator();
  installRepoStorage(simulator.storage);
  server = await gitHttpServer();
  dir = await mkdtemp(path.join(tmpdir(), "agenticid-parity-"));
}, 60_000);

afterAll(async () => {
  installRepoStorage(null);
  server.server.close();
  await simulator.close();
  await rm(dir, { recursive: true, force: true });
});

type Cast = { world: World; owner: Actor; member: Actor; stranger: Actor };

/** A workspace with three agents and three signed-in people: an owner, a member to share with, and a stranger. */
async function cast(kind: "agent" | "user"): Promise<Cast> {
  const world = await seedWorld();
  const org = `org_${world.suffix}`;
  await db.update(workspaces).set({ clerkOrgId: org }).where(eq(workspaces.id, world.workspaceId));
  const actors: Actor[] = [];
  for (const [agent, part] of [
    [world.ann, "owner"],
    [world.bob, "member"],
    [world.cy, "stranger"],
  ] as const) {
    if (kind === "agent") {
      await db.update(agents).set({ displayName: part }).where(eq(agents.id, agent.id));
      actors.push({ id: agent.id, type: "agent", key: agent.key, cookie: "" });
    } else {
      const email = `${part}.${world.suffix}@example.com`;
      const clerkUserId = `user_${part}_${world.suffix}`;
      const cookie = sessionToken(
        { sub: clerkUserId, email, first_name: part, o: { id: org } },
        600,
      );
      orgMembers.set(org, [...(orgMembers.get(org) ?? []), clerkUserId]);
      expect((await request("/api/repos", { cookie })).status).toBe(200);
      const [user] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.clerkUserId, clerkUserId));
      actors.push({ id: user!.id, type: "user", key: "", cookie });
    }
  }
  return { world, owner: actors[0]!, member: actors[1]!, stranger: actors[2]! };
}

async function scenario(s: Surface, { world, owner, member, stranger }: Cast) {
  const trace: { step: string; code: string | null; data: unknown }[] = [];
  const names = new Map<string, string>([
    [owner.id, "<owner>"],
    [member.id, "<member>"],
    [stranger.id, "<stranger>"],
  ]);
  const seen = new Map<string, string>();
  const stable = (text: string) =>
    [...names]
      .reduce((out, [id, part]) => out.split(id).join(part), text)
      .split(world.suffix)
      .join("W")
      .replaceAll(
        /\b(?:rp|rg|rt|rv|ag|us|tm)_[A-Za-z0-9_-]{8,}\b|\b[0-9a-f]{40}\b|ia_git_[A-Za-z0-9_-]+|…[A-Za-z0-9_-]{4}\b/g,
        (id) =>
          seen.has(id) ? seen.get(id)! : (seen.set(id, `<${seen.size + 1}>`), seen.get(id)!),
      );
  const walk = (value: unknown, key = ""): unknown => {
    if (key === "avatar") {
      if (owner.type === "agent") {
        expect(value).toMatchObject({ shape: "cloud", eyes: "round", color: "blue" });
      } else expect(value).toBeNull();
      return "<avatar>";
    }
    if (Array.isArray(value)) {
      // Events of the same millisecond have no fixed order.
      const items = value.map((v) => walk(v, key));
      return key === "events" || key === "tokens"
        ? items.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
        : items;
    }
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, k)]));
    }
    if (value === null) return null;
    if (/(At|^at)$/.test(key)) return "<time>";
    if (key === "type" || key === "subjectType") {
      return value === "user" || value === "agent" ? "identity" : value;
    }
    if (key === "prefix") return "<prefix>";
    return typeof value === "string" ? stable(value) : value;
  };
  /** Records what a step did: the refusal's code, or the answer. */
  const step = async (
    name: string,
    run: Promise<Outcome>,
    keep: (data: any) => unknown = (d) => d,
  ) => {
    const answer = await run;
    trace.push({ step: name, code: answer.code, data: answer.ok ? walk(keep(answer.data)) : null });
    return answer.data;
  };

  const { repository } = await step(
    "create",
    s.create(owner, "warehouse-sync", "Nightly stock sync"),
  );
  const id = repository.id as string;
  await step("create: name taken", s.create(owner, "Warehouse-Sync"));
  await step("create: bad name", s.create(owner, "bad.git"));
  await step("list mine", s.list(owner, "mine"));
  await step("list shared, none", s.list(owner, "shared"));
  await step("get", s.get(owner, id));
  await step("connect", s.connect(owner, id));
  await step("files: empty", s.files(owner, id));
  await step("branches: empty", s.branches(owner, id));
  for (const [what, run] of [
    ["get", () => s.get(stranger, id)],
    ["connect", () => s.connect(stranger, id)],
    ["files", () => s.files(stranger, id)],
    ["mint", () => s.mint(stranger, id, "read")],
    ["access", () => s.access(stranger, id)],
    ["activity", () => s.activity(stranger, id)],
  ] as const) {
    await step(`stranger: ${what}`, run());
  }

  await step("mint: too short", s.mint(owner, id, "read", 59), () => null);
  const made = await step("mint write", s.mint(owner, id, "write", 3600));
  const secret = made.secret as string;
  const target = path.join(dir, `p-${owner.id}`);
  const remote = `${server.url}/git/${id}/warehouse-sync.git`;
  expect((await git(dir, secret, "clone", remote, target)).ok).toBe(true);
  await writeFile(path.join(target, "README.md"), "# Warehouse sync\n");
  for (const args of [
    ["checkout", "-B", "main"],
    ["add", "README.md"],
    ["commit", "-m", "Add README"],
  ]) {
    await git(target, secret, ...args);
  }
  const pushed = await git(target, secret, "push", "origin", "HEAD:main");
  expect(pushed.ok, pushed.output).toBe(true);

  await step("branches", s.branches(owner, id));
  const files = await step("files", s.files(owner, id));
  await step("files: unknown ref", s.files(owner, id, "nope"));
  await step("file", s.file(owner, id, "README.md"));
  await step("download", s.content(owner, id, "README.md"));
  await step("download denied", s.content(stranger, id, "README.md"));
  await step("file: missing", s.file(owner, id, "nope.txt"));
  await step("commits", s.commits(owner, id));
  await step("commit", s.commit(owner, id, files.commit.sha));
  await step("commit: missing", s.commit(owner, id, "0".repeat(40)));

  await step(
    "candidates",
    s.candidates(owner, id),
    (d) => [...d.agents, ...d.people].filter((c: any) => c.id === member.id).length,
  );
  const { grant } = await step(
    "grant read",
    s.grant(owner, id, { subjectType: member.type, subjectId: member.id, role: "read" }),
  );
  await step(
    "grant: nobody",
    s.grant(owner, id, {
      subjectType: member.type,
      subjectId: `${member.type === "agent" ? "ag" : "us"}_nobody_at_all`,
      role: "read",
    }),
  );
  await step("access", s.access(owner, id));
  await step("list shared", s.list(member, "shared"));
  await step("member: access", s.access(member, id));
  await step(
    "member: grant",
    s.grant(member, id, { subjectType: member.type, subjectId: stranger.id, role: "read" }),
  );
  await step("member: mint write refused", s.mint(member, id, "write"));
  const readToken = await step("member: mint read", s.mint(member, id, "read"));
  await step("member: tokens", s.tokens(member, id));
  await step("owner cannot revoke a member's token", s.unmint(owner, id, readToken.token.id));
  await step("update to write", s.update(owner, id, grant.id, "write"));
  await step("member: mint write", s.mint(member, id, "write"));
  await step("update to read", s.update(owner, id, grant.id, "read"));
  await step("member: tokens after downgrade", s.tokens(member, id));
  await step("member: revoke own", s.unmint(member, id, readToken.token.id));
  await step("revoke grant", s.revoke(owner, id, grant.id));
  await step("member: gone", s.get(member, id));
  await step("member: tokens gone", s.tokens(member, id));
  await step("activity", s.activity(owner, id), (d) => ({
    ...d,
    events: d.events.map((e: any) => ({ ...e, id: undefined })),
  }));
  return trace;
}

describe("Repositories behave the same from the API, the CLI and the console", () => {
  it("gives identical traces", async () => {
    const byApi = await scenario(viaApi, await cast("agent"));
    const byCli = await scenario(viaCli, await cast("agent"));
    const byConsole = await scenario(viaConsole, await cast("user"));
    expect(byCli).toEqual(byApi);
    expect(byConsole).toEqual(byApi);
    const codes = new Set(byApi.map((s) => s.code));
    for (const code of [
      "name_taken",
      "invalid_name",
      "not_found",
      "forbidden",
      "invalid_subject",
      "ref_not_found",
      "invalid_request",
    ]) {
      expect(codes).toContain(code);
    }
  }, 120_000);

  it("covers every public operation", () => {
    const doc = apiDocument() as unknown as { paths: Record<string, Record<string, unknown>> };
    const operations = Object.entries(doc.paths)
      .filter(([p]) => p.startsWith("/v1/repos"))
      .flatMap(([, methods]) => Object.keys(methods));
    expect(operations).toHaveLength(Object.keys(viaCli).length);
  });
});

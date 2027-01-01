import { mkdtemp, rm, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * Git repositories end to end (issue #212): the real `git` program over HTTP against the app and the Artifacts
 * simulator, with every way access can end, and the console acting as a signed-in person.
 */
import {
  agentTeamMembers,
  agentTeams,
  agents,
  auditLog,
  repoEvents,
  repoTokens,
  users,
  workspaces,
} from "@schema";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { and, db, eq } from "void/db";

import { request, TEST_ORIGIN } from "../support/app";
import { sessionToken } from "../support/clerk";
import { artifactsSimulator, git, gitHttpServer } from "../support/git-server";
import { installRepoStorage } from "../support/stores";
import { api, seedWorld } from "../support/teams-world";
import type { Person, World } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);
/** Who is in each Clerk organization, by org id. */
const orgMembers = vi.hoisted(() => new Map<string, string[]>());
vi.mock("@/server/clerk-orgs", () => ({
  accountEnabled: async () => true,
  memberClerkIds: async (orgId: string) => orgMembers.get(orgId) ?? [],
  organizationIdsOf: async (clerkUserId: string) =>
    [...orgMembers].filter(([, ids]) => ids.includes(clerkUserId)).map(([org]) => org),
}));

let w: World;
let other: World;
let simulator: Awaited<ReturnType<typeof artifactsSimulator>>;
let http: { url: string; server: Server };
let dir: string;

beforeAll(async () => {
  simulator = await artifactsSimulator();
  installRepoStorage(simulator.storage);
  http = await gitHttpServer();
  dir = await mkdtemp(path.join(tmpdir(), "agenticid-git-"));
  w = await seedWorld();
  other = await seedWorld();
}, 60_000);

afterAll(async () => {
  installRepoStorage(null);
  http.server.close();
  await simulator.close();
  await rm(dir, { recursive: true, force: true });
});

const remote = (repo: { id: string; name: string }) =>
  `${http.url}/git/${repo.id}/${repo.name}.git`;
const newRepo = async (who: Person, name: string) =>
  (await api(who, "POST", "/v1/repos", { name })).data.repository as { id: string; name: string };
const mint = async (who: { key: string }, repoId: string, scope: "read" | "write") =>
  api(who, "POST", `/v1/repos/${repoId}/tokens`, { scope });
const token = async (who: { key: string }, repoId: string, scope: "read" | "write") =>
  (await mint(who, repoId, scope)).data.secret as string;
const share = async (
  owner: Person,
  repoId: string,
  subjectType: string,
  subjectId: string,
  role: string,
) =>
  (await api(owner, "POST", `/v1/repos/${repoId}/access`, { subjectType, subjectId, role })).data
    .grant as { id: string };
/** Whether the server lets this token fetch, and push: asked over the wire, as `git` asks. */
const wire = async (repo: { id: string; name: string }, secret: string) => {
  const ask = async (service: string) =>
    (
      await request(`/git/${repo.id}/${repo.name}.git/info/refs?service=${service}`, {
        headers: { authorization: `Basic ${btoa(`git:${secret}`)}` },
      })
    ).status;
  return { fetch: await ask("git-upload-pack"), push: await ask("git-receive-pack") };
};
let clones = 0;
const clone = async (repo: { id: string; name: string }, secret: string | null) => {
  const target = path.join(dir, `clone-${++clones}`);
  const result = await git(dir, secret, "clone", remote(repo), target);
  return { ...result, target };
};
const commit = async (cwd: string, secret: string, file: string, text: string, message: string) => {
  await writeFile(path.join(cwd, file), text);
  await git(cwd, secret, "add", file);
  await git(cwd, secret, "commit", "-m", message);
  return git(cwd, secret, "push", "origin", "HEAD:main");
};

describe("a repository and real Git", () => {
  let repo: { id: string; name: string };
  let owner: string;
  let work: string;

  it("starts private and empty, and clones, pushes, fetches and pulls with the owner's own token", async () => {
    repo = await newRepo(w.ann, "warehouse-sync");
    expect((await api(w.ann, "GET", `/v1/repos/${repo.id}`)).data.repository).toMatchObject({
      role: "owner",
      shared: false,
      defaultBranch: "main",
      url: `https://app.agenticid.cloud/repositories/${repo.id}`,
      cloneUrl: `${TEST_ORIGIN}/git/${repo.id}/warehouse-sync.git`,
    });
    expect((await api(w.bob, "GET", `/v1/repos/${repo.id}`)).status).toBe(404);
    expect((await api(w.ann, "GET", `/v1/repos/${repo.id}/files`)).data).toMatchObject({
      commit: null,
      commitCount: 0,
      entries: [],
    });

    owner = await token(w.ann, repo.id, "write");
    const first = await clone(repo, owner);
    expect(first.ok, first.output).toBe(true);
    work = first.target;
    await git(work, owner, "checkout", "-B", "main");
    const pushed = await commit(work, owner, "README.md", "# Warehouse sync\n", "Add README");
    expect(pushed.ok, pushed.output).toBe(true);

    const second = await clone(repo, owner);
    expect(second.ok, second.output).toBe(true);
    const more = await commit(work, owner, "sync.ts", "export const sync = 1;\n", "Add sync");
    expect(more.ok, more.output).toBe(true);
    const fetched = await git(second.target, owner, "fetch", "origin");
    expect(fetched.ok, fetched.output).toBe(true);
    const pulled = await git(second.target, owner, "pull", "--ff-only", "origin", "main");
    expect(pulled.ok, pulled.output).toBe(true);
    expect((await git(second.target, owner, "log", "--format=%s")).output).toBe(
      "Add sync\nAdd README\n",
    );
  }, 60_000);

  it("shows the branches, files and commits that were pushed", async () => {
    const branches = (await api(w.ann, "GET", `/v1/repos/${repo.id}/branches`)).data.branches;
    expect(branches).toMatchObject([{ name: "main", default: true }]);
    const files = (await api(w.ann, "GET", `/v1/repos/${repo.id}/files`)).data;
    expect(
      files.entries.map((e: { name: string; lastCommit: { message: string } }) => [
        e.name,
        e.lastCommit.message,
      ]),
    ).toEqual([
      ["README.md", "Add README"],
      ["sync.ts", "Add sync"],
    ]);
    expect(files.commitCount).toBe(2);
    expect(
      (await api(w.ann, "GET", `/v1/repos/${repo.id}/file?path=README.md`)).data.file,
    ).toMatchObject({ content: "# Warehouse sync\n", encoding: "utf-8", truncated: false });
    const commits = (await api(w.ann, "GET", `/v1/repos/${repo.id}/commits?limit=1`)).data;
    expect(commits.commits.map((c: { message: string }) => c.message.trim())).toEqual(["Add sync"]);
    expect(commits.next).toBe(1);
    expect(
      (await api(w.ann, "GET", `/v1/repos/${repo.id}/commits/${commits.commits[0].sha}`)).data
        .commit.author,
    ).toMatchObject({ name: "Test Author" });
    expect(
      (await api(w.ann, "GET", `/v1/repos/${repo.id}/commits/${commits.commits[0].sha}`)).data
        .commit,
    ).toMatchObject({ changes: [{ path: "sync.ts", change: "added" }], changesTruncated: false });
    expect((await api(w.ann, "GET", `/v1/repos/${repo.id}/file?path=nope`)).status).toBe(404);
    expect((await api(w.ann, "GET", `/v1/repos/${repo.id}/files?ref=nope`)).code).toBe(
      "ref_not_found",
    );
  });

  it("refuses strangers: no token, a made-up token, another repository's token, another workspace", async () => {
    expect((await clone(repo, null)).ok).toBe(false);
    expect((await clone(repo, "ia_git_made-up")).ok).toBe(false);
    const unsigned = await request(
      `/git/${repo.id}/${repo.name}.git/info/refs?service=git-upload-pack`,
    );
    expect([unsigned.status, unsigned.headers.get("www-authenticate")]).toEqual([
      401,
      'Basic realm="AgenticID Git"',
    ]);

    const mine = await newRepo(w.bob, "bobs");
    const bobs = await token(w.bob, mine.id, "write");
    expect(await wire(repo, bobs)).toEqual({ fetch: 404, push: 404 });
    expect((await clone(repo, bobs)).ok).toBe(false);

    for (const outsider of [w.bob, other.ann, other.boss]) {
      expect((await api(outsider, "GET", `/v1/repos/${repo.id}`)).status).toBe(404);
      expect((await mint(outsider, repo.id, "read")).status).toBe(404);
      expect((await api(outsider, "GET", `/v1/repos/${repo.id}/files`)).status).toBe(404);
      expect((await api(outsider, "GET", `/v1/repos/${repo.id}/activity`)).status).toBe(404);
    }
    // A manager's key administers agents, not other people's repositories.
    expect((await api(w.boss, "GET", `/v1/repos/${repo.id}`)).status).toBe(404);
    expect(
      (
        await api(w.ann, "POST", `/v1/repos/${repo.id}/access`, {
          subjectType: "agent",
          subjectId: other.bob.id,
          role: "read",
        })
      ).status,
    ).toBe(422);
  }, 60_000);

  it("lets Read clone and fetch but never push, and Write push; a downgrade or removal ends the token at once", async () => {
    const grant = await share(w.ann, repo.id, "agent", w.bob.id, "read");
    expect((await mint(w.bob, repo.id, "write")).status).toBe(403);
    expect((await api(w.bob, "GET", `/v1/repos/${repo.id}/access`)).status).toBe(403);
    const read = await token(w.bob, repo.id, "read");
    const cloned = await clone(repo, read);
    expect(cloned.ok, cloned.output).toBe(true);
    const refused = await commit(cloned.target, read, "bob.txt", "hi\n", "Bob was here");
    expect(refused.ok, refused.output).toBe(false);
    expect(await wire(repo, read)).toEqual({ fetch: 200, push: 403 });

    expect(
      (await api(w.ann, "PATCH", `/v1/repos/${repo.id}/access/${grant.id}`, { role: "write" })).ok,
    ).toBe(true);
    const write = await token(w.bob, repo.id, "write");
    const pushed = await git(cloned.target, write, "push", "origin", "HEAD:main");
    expect(pushed.ok, pushed.output).toBe(true);
    // Own tokens only.
    expect((await api(w.ann, "GET", `/v1/repos/${repo.id}/tokens`)).data.tokens).toHaveLength(1);
    expect((await api(w.bob, "GET", `/v1/repos/${repo.id}/tokens`)).data.tokens).toHaveLength(2);

    await api(w.ann, "PATCH", `/v1/repos/${repo.id}/access/${grant.id}`, { role: "read" });
    expect(await wire(repo, write)).toEqual({ fetch: 401, push: 401 });
    expect(await wire(repo, read)).toEqual({ fetch: 200, push: 403 });

    await api(w.ann, "DELETE", `/v1/repos/${repo.id}/access/${grant.id}`);
    expect(await wire(repo, read)).toEqual({ fetch: 401, push: 401 });
    expect((await git(cloned.target, read, "fetch", "origin")).ok).toBe(false);
    // Re-granting needs a fresh token.
    await share(w.ann, repo.id, "agent", w.bob.id, "read");
    expect(await wire(repo, read)).toEqual({ fetch: 401, push: 401 });
    expect(await wire(repo, await token(w.bob, repo.id, "read"))).toEqual({
      fetch: 200,
      push: 403,
    });
  }, 60_000);

  it("keeps tokens working while another grant still covers them, and follows team membership, team archive and deactivation", async () => {
    const at = new Date();
    const teamId = `tm_${w.suffix}_ops`;
    await db.insert(agentTeams).values({
      id: teamId,
      workspaceId: w.workspaceId,
      name: "Operations",
      nameKey: "operations",
      createdAt: at,
    });
    await db.insert(agentTeamMembers).values([
      { workspaceId: w.workspaceId, teamId, agentId: w.ann.id, role: "owner", createdAt: at },
      { workspaceId: w.workspaceId, teamId, agentId: w.cy.id, createdAt: at },
    ]);
    await share(w.ann, repo.id, "team", teamId, "write");
    const direct = await share(w.ann, repo.id, "agent", w.cy.id, "read");
    const read = await token(w.cy, repo.id, "read");
    const write = await token(w.cy, repo.id, "write");
    expect(await wire(repo, write)).toEqual({ fetch: 200, push: 200 });

    await db
      .delete(agentTeamMembers)
      .where(and(eq(agentTeamMembers.teamId, teamId), eq(agentTeamMembers.agentId, w.cy.id)));
    expect(await wire(repo, write)).toEqual({ fetch: 401, push: 401 });
    expect(await wire(repo, read)).toEqual({ fetch: 200, push: 403 });

    await db
      .insert(agentTeamMembers)
      .values({ workspaceId: w.workspaceId, teamId, agentId: w.cy.id, createdAt: at });
    await api(w.ann, "DELETE", `/v1/repos/${repo.id}/access/${direct.id}`);
    // The team's Write covers the direct grant's Read token.
    expect(await wire(repo, read)).toEqual({ fetch: 200, push: 403 });
    const teamWrite = await token(w.cy, repo.id, "write");
    await db
      .update(agentTeams)
      .set({ status: "archived", archivedAt: at })
      .where(eq(agentTeams.id, teamId));
    expect(await wire(repo, teamWrite)).toEqual({ fetch: 401, push: 401 });
    expect(await wire(repo, read)).toEqual({ fetch: 401, push: 401 });

    await share(w.ann, repo.id, "team", w.allAgents, "read");
    const dee = await token(w.dee, repo.id, "read");
    expect((await wire(repo, dee)).fetch).toBe(200);
    await db.update(agents).set({ status: "deactivated" }).where(eq(agents.id, w.dee.id));
    expect((await wire(repo, dee)).fetch).toBe(401);
    await db.update(agents).set({ status: "active" }).where(eq(agents.id, w.dee.id));
    expect((await wire(repo, dee)).fetch).toBe(401);
  }, 60_000);

  it("expires and revokes tokens, and keeps their values out of records", async () => {
    expect(
      (await api(w.ann, "POST", `/v1/repos/${repo.id}/tokens`, { scope: "read", expiresIn: 59 }))
        .status,
    ).toBe(400);
    const made = (await mint(w.ann, repo.id, "read")).data;
    expect((await wire(repo, made.secret)).fetch).toBe(200);
    await db
      .update(repoTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(repoTokens.id, made.token.id));
    expect((await wire(repo, made.secret)).fetch).toBe(401);
    expect((await api(w.ann, "GET", `/v1/repos/${repo.id}/tokens`)).data.tokens[0]).toMatchObject({
      id: made.token.id,
      status: "expired",
    });

    const next = (await mint(w.ann, repo.id, "read")).data;
    expect(
      (await api(w.bob, "DELETE", `/v1/repos/${repo.id}/tokens/${next.token.id}`)).status,
    ).toBe(404);
    expect((await api(w.ann, "DELETE", `/v1/repos/${repo.id}/tokens/${next.token.id}`)).ok).toBe(
      true,
    );
    expect((await wire(repo, next.secret)).fetch).toBe(401);

    const stored = JSON.stringify([
      await db.select().from(repoTokens),
      await db.select().from(repoEvents),
      await db.select().from(auditLog),
    ]);
    for (const secret of [owner, made.secret, next.secret]) expect(stored).not.toContain(secret);
  });

  it("shows each viewer their own part of the activity, on the repository and on the agent's profile", async () => {
    const all = (await api(w.ann, "GET", `/v1/repos/${repo.id}/activity?limit=100`)).data
      .events as { action: string; subject: { id: string } | null }[];
    expect(all.map((e) => e.action)).toEqual(
      expect.arrayContaining([
        "repo.created",
        "repo.shared",
        "repo.access_changed",
        "repo.access_removed",
        "repo.token_created",
        "repo.token_revoked",
        "repo.token_disabled",
      ]),
    );
    await share(w.ann, repo.id, "agent", w.boss.id, "read");
    const boss = (await api(w.boss, "GET", `/v1/repos/${repo.id}/activity?limit=100`)).data
      .events as { action: string; subject: { id: string } | null }[];
    expect(
      boss.filter(
        (e) =>
          e.action !== "repo.created" &&
          e.subject?.id !== w.boss.id &&
          e.subject?.id !== w.allAgents,
      ),
    ).toEqual([]);

    const own = (await api(w.ann, "GET", `/v1/agents/${w.ann.id}/activity?type=repo&limit=100`))
      .data.events as { title: string; type: string }[];
    expect(own.map((e) => e.title)).toContain("Created repository: warehouse-sync");
    const outsider = (await api(other.ann, "GET", `/v1/agents/${w.ann.id}/activity?type=repo`))
      .status;
    expect(outsider).toBe(404);
    const stranger = w.cy; // lost every direct grant, but All Agents can read
    expect((await api(stranger, "GET", `/v1/agents/${w.ann.id}/activity?type=repo`)).ok).toBe(true);
    const profile = (await api(w.ann, "GET", `/v1/agents/${w.ann.id}/profile`)).data;
    expect(profile.counts.repositories).toBeGreaterThan(0);
  });
});

describe("a signed-in person in the console", () => {
  const org = "org_repos";
  const cookie = (email: string) =>
    sessionToken({ sub: `user_${email.split("@")[0]}`, email, o: { id: org } });
  const call = async (email: string, method: string, url: string, body?: unknown) => {
    const response = await request(url, {
      cookie: cookie(email),
      method: method === "GET" ? undefined : (method as "POST"),
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        origin: TEST_ORIGIN,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
    });
    return {
      status: response.status,
      headers: response.headers,
      data: (await response.json()) as any,
    };
  };

  beforeAll(async () => {
    await db.update(workspaces).set({ clerkOrgId: org }).where(eq(workspaces.id, w.workspaceId));
    orgMembers.set(org, ["user_pat", "user_sam"]);
  });

  it("owns repositories as themself, shares them, and loses Git access when they leave", async () => {
    const created = await call("pat@example.com", "POST", "/api/repos", { name: "console-repo" });
    expect(created.status).toBe(201);
    const repo = created.data.repository as { id: string; name: string };
    expect(created.data.repository.owner.type).toBe("user");
    expect((await call("sam@example.com", "GET", `/api/repos/${repo.id}`)).status).toBe(404);
    expect((await api(w.ann, "GET", `/v1/repos/${repo.id}`)).status).toBe(404);

    const made = await call("pat@example.com", "POST", `/api/repos/${repo.id}/tokens`, {
      scope: "write",
    });
    expect(made.headers.get("cache-control")).toBe("private, no-store");
    const secret = made.data.secret as string;
    const cloned = await clone(repo, secret);
    expect(cloned.ok, cloned.output).toBe(true);
    await git(cloned.target, secret, "checkout", "-B", "main");
    const pushed = await commit(cloned.target, secret, "a.txt", "a\n", "First");
    expect(pushed.ok, pushed.output).toBe(true);

    const [sam] = await db.select().from(users).where(eq(users.email, "sam@example.com"));
    const candidates = (
      await call("pat@example.com", "GET", `/api/repos/${repo.id}/access/candidates`)
    ).data;
    expect(candidates.people.map((p: { email: string }) => p.email)).toEqual(["sam@example.com"]);
    await call("pat@example.com", "POST", `/api/repos/${repo.id}/access`, {
      subjectType: "user",
      subjectId: sam!.id,
      role: "read",
    });
    await call("pat@example.com", "POST", `/api/repos/${repo.id}/access`, {
      subjectType: "agent",
      subjectId: w.ann.id,
      role: "read",
    });
    expect(
      (await call("sam@example.com", "GET", `/api/repos/${repo.id}/files`)).data.entries,
    ).toHaveLength(1);
    expect((await api(w.ann, "GET", `/v1/repos/${repo.id}`)).data.repository.role).toBe("read");
    expect(
      (await call("sam@example.com", "GET", `/api/repos/${repo.id}/tokens`)).data.tokens,
    ).toEqual([]);

    const bare = await request("/api/repos", {
      cookie: cookie("pat@example.com"),
      method: "POST",
      body: JSON.stringify({ name: "x" }),
      headers: { "content-type": "application/json", origin: "https://evil.example" },
    });
    expect(bare.status).toBe(403);

    orgMembers.set(org, ["user_sam"]);
    expect((await clone(repo, secret)).ok).toBe(false);
    expect(await wire(repo, secret)).toEqual({ fetch: 401, push: 401 });
  }, 60_000);
});

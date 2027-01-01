import { users, workspaces } from "@schema";
import { expect } from "vitest";
import { db, eq } from "void/db";
import { z } from "zod";

import { request, TEST_ORIGIN } from "../../../support/app";
import { sessionToken } from "../../../support/clerk";
import { git } from "../../../support/git-server";
import type { GitServer } from "../../../support/git-test";
import type { World } from "../../../support/teams-world";
import { gitAccess } from "./git-access";
import { repoClient } from "./repo-client";

const { api } = repoClient;
const { clone, wire, commit } = gitAccess;
const createdReply = z.object({
  repository: z.object({ id: z.string(), name: z.string(), owner: z.object({ type: z.string() }) }),
});
const candidateList = z.object({ people: z.array(z.object({ email: z.string() })) });
const fileList = z.object({ entries: z.array(z.unknown()) });
const tokenList = z.object({ tokens: z.array(z.unknown()) });
const repoView = z.object({ repository: z.object({ role: z.string() }) });
const org = "org_repos";
const cookie = (email: string): string =>
  sessionToken({ sub: `user_${email.split("@")[0]}`, email, o: { id: org } });

/** A request from the console, signed in as this person. */
const call = async (
  email: string,
  method: "GET" | "POST",
  { url, body }: { url: string; body?: unknown },
): Promise<{ status: number; headers: Headers; data: unknown }> => {
  const response = await request(url, {
    cookie: cookie(email),
    method: method === "GET" ? undefined : method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { origin: TEST_ORIGIN, "content-type": "application/json" },
  });
  return {
    status: response.status,
    headers: response.headers,
    data: await response.json(),
  };
};

/** Gives the workspace a Clerk organization with two people. */
const addPeople = async (workspaceId: string, orgMembers: Map<string, string[]>): Promise<void> => {
  await db.update(workspaces).set({ clerkOrgId: org }).where(eq(workspaces.id, workspaceId));
  orgMembers.set(org, ["user_pat", "user_sam"]);
};

async function checkOrigin(): Promise<void> {
  const bare = await request("/api/repos", {
    cookie: cookie("pat@example.com"),
    method: "POST",
    body: JSON.stringify({ name: "x" }),
    headers: { "content-type": "application/json", origin: "https://evil.example" },
  });
  expect(bare.status).toBe(403);
}

/** Verify console sharing, the request origin and loss of access after departure. */
export async function checkConsole(
  server: GitServer,
  our: World,
  orgMembers: Map<string, string[]>,
): Promise<void> {
  await addPeople(our.workspaceId, orgMembers);
  const created = await call("pat@example.com", "POST", {
    url: "/api/repos",
    body: { name: "console-repo" },
  });
  expect(created.status).toBe(201);
  const { repository: repo } = createdReply.parse(created.data);
  expect(repo.owner.type).toBe("user");
  expect((await call("sam@example.com", "GET", { url: `/api/repos/${repo.id}` })).status).toBe(404);
  expect((await api(our.ann, "GET", `/v1/repos/${repo.id}`)).status).toBe(404);

  const made = await call("pat@example.com", "POST", {
    url: `/api/repos/${repo.id}/tokens`,
    body: {
      scope: "write",
    },
  });
  expect(made.headers.get("cache-control")).toBe("private, no-store");
  const secret = z.object({ secret: z.string() }).parse(made.data).secret;
  const cloned = await clone(server, repo, secret);
  expect(cloned.ok, cloned.output).toBe(true);
  await git(cloned.target, secret, "checkout", "-B", "main");
  const pushed = await commit(cloned.target, secret, {
    file: "a.txt",
    text: "a\n",
    message: "First",
  });
  expect(pushed.ok, pushed.output).toBe(true);

  await grantRead(repo, our);
  await checkOrigin();
  orgMembers.set(org, ["user_sam"]);
  expect((await clone(server, repo, secret)).ok).toBe(false);
  expect(await wire(repo, secret)).toEqual({ fetch: 401, push: 401 });
}

async function grantRead(repo: { id: string }, our: World): Promise<void> {
  const [sam] = await db.select().from(users).where(eq(users.email, "sam@example.com"));
  const candidates = candidateList.parse(
    (await call("pat@example.com", "GET", { url: `/api/repos/${repo.id}/access/candidates` })).data,
  );
  expect(candidates.people.map((person) => person.email)).toEqual(["sam@example.com"]);
  await call("pat@example.com", "POST", {
    url: `/api/repos/${repo.id}/access`,
    body: {
      subjectType: "user",
      subjectId: z.object({ id: z.string() }).parse(sam).id,
      role: "read",
    },
  });
  await call("pat@example.com", "POST", {
    url: `/api/repos/${repo.id}/access`,
    body: {
      subjectType: "agent",
      subjectId: our.ann.id,
      role: "read",
    },
  });
  expect(
    fileList.parse(
      (await call("sam@example.com", "GET", { url: `/api/repos/${repo.id}/files` })).data,
    ).entries,
  ).toHaveLength(1);
  expect(
    repoView.parse((await api(our.ann, "GET", `/v1/repos/${repo.id}`)).data).repository.role,
  ).toBe("read");
  expect(
    tokenList.parse(
      (await call("sam@example.com", "GET", { url: `/api/repos/${repo.id}/tokens` })).data,
    ).tokens,
  ).toEqual([]);
}

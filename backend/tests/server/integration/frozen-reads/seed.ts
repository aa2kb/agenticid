import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { workspaces } from "@schema";
import { expect } from "vitest";
import { db, eq } from "void/db";
import { z } from "zod";

import { request, TEST_ORIGIN } from "../../../support/app";
import { sessionToken } from "../../../support/clerk";
import { git } from "../../../support/git-server";
import { api, seedWorld } from "../../../support/teams-world";
import { seedMail } from "./mail";

type Post = (url: string, body: unknown) => Promise<unknown>;
type Repository = {
  repo: string;
  secret: string;
  remote: string;
  runGit: (...args: string[]) => Promise<void>;
};
type Resources = {
  database: string;
  row: string;
  list: string;
  task: string;
  team: string;
  event: string;
  drive: string;
  nodeId: string;
};
/** Identifiers and credentials held only for this test. */
export type Fixture = Repository &
  Resources & {
    agentId: string;
    key: string;
    cookie: string;
    message: string;
    attachmentId: string;
    ref: string;
  };

function resultId(data: unknown, key: string): string {
  const result = z.record(z.string(), z.unknown()).parse(data);
  return z.object({ id: z.string() }).parse(result[key]).id;
}

async function seedRepository(
  postResource: Post,
  dir: string,
  origin: string,
): Promise<Repository> {
  const repo = resultId(await postResource("repos", { name: "paused" }), "repository");
  const { secret } = z
    .object({ secret: z.string() })
    .parse(await postResource(`repos/${repo}/tokens`, { scope: "write" }));
  const remote = `${origin}/git/${repo}/paused.git`;
  const runGit = async (...args: string[]): Promise<void> => {
    const response = await git(dir, secret, ...args);
    expect(response.ok, response.output).toBe(true);
  };
  await runGit("init", "-b", "main");
  await writeFile(join(dir, "readme"), "hello");
  await runGit("add", "readme");
  await runGit("commit", "-m", "First");
  await runGit("push", remote, "HEAD:main");

  return { repo, secret, remote, runGit };
}

async function seedResources(postResource: Post, key: string): Promise<Resources> {
  const database = resultId(await postResource("databases", { name: "Orders" }), "database");
  const rows = `databases/${database}/tables/requests/rows`;
  await postResource(`databases/${database}/tables`, {
    key: "requests",
    fields: [{ name: "title", type: "short_text" }],
  });

  const row = resultId(await postResource(rows, { data: { title__text: "Review" } }), "row");
  const list = resultId(await postResource("tasks/lists", { name: "Launch" }), "list");
  const task = resultId(await postResource("tasks", { list, title: "Invoice review" }), "task");
  const team = resultId(await postResource("teams", { name: "Crew" }), "team");
  const event = resultId(
    await postResource("calendar/events", {
      title: "Standup",
      start: "2026-12-14T09:00:00Z",
      end: "2026-12-14T09:30:00Z",
    }),
    "event",
  );
  const drive = resultId(await postResource("drives", { name: "Research" }), "drive");
  const uploaded = await request(`/v1/drives/${drive}/files?name=notes.txt`, {
    method: "POST",
    bearer: key,
    body: "hello",
    headers: { "content-type": "text/plain" },
  });

  const nodeId = resultId(await uploaded.json(), "node");
  return { database, row, list, task, team, event, drive, nodeId };
}

/** Provision a signed-in reader and an agent with real data for every category of read. */
export async function seedReads(dir: string, origin: string): Promise<Fixture> {
  const { boss, workspaceId } = await seedWorld();
  const cookie = sessionToken({
    azp: TEST_ORIGIN,
    sub: "user_read",
    email: "reader@example.com",
    o: { id: "org_read", rol: "admin" },
  });
  await db.update(workspaces).set({ clerkOrgId: "org_read" }).where(eq(workspaces.id, workspaceId));
  expect((await request("/api/me", { cookie })).status).toBe(200);
  const postResource = async (url: string, body: unknown): Promise<unknown> => {
    const res = await api(boss, "POST", `/v1/${url}`, body);
    expect(res.ok, url).toBe(true);

    const data: unknown = res.data;
    return data;
  };
  const repository = await seedRepository(postResource, dir, origin);
  const resources = await seedResources(postResource, boss.key);
  const mail = await seedMail(workspaceId, boss.id);
  return {
    ...repository,
    ...resources,
    ...mail,
    agentId: boss.id,
    key: boss.key,
    cookie,
    ref: `task/${resources.task}`,
  };
}

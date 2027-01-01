/** The console's own way into item links and comments: the signed-in person, in their workspace only. */
import "./setup";
import { workspaces } from "@schema";
import { expect, it } from "vitest";
import { db, eq } from "void/db";
import { z } from "zod";

import { consoleItems } from "@/server/items/console";
import { consoleAsker } from "@/server/items/console-asker";

import { TEST_ORIGIN } from "../../../support/app";
import { api, seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { createRow } from "./fixtures";
import { refusalIn } from "./refusal";

const added = z.object({ comment: z.object({ id: z.string() }) });

const adminOf = (orgId: string): Parameters<typeof consoleAsker>[0] => ({
  userId: "user_items",
  orgId,
  orgRole: "admin",
});

/** The workspace's organization, as Clerk knows it. */
async function organizationOf({ suffix, workspaceId }: World): Promise<string> {
  const clerkOrgId = `org_${suffix}`;
  await db.update(workspaces).set({ clerkOrgId }).where(eq(workspaces.id, workspaceId));
  return clerkOrgId;
}

/** Sends `METHOD /path` as an admin of the organization, and says how it was answered. */
async function answerTo(orgId: string, line: string, body?: unknown): Promise<string> {
  const [method = "GET", path] = line.split(" ");
  const request = new Request(`${TEST_ORIGIN}/api/items${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? null : JSON.stringify(body),
  });
  const response = await consoleItems(request, await consoleAsker(adminOf(orgId), ""));
  return refusalIn({ status: response.status, ok: response.ok, data: await response.json() });
}

it("opens the items of the person's own workspace only", async () => {
  const world = await seedWorld();
  const own = await organizationOf(world);
  const other = await organizationOf(await seedWorld());
  const line = `GET /resolve?ref=agent/${world.ann.id}`;
  expect(await answerTo(own, line)).toBe("ok");
  expect(await answerTo(other, line)).toBe("404 not_found: Not found");
  await expect(answerTo("org_unknown", line)).rejects.toMatchObject({
    status: 403,
    code: "forbidden",
    message: "This workspace is not available",
  });
});

it("leaves the comments of a row's own timeline to the Timeline", async () => {
  const world = await seedWorld();
  const { ann } = world;
  const { id, row } = await createRow(ann);
  const path = `/v1/databases/${id}/tables/requests/rows/${row}/comments`;
  const { comment } = added.parse((await api(ann, "POST", path, { body: "In the row" })).data);
  const orgId = await organizationOf(world);
  const ref = `row/${id}/requests/${row}`;
  const edit = await answerTo(orgId, `PATCH /comments/${comment.id}`, { body: "Changed", ref });
  expect(edit).toBe("403 forbidden: Edit this comment in the row's Timeline");
  const removal = await answerTo(orgId, `DELETE /comments/${comment.id}?ref=${ref}`);
  expect(removal).toBe("403 forbidden: Remove this comment in the row's Timeline");
  const kept = await api(ann, "GET", `/v1/items/comments?ref=${ref}`);
  expect(kept.data).toMatchObject({ comments: [{ body: "In the row" }] });
});

import { defineHandler } from "void";

import { createWorkspace } from "@/server/create-workspace";
import { requireSameOriginJson, requireUser, signedInUser } from "@/server/guards";
import { jsonBody } from "@/server/json-body";
import { workspaceSetup } from "@/server/workspace-setup";

/** What the signed-in person can open or create now: GET /api/workspaces (docs/workspaces.md). */
export const GET = defineHandler(requireUser, async (c) => {
  c.header("cache-control", "private, no-store");
  return c.json({ setup: await workspaceSetup(signedInUser(c)) });
});

/** Create a workspace and its Clerk Organization: POST /api/workspaces { name, slug }. */
export const POST = defineHandler(requireUser, requireSameOriginJson, async (c) => {
  const body = await jsonBody(c.req);
  const result = await createWorkspace(signedInUser(c), c.get("sessionEmail"), body);
  return c.json(result.body, result.status);
});

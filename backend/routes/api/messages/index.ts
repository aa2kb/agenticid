/** GET /api/messages?agent=&q=&before=: the next page of the signed-in user's workspace mail ("Load more"). */
import { defineHandler } from "void";

import { requireUser } from "@/server/guards";
import { listMessages } from "@/server/inbox/list-messages";
import { workspaceForOrg } from "@/server/workspaces";

export const GET = defineHandler(requireUser, async (c) => {
  const workspace = await workspaceForOrg(c.get("orgId"));
  c.header("cache-control", "private, no-store");
  const expected = c.req.header("x-console-org");
  if (expected && expected !== c.get("orgId")) {
    return c.json({ error: { code: "forbidden", message: "Workspace changed" } }, 403);
  }
  if (!workspace) return c.json({ messages: [], next: null });
  return c.json(
    await listMessages(workspace.id, {
      agentSlug: c.req.query("agent"),
      q: c.req.query("q"),
      before: c.req.query("before"),
    }),
  );
});

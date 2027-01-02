/** GET /api/messages/:id/raw: the stored mail (.eml) of the signed-in user's workspace. */
import { defineHandler } from "void";

import { apiError } from "@/server/errors";
import { requireUser } from "@/server/guards";
import { rawMessageDownload } from "@/server/inbox/raw-message-download";
import { workspaceForOrg } from "@/server/workspaces";

export const GET = defineHandler(requireUser, async (c) => {
  const workspace = await workspaceForOrg(c.get("orgId"));
  const file = workspace && (await rawMessageDownload(workspace.id, c.req.param("id") ?? ""));
  return file || c.json(apiError("not_found", "Message not found"), 404);
});

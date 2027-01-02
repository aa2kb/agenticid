/** GET /api/messages/:id/attachments/:attachmentId: one attachment of the signed-in user's workspace. */
import { defineHandler } from "void";

import { apiError } from "@/server/errors";
import { requireUser } from "@/server/guards";
import { attachmentDownload } from "@/server/inbox/attachment-download";
import { workspaceForOrg } from "@/server/workspaces";

export const GET = defineHandler(requireUser, async (c) => {
  const workspace = await workspaceForOrg(c.get("orgId"));
  const file =
    workspace &&
    (await attachmentDownload(
      workspace.id,
      c.req.param("id") ?? "",
      c.req.param("attachmentId") ?? "",
    ));
  return file ?? c.json(apiError("not_found", "Attachment not found"), 404);
});

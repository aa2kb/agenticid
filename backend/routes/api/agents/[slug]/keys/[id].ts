/** A workspace admin revokes a key of an agent from the console. */
import { defineHandler } from "void";

import { requireSameOriginJson, requireUser, signedInUser } from "@/server/guards";
import { consoleKeyAnswer } from "@/server/keys/console-answer";
import { revokeConsoleKey } from "@/server/keys/console-keys";

export const DELETE = defineHandler(requireUser, requireSameOriginJson, (c) =>
  consoleKeyAnswer(
    c,
    async () => ({
      apiKey: await revokeConsoleKey(
        { userId: signedInUser(c).id, orgId: c.get("orgId"), orgRole: c.get("orgRole") },
        c.req.param("slug") ?? "",
        c.req.param("id") ?? "",
      ),
    }),
    200,
  ),
);

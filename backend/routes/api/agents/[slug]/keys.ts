import { defineHandler } from "void";
import type { CloudContext } from "void";
/** A workspace admin lists and issues keys of an agent from the console (backend/lib/keys/). */
import { z } from "zod";

import { ApiProblemError } from "@/server/api/problem";
import { keyInput, accessRole } from "@/server/api/schemas";
import { requireSameOriginJson, requireUser, signedInUser } from "@/server/guards";
import { jsonBody } from "@/server/json-body";
import { consoleKeyAnswer } from "@/server/keys/console-key-answer";
import { issueConsoleKey } from "@/server/keys/issue-console-key";
import { listConsoleKeys } from "@/server/keys/list-console-keys";
import { setConsoleRole } from "@/server/keys/set-console-role";

const memberSession = (c: CloudContext): Parameters<typeof listConsoleKeys>[0] => ({
  userId: signedInUser(c).id,
  orgId: c.get("orgId"),
  orgRole: c.get("orgRole"),
});

export const GET = defineHandler(requireUser, async (c) =>
  consoleKeyAnswer(
    c,
    async () => ({ apiKeys: await listConsoleKeys(memberSession(c), c.req.param("slug") ?? "") }),
    200,
  ),
);

export const POST = defineHandler(requireUser, requireSameOriginJson, async (c) =>
  consoleKeyAnswer(
    c,
    async () => {
      const text = await c.req.text();
      let payload: unknown;
      try {
        payload = text ? JSON.parse(text) : {};
      } catch {
        throw new ApiProblemError(400, "invalid_request", "Invalid JSON");
      }
      const input = keyInput.or(z.strictObject({})).safeParse(payload);
      if (!input.success) {
        throw new ApiProblemError(400, "invalid_request", "Invalid key label or role");
      }
      return issueConsoleKey(memberSession(c), c.req.param("slug") ?? "", input.data);
    },
    201,
  ),
);

export const PATCH = defineHandler(requireUser, requireSameOriginJson, async (c) =>
  consoleKeyAnswer(
    c,
    async () => {
      const input = await jsonBody(c.req);
      const role = z.strictObject({ role: accessRole }).safeParse(input);
      if (!role.success) throw new ApiProblemError(400, "invalid_request", "Choose Agent or Admin");
      return setConsoleRole(memberSession(c), c.req.param("slug") ?? "", role.data.role);
    },
    200,
  ),
);

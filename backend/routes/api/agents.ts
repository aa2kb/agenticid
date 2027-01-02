/** A workspace admin adds an agent from the console (backend/lib/agents/create-console-agent.ts). */
import { defineHandler } from "void";

import { createConsoleAgent } from "@/server/agents/create-console-agent";
import { requireSameOriginJson, requireUser, signedInUser } from "@/server/guards";
import { jsonBody } from "@/server/json-body";

export const POST = defineHandler(requireUser, requireSameOriginJson, async (c) => {
  const body = await jsonBody(c.req);
  const session = { userId: signedInUser(c).id, orgId: c.get("orgId"), orgRole: c.get("orgRole") };
  const result = await createConsoleAgent(session, body);
  return c.json(result.body, result.status);
});

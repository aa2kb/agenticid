/** A workspace admin adds an agent from the console (backend/lib/agents/create-from-console.ts). */
import { defineHandler } from "void";

import { createConsoleAgent } from "@/server/agents/create-from-console";
import { requireSameOriginJson, requireUser, signedInUser } from "@/server/guards";

export const POST = defineHandler(requireUser, requireSameOriginJson, async (c) => {
  const body = await c.req.json().catch(() => null);
  const session = { userId: signedInUser(c).id, orgId: c.get("orgId"), orgRole: c.get("orgRole") };
  const result = await createConsoleAgent(session, body);
  return c.json(result.body, result.status);
});

import { defineHandler } from "void";

import { requestAccess } from "@/server/access-requests";
import { requireSameOriginJson } from "@/server/guards";

/** Join the waiting list, no sign-in needed: POST /api/access-requests { email, name?, company?, note? } (docs/access-requests.md). */
export const POST = defineHandler(requireSameOriginJson, async (c) => {
  const body = await c.req.json().catch(() => null);
  const result = await requestAccess(body);
  return c.json(result.body, result.status);
});

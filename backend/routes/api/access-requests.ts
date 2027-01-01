import { defineHandler } from "void";

import { requestAccess } from "@/server/access-requests";
import { requireSameOriginJson } from "@/server/guards";
import { jsonBody } from "@/server/json-body";

/** Join the waiting list, no sign-in needed: POST /api/access-requests { email, name?, company?, note? } (docs/access-requests.md). */
export const POST = defineHandler(requireSameOriginJson, async (c) => {
  const body = await jsonBody(c.req);
  const result = await requestAccess(body);
  return c.json(result.body, result.status);
});

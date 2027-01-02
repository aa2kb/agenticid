import { defineHandler } from "void";

import { ApiProblemError } from "@/server/api/problem";
import { apiError } from "@/server/errors";
import { requireUser, signedInUser } from "@/server/guards";
import { consoleAsker } from "@/server/items/console-asker";
import { consoleSearch } from "@/server/search/console";

/** Workspace search for the console (/api/search): the same route and rules as /v1/search, for the signed-in person. */
export const GET = defineHandler(requireUser, async (c) => {
  const request = c.req.raw;
  try {
    const asker = await consoleAsker(
      { userId: signedInUser(c).id, orgId: c.get("orgId"), orgRole: c.get("orgRole") },
      new URL(request.url).searchParams.get("agent") ?? undefined,
    );
    const response = await consoleSearch(request, asker);
    response.headers.set("cache-control", "private, no-store");
    return response;
  } catch (error) {
    if (error instanceof ApiProblemError) {
      return c.json(apiError(error.code, error.message), error.status);
    }
    throw error;
  }
});

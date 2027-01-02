import { defineHandler } from "void";

import { ApiProblemError } from "@/server/api/problem";
import { apiError } from "@/server/errors";
import { requireUser, signedInUser } from "@/server/guards";
import { consoleItems } from "@/server/items/console";
import { consoleAsker } from "@/server/items/console-asker";

/**
 * The item links and comments API for the console (/api/items…): the same routes and rules as /v1, for the signed-in person.
 * Changes must come from this app's own pages.
 */
const handle = defineHandler(requireUser, async (c) => {
  const request = c.req.raw;
  if (
    !["GET", "HEAD"].includes(request.method) &&
    request.headers.get("origin") !== new URL(request.url).origin
  ) {
    return c.json(apiError("bad_origin", "Request not allowed from this origin"), 403);
  }
  try {
    const asker = await consoleAsker(
      { userId: signedInUser(c).id, orgId: c.get("orgId"), orgRole: c.get("orgRole") },
      new URL(request.url).searchParams.get("agent") ?? undefined,
    );
    const response = await consoleItems(request, asker);
    if (!response.headers.has("cache-control")) {
      response.headers.set("cache-control", "private, no-store");
    }
    return response;
  } catch (error) {
    if (error instanceof ApiProblemError) {
      return c.json(apiError(error.code, error.message), error.status);
    }
    throw error;
  }
});

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;

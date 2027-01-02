import { defineHandler } from "void";

import { ApiProblemError } from "@/server/api/problem";
import { apiError } from "@/server/errors";
import { requireUser, signedInUser } from "@/server/guards";
import { consoleRepos } from "@/server/repos/console";
import { consolePerson } from "@/server/repos/console-person";

/**
 * The Repositories API for the console (/api/repos…): the same routes and rules as /v1, for the signed-in person as
 * themself. Changes must come from this app's own pages.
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
    const actor = await consolePerson(c.get("orgId"), signedInUser(c).id);
    const response = await consoleRepos(request, actor);
    // Private to this person's session (a new token's secret is in one of these answers): never stored by any cache.
    response.headers.set("cache-control", "private, no-store");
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

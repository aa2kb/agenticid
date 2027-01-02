import { defineHandler } from "void";

import { ApiProblemError } from "@/server/api/problem";
import { consoleDatabases } from "@/server/databases/console";
import { consoleActor } from "@/server/databases/console-actor";
import { apiError } from "@/server/errors";
import { requireUser, signedInUser } from "@/server/guards";

/**
 * The Databases API for the console (/api/databases…): the same routes and rules as /v1, for the signed-in person acting as
 * one agent of their workspace (?agent=<slug>). Changes must come from this app's own pages.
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
    const actor = await consoleActor(
      c.get("orgId"),
      new URL(request.url).searchParams.get("agent") ?? undefined,
      signedInUser(c).id,
    );
    const response = await consoleDatabases(request, actor);
    // Private to this person's session, never stored by shared caches.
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

/** The shared Void handler of the console's team routes (/api/teams…, /api/invitations…, /api/agents/<ref>/profile…). */
import { defineHandler } from "void";

import { ApiProblemError } from "@/server/api/problem";
import { apiError } from "@/server/errors";
import { requireUser, signedInUser } from "@/server/guards";

import { callerForSession } from "./caller-for-session";
import { consoleTeams } from "./console";

export const handleConsoleTeams = defineHandler(requireUser, async (c) => {
  const request = c.req.raw;
  if (
    !["GET", "HEAD"].includes(request.method) &&
    request.headers.get("origin") !== new URL(request.url).origin
  ) {
    return c.json(apiError("bad_origin", "Request not allowed from this origin"), 403);
  }
  try {
    const url = new URL(request.url);
    const caller = await callerForSession(
      { userId: signedInUser(c).id, orgId: c.get("orgId"), orgRole: c.get("orgRole") },
      url.searchParams.get("agent") ?? undefined,
    );
    const response = await consoleTeams(request, caller);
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

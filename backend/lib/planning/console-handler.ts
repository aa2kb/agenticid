/** The shared Void handler of the console's Calendar and Tasks routes (/api/calendar…, /api/tasks…). */
import { defineHandler } from "void";

import { ApiProblemError } from "@/server/api/problem";
import { apiError } from "@/server/errors";
import { requireUser, signedInUser } from "@/server/guards";

import { callerForSession } from "../teams/caller-for-session";
import { consolePlanning } from "./console";

export const handleConsolePlanning = defineHandler(requireUser, async (c) => {
  const request = c.req.raw;
  if (
    !["GET", "HEAD"].includes(request.method) &&
    request.headers.get("origin") !== new URL(request.url).origin
  ) {
    return c.json(apiError("bad_origin", "Request not allowed from this origin"), 403);
  }
  try {
    // No acting-as here: `agent` is the Calendar and Tasks API's own parameter (whose calendar), checked by resolveSubject.
    const caller = await callerForSession({
      userId: signedInUser(c).id,
      orgId: c.get("orgId"),
      orgRole: c.get("orgRole"),
    });
    const response = await consolePlanning(request, caller);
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

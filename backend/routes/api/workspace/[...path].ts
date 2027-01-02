import { defineHandler } from "void";
import type { CloudContext } from "void";

import { ApiProblemError } from "@/server/api/problem";
import { apiError } from "@/server/errors";
import { requireUser, requireSameOriginJson, signedInUser } from "@/server/guards";
import { callerForSession } from "@/server/teams/caller-for-session";
import { consoleTeams } from "@/server/teams/console";
import { mayCreateWorkspace } from "@/server/workspace-creators";
import { availability } from "@/server/workspace/availability";

async function answerWorkspaceCall(c: CloudContext): Promise<Response> {
  const orgId = c.get("orgId");
  const expected = c.req.header("x-console-org");
  if (expected && expected !== orgId) {
    return c.json(apiError("forbidden", "Workspace changed"), 403);
  }
  if (
    !orgId &&
    c.req.method === "GET" &&
    c.req.path === "/api/workspace/availability" &&
    mayCreateWorkspace(c.get("sessionEmail"))
  ) {
    return c.json(await availability(c.req.query("slug") ?? ""));
  }
  try {
    const caller = await callerForSession({
      userId: signedInUser(c).id,
      orgId,
      orgRole: c.get("orgRole"),
    });
    return await consoleTeams(c.req.raw, caller);
  } catch (error) {
    if (error instanceof ApiProblemError) {
      return c.json(apiError(error.code, error.message), error.status);
    }
    throw error;
  }
}

export const GET = defineHandler(requireUser, answerWorkspaceCall);
export const PATCH = defineHandler(requireUser, requireSameOriginJson, answerWorkspaceCall);

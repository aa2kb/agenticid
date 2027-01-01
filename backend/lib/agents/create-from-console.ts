/**
 * A workspace admin adds an agent from the console. The workspace is the session's own organization, never the
 * request's; the write is the same one the agent API uses (agent, mailbox and audit entry together).
 */
import { AGENT_LIMIT, displayName } from "@/lib/agent/rules";
import type { AgentRef } from "@/lib/console/types";

import { ApiProblem } from "../api/problem";
import { apiError } from "../errors";
import type { ApiError } from "../errors";
import { ADMIN_ROLE } from "../session-claims";
import { workspaceForOrg } from "../workspaces";
import { consoleAgentInput } from "./console-input";
import { writeAgent } from "./create";

export type CreatedAgent = { agent: AgentRef };

/** Who is asking, from the verified session. */
export type MemberSession = { userId: string; orgId: string | null; orgRole: string | null };

type Result =
  | { status: 201; body: CreatedAgent }
  | { status: 400 | 403 | 409 | 422 | 503; body: ApiError };

const fail = (status: 400 | 403 | 409 | 422 | 503, code: string, message: string): Result => ({
  status,
  body: apiError(code, message),
});

export async function createConsoleAgent(
  { userId, orgId, orgRole }: MemberSession,
  body: unknown,
): Promise<Result> {
  // No workspace and a suspended one look the same from here.
  const workspace = await workspaceForOrg(orgId);
  if (!workspace) return fail(403, "not_allowed", "This team is not available");
  if (orgRole !== ADMIN_ROLE) return fail(403, "not_allowed", "Only team admins can add agents");
  const input = consoleAgentInput.safeParse(body);
  if (!input.success) {
    return fail(
      400,
      "invalid_input",
      input.error.issues[0]?.message ?? "Check the name and address",
    );
  }

  const { firstName, lastName, slug, teamIds, avatar, canCreateTeams } = input.data;
  const name = displayName(firstName, lastName);
  const creator = {
    workspaceId: workspace.id,
    workspaceSlug: workspace.slug,
    mailDomain: workspace.mailDomain,
    actorType: "member" as const,
    actorId: userId,
  };
  try {
    const { address } = await writeAgent(creator, {
      slug,
      displayName: name,
      title: "",
      team: "",
      managerId: null,
      teamIds,
      avatar,
      canCreateTeams,
    });
    return { status: 201, body: { agent: { slug, name, address } } };
  } catch (error) {
    if (error instanceof ApiProblem && error.code === "slug_taken") {
      return fail(409, "slug_taken", "That address is taken");
    }
    if (
      error instanceof ApiProblem &&
      (error.code === "invalid_team" || error.code === "team_archived")
    ) {
      return fail(422, error.code, error.message);
    }
    if (error instanceof ApiProblem && error.code === "agent_limit") {
      return fail(409, error.code, `A team can have at most ${AGENT_LIMIT} agents`);
    }
    if (
      error instanceof ApiProblem &&
      (error.status === 503 || error.code === "mail_routing_limit")
    ) {
      return fail(error.status === 503 ? 503 : 409, error.code, error.message);
    }
    throw error;
  }
}

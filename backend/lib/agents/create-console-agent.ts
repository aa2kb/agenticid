import { displayName } from "@/lib/agent/display-name";
/**
 * A workspace admin adds an agent from the console. The workspace is the session's own organization, never the
 * request's; the write is the same one the agent API uses (agent, mailbox and audit entry together).
 */
import { AGENT_LIMIT } from "@/lib/agent/rules";
import type { AgentRef } from "@/lib/console/types";

import { ApiProblemError } from "../api/problem";
import { apiError } from "../errors";
import type { ApiError } from "../errors";
import { ADMIN_ROLE } from "../session-claims";
import { workspaceForOrg } from "../workspaces";
import type { Workspace } from "../workspaces";
import { consoleAgentInput } from "./console-input";
import { writeAgent } from "./write-agent";

export type CreatedAgent = { agent: AgentRef };

/** Who is asking, from the verified session. */
export type MemberSession = { userId: string; orgId: string | null; orgRole: string | null };

type Refusal = { status: 400 | 403 | 409 | 422 | 503; body: ApiError };
type Result = { status: 201; body: CreatedAgent } | Refusal;
type ConsoleAgent = ReturnType<typeof consoleAgentInput.parse>;

const fail = (status: Refusal["status"], code: string, message: string): Refusal => ({
  status,
  body: apiError(code, message),
});

/** The refusals of the agent write a person can act on, in the words of the console; null for any other failure. */
function refusalFor({ status, code, message }: ApiProblemError): Refusal | null {
  if (code === "slug_taken") return fail(409, code, "That address is taken");
  if (code === "agent_limit") {
    return fail(409, code, `A team can have at most ${AGENT_LIMIT} agents`);
  }
  if (code === "mail_routing_limit") return fail(409, code, message);
  if (code === "invalid_team" || code === "team_archived") return fail(422, code, message);
  return status === 503 ? fail(503, code, message) : null;
}

/** Writes the agent with the fields the console asks for. */
async function addAgent(
  workspace: Workspace,
  userId: string,
  input: ConsoleAgent,
): Promise<AgentRef> {
  const { firstName, lastName, slug, teamIds, avatar, canCreateTeams } = input;
  const name = displayName(firstName, lastName);
  const { address } = await writeAgent(
    {
      workspaceId: workspace.id,
      workspaceSlug: workspace.slug,
      mailDomain: workspace.mailDomain,
      actorType: "member",
      actorId: userId,
    },
    {
      slug,
      displayName: name,
      title: "",
      team: "",
      managerId: null,
      teamIds,
      avatar,
      canCreateTeams,
    },
  );
  return { slug, name, address };
}

/** Adds an agent for a signed-in admin: the new agent, or a refusal with its status. */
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
    const message = input.error.issues[0]?.message ?? "Check the name and address";
    return fail(400, "invalid_input", message);
  }
  try {
    return { status: 201, body: { agent: await addAgent(workspace, userId, input.data) } };
  } catch (error) {
    const refusal = error instanceof ApiProblemError ? refusalFor(error) : null;
    if (refusal) return refusal;
    throw error;
  }
}

import { ApiProblemError } from "../api/problem";
import { isActiveAgent } from "../databases/is-active-agent";
import { pickableTeams } from "../databases/pickable-teams";
import type { DriveRow, Who } from "./access";
import type { GrantInput } from "./grant-info";

const invalidSubject = (message: string): ApiProblemError =>
  new ApiProblemError(422, "invalid_subject", message);

/** Refuses to share a drive with its own owner, or with an agent or team the owner cannot pick. */
export async function checkSubject(
  who: Who,
  drive: DriveRow,
  { subjectId, subjectType }: GrantInput,
): Promise<void> {
  if (subjectType === "team") {
    const teams = await pickableTeams(who);
    if (teams.some(({ id }) => id === subjectId)) return;
    throw invalidSubject("Pick All Agents or an active team you belong to");
  }
  if (subjectId === drive.ownerAgentId) {
    throw new ApiProblemError(409, "owner_has_access", "The owner already has full access");
  }
  if (await isActiveAgent(who, subjectId)) return;
  throw invalidSubject("Pick an active agent of this workspace");
}

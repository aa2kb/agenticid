import { ApiProblem } from "../api/problem";

/** The refusals several team operations share, so each has one code and one text. */
export const teamError = {
  archived: (): ApiProblem =>
    new ApiProblem(409, "team_archived", "This team is archived. Restore it first"),
  automatic: (): ApiProblem =>
    new ApiProblem(
      409,
      "automatic_team",
      "All Agents is automatic: it cannot be renamed, archived, transferred, joined or left, and its members cannot be edited",
    ),
  forbidden: (message: string): ApiProblem => new ApiProblem(403, "forbidden", message),
  nameTaken: (): ApiProblem =>
    new ApiProblem(409, "name_taken", "A team with that name already exists in this workspace"),
  notMember: (): ApiProblem => new ApiProblem(404, "not_found", "Not found"),
  ownerStays: (): ApiProblem =>
    new ApiProblem(
      409,
      "owner_cannot_leave",
      "A team always has an owner. Transfer ownership first",
    ),
};

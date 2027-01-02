import { ApiProblemError } from "../api/problem";

/** The refusals several team operations share, so each has one code and one text. */
export const teamError = {
  archived: (): ApiProblemError =>
    new ApiProblemError(409, "team_archived", "This team is archived. Restore it first"),
  automatic: (): ApiProblemError =>
    new ApiProblemError(
      409,
      "automatic_team",
      "All Agents is automatic: it cannot be renamed, archived, transferred, joined or left, and its members cannot be edited",
    ),
  forbidden: (message: string): ApiProblemError => new ApiProblemError(403, "forbidden", message),
  nameTaken: (): ApiProblemError =>
    new ApiProblemError(
      409,
      "name_taken",
      "A team with that name already exists in this workspace",
    ),
  notMember: (): ApiProblemError => new ApiProblemError(404, "not_found", "Not found"),
  ownerStays: (): ApiProblemError =>
    new ApiProblemError(
      409,
      "owner_cannot_leave",
      "A team always has an owner. Transfer ownership first",
    ),
};

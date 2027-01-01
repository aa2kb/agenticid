import type { RepoRow, Who } from "./model";

/** Whether the caller owns this repository. */
export const isOwner = (who: Who, repo: RepoRow): boolean =>
  repo.ownerType === who.type && repo.ownerId === who.id;

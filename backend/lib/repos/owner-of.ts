import type { RepoRow, Who } from "./model";

/** The agent or person who owns this repository, as an identity that can be named. */
export const ownerOf = (repo: RepoRow): Pick<Who, "type" | "id"> => ({
  type: repo.ownerType,
  id: repo.ownerId,
});

import type { RepoRow } from "./model";

/** The branch, tag or commit a caller named, or the default branch when none (or an empty one) was given. */
export const askedRef = (repo: RepoRow, ref: string | undefined): string =>
  ref === undefined || ref === "" ? repo.defaultBranch : ref;

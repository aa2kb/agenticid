import type { Flag, Positional } from "../types";

/** The repository a command works on. */
export const REPO_ARGUMENT: Positional = {
  name: "repository",
  description: "Repository id (rp_…, see `repos list`)",
  required: true,
};

/** `--ref`: which version of the repository to read. */
export const VERSION_FLAG: Flag = {
  name: "ref",
  type: "string",
  description: "A branch, tag or commit id (default: the default branch)",
};

/** `--limit`, for a list of a repository. */
export const LIMIT_FLAG: Flag = {
  name: "limit",
  type: "number",
  description: "How many (at most 100)",
};

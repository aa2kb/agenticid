import { ApiProblemError } from "../api/problem";

const REPO_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const DESCRIPTION_MAX = 500;

export type RepoInput = { name: string; description?: string | undefined };

/** The name and description of a new repository, trimmed and checked. */
export function newRepoFields(input: RepoInput): { name: string; description: string } {
  const name = input.name.trim();
  const description = (input.description ?? "").trim();
  if (!REPO_NAME.test(name) || name.toLowerCase().endsWith(".git")) {
    throw new ApiProblemError(
      422,
      "invalid_name",
      "Use 1 to 100 letters, digits, dots, hyphens or underscores, starting with a letter or digit, without a .git ending",
    );
  }
  if (description.length > DESCRIPTION_MAX) {
    throw new ApiProblemError(
      422,
      "invalid_description",
      "The description can be 500 characters at most",
    );
  }
  return { name, description };
}

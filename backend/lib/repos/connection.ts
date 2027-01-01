import type { GrantRole, Who } from "./model";
import { openRepo } from "./open-repo";
import { repoLinks } from "./repo-links";

export type Connection = {
  cloneUrl: string;
  url: string;
  defaultBranch: string;
  username: string;
  password: string;
  tokenScopes: GrantRole[];
  commands: { clone: string; cloneWithToken: string };
};

/** What a person or agent needs to use native Git. The password is the caller's own token, created separately. */
export async function connection(who: Who, origin: string, repoId: string): Promise<Connection> {
  const { repo, role } = await openRepo(who, repoId);
  const { url, cloneUrl } = repoLinks(origin, repo);
  return {
    cloneUrl,
    url,
    defaultBranch: repo.defaultBranch,
    username: "git",
    password: "An AgenticID Git token for this repository (create one with `repos tokens create`)",
    tokenScopes: role === "read" ? ["read"] : ["read", "write"],
    commands: {
      clone: `git clone ${cloneUrl}`,
      cloneWithToken: `git -c credential.helper= -c credential.helper='!f() { echo username=git; echo "password=$AGENTICID_GIT_TOKEN"; }; f' clone ${cloneUrl}`,
    },
  };
}

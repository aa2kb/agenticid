import { withRepo } from "./backend";

const TOKEN_SECONDS = 60;

/** Where the storage serves one repository over Git's HTTP protocol, with a token that lasts a minute. Both stay in the Worker. */
export const upstream = async (
  repoId: string,
  scope: "read" | "write",
): Promise<{ remote: string; plaintext: string }> =>
  withRepo(repoId, async (handle) => {
    const [{ remote }, { plaintext }] = await Promise.all([
      handle.info(),
      handle.createToken(scope, TOKEN_SECONDS),
    ]);
    return { remote, plaintext };
  });

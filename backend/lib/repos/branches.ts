import type { Who } from "./model";
import { openRepo } from "./open-repo";
import { parseBranches } from "./parse-branches";
import type { BranchTip } from "./parse-branches";
import { storageFailed } from "./storage-failed";
import { upstream } from "./upstream";

export type Branch = BranchTip & { default: boolean };

async function advertised(repoId: string): Promise<BranchTip[]> {
  const { remote, plaintext } = await upstream(repoId, "read");
  try {
    const answer = await fetch(`${remote}/info/refs?service=git-upload-pack`, {
      headers: { authorization: `Bearer ${plaintext}` },
    });
    if (!answer.ok) throw new Error(`ref advertisement answered ${answer.status}`);
    return parseBranches(new Uint8Array(await answer.arrayBuffer()));
  } catch (error) {
    throw storageFailed(error);
  }
}

/** The branches of a repository: the default one first, the others by name. */
export async function branches(who: Who, repoId: string): Promise<Branch[]> {
  const { repo } = await openRepo(who, repoId);
  const found = await advertised(repo.id);
  return found
    .map((tip) => ({ ...tip, default: tip.name === repo.defaultBranch }))
    .toSorted((a, b) => Number(b.default) - Number(a.default) || a.name.localeCompare(b.name));
}

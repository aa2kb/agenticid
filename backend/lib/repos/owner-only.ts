import { forbidden } from "./forbidden";
import type { Opened, Who } from "./model";
import { openRepo } from "./open-repo";

/** Opens a repository for its owner; anyone else who can see it is refused. */
export async function ownerOnly(who: Who, repoId: string): Promise<Opened> {
  const opened = await openRepo(who, repoId);
  if (opened.role !== "owner") throw forbidden("Only the repository's owner manages access");
  return opened;
}

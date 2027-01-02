import { notFound } from "../api/not-found";
import type { Who } from "./model";
import { openRepo } from "./open-repo";
import { shownRepos } from "./shown-repos";
import type { ApiRepo } from "./shown-repos";

/** One repository the caller may open. */
export async function getRepo(who: Who, origin: string, repoId: string): Promise<ApiRepo> {
  const { repo } = await openRepo(who, repoId);
  const [shown] = await shownRepos(who, origin, [repo]);
  if (!shown) throw notFound();
  return shown;
}

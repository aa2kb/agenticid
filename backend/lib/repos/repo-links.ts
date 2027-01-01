import { APP_URL } from "@/lib/brand";

/** A repository's page in the app, and the remote Git uses. `origin` is the host the caller asked. */
export const repoLinks = (
  origin: string,
  repo: { id: string; name: string },
): { url: string; cloneUrl: string } => ({
  url: `${APP_URL}/repositories/${repo.id}`,
  cloneUrl: `${origin}/git/${repo.id}/${repo.name}.git`,
});

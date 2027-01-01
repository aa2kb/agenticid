const SERVICES = ["git-upload-pack", "git-receive-pack"] as const;

/** What a Git request is for: `git-upload-pack` is clone, fetch and pull; `git-receive-pack` is push. */
export type GitService = (typeof SERVICES)[number];

/** The service with this name, if Git has it. */
export const gitService = (name: string | null | undefined): GitService | undefined =>
  SERVICES.find((service) => service === name);

/** Keep the full response for parity, validating fields only when consumed. */
export type Outcome = { ok: boolean; code: string | null; data: unknown };

/** Authenticated actor for a repository parity step. */
export type Actor = { id: string; type: "agent" | "user"; key: string; cookie: string };

type Grant = { subjectType: "agent" | "user"; subjectId: string; role: string };

/** Operations common to the agent CLI, public API and signed-in console. */
export type Surface = {
  list: (who: Actor, scope?: string) => Promise<Outcome>;
  create: (who: Actor, name: string, description?: string) => Promise<Outcome>;
  get: (who: Actor, id: string) => Promise<Outcome>;
  connect: (who: Actor, id: string) => Promise<Outcome>;
  branches: (who: Actor, id: string) => Promise<Outcome>;
  files: (who: Actor, id: string, ref?: string) => Promise<Outcome>;
  content: (who: Actor, id: string, file: string) => Promise<Outcome>;
  file: (who: Actor, id: string, file: string) => Promise<Outcome>;
  commits: (who: Actor, id: string) => Promise<Outcome>;
  commit: (who: Actor, id: string, sha: string) => Promise<Outcome>;
  access: (who: Actor, id: string) => Promise<Outcome>;
  candidates: (who: Actor, id: string) => Promise<Outcome>;
  grant: (who: Actor, id: string, grant: Grant) => Promise<Outcome>;
  update: (who: Actor, id: string, change: { grantId: string; role: string }) => Promise<Outcome>;
  revoke: (who: Actor, id: string, grantId: string) => Promise<Outcome>;
  tokens: (who: Actor, id: string) => Promise<Outcome>;
  mint: (who: Actor, id: string, token: { scope: string; expiresIn?: number }) => Promise<Outcome>;
  unmint: (who: Actor, id: string, tokenId: string) => Promise<Outcome>;
  activity: (who: Actor, id: string) => Promise<Outcome>;
};

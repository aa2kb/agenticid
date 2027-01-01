import { cli } from "../../../support/teams-world";
import type { Surface } from "./surface";

/** Exercise each operation through the real agent command line. */
export const viaCli: Surface = {
  list: (who, scope) =>
    cli(
      who,
      "repos",
      "list",
      ...(scope !== undefined && scope.length > 0 ? ["--scope", scope] : []),
    ),
  create: (who, name, description) =>
    cli(
      who,
      "repos",
      "create",
      name,
      ...(description !== undefined && description.length > 0
        ? ["--description", description]
        : []),
    ),
  get: (who, id) => cli(who, "repos", "get", id),
  connect: (who, id) => cli(who, "repos", "connect", id),
  branches: (who, id) => cli(who, "repos", "branches", "list", id),
  files: (who, id, ref) =>
    cli(
      who,
      "repos",
      "files",
      "list",
      id,
      ...(ref !== undefined && ref.length > 0 ? ["--ref", ref] : []),
    ),
  content: (who, id, file) =>
    cli(who, "repos", "download", id, "--path", file, "--range", "bytes=0-2", "--out", file),
  file: (who, id, file) => cli(who, "repos", "files", "get", id, file),
  commits: (who, id) => cli(who, "repos", "commits", "list", id),
  commit: (who, id, sha) => cli(who, "repos", "commits", "get", id, sha),
  access: (who, id) => cli(who, "repos", "access", "list", id),
  candidates: (who, id) => cli(who, "repos", "access", "candidates", id),
  grant: (who, id, grant) =>
    cli(
      who,
      "repos",
      "access",
      "grant",
      id,
      `--${grant.subjectType}`,
      grant.subjectId,
      "--role",
      grant.role,
    ),
  update: (who, id, { grantId, role }) =>
    cli(who, "repos", "access", "update", id, grantId, "--role", role),
  revoke: (who, id, grantId) => cli(who, "repos", "access", "revoke", id, grantId),
  tokens: (who, id) => cli(who, "repos", "tokens", "list", id),
  mint: (who, id, { scope, expiresIn }) =>
    cli(
      who,
      "repos",
      "tokens",
      "create",
      id,
      "--scope",
      scope,
      ...(expiresIn === undefined ? [] : ["--expires-in", String(expiresIn)]),
    ),
  unmint: (who, id, tokenId) => cli(who, "repos", "tokens", "revoke", id, tokenId),
  activity: (who, id) => cli(who, "repos", "activity", id),
};

/** The Repositories API's shapes, declared once: validation and the OpenAPI description come from these. */
import { z } from "@hono/zod-openapi";

import { TOKEN_TTL } from "./tokens";

const path = (name: string, description: string): z.ZodString =>
  z.string().openapi({ param: { name, in: "path" }, description });
const grantRole = z.enum(["read", "write"]);
const identity = z.object({ type: z.enum(["agent", "user"]), id: z.string(), name: z.string() });
const subject = z.object({
  type: z.enum(["agent", "team", "user"]),
  id: z.string(),
  name: z.string(),
});

export const repoParam = z.object({ id: path("id", "The repository id (rp_…)") });
export const commitParam = repoParam.extend({
  sha: path("sha", "The full 40 character commit id"),
});
export const accessParam = repoParam.extend({
  grantId: path("grantId", "The access grant id (rg_…)"),
});
export const tokenParam = repoParam.extend({ tokenId: path("tokenId", "The token id (rt_…)") });

export const listQuery = z.object({
  scope: z.enum(["mine", "shared"]).optional().openapi({
    description: "`mine`: repositories you own; `shared`: those shared with you. Omit for both",
  }),
});
const ref = z
  .string()
  .max(250)
  .optional()
  .openapi({ description: "A branch, tag or commit id. Default: the default branch" });
export const filesQuery = z.object({
  ref,
  path: z
    .string()
    .max(1000)
    .optional()
    .openapi({ description: "A folder, like `src/lib`. Default: the root" }),
});
export const fileQuery = z.object({
  ref,
  path: z.string().min(1).max(1000).openapi({ description: "The file, like `README.md`" }),
});
export const commitsQuery = z.object({
  ref,
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).max(100_000).optional(),
});
export const activityQuery = z.object({
  cursor: z.string().max(20).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const repoSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    owner: identity,
    role: z
      .enum(["owner", "write", "read"])
      .openapi({ description: "What you may do with this repository" }),
    shared: z.boolean(),
    defaultBranch: z.string(),
    url: z.string().openapi({ description: "The permanent link in the app" }),
    cloneUrl: z.string().openapi({
      description: "The HTTPS Git remote. Authenticate with an AgenticID Git token as the password",
    }),
    createdAt: z.number(),
    updatedAt: z.number(),
  })
  .openapi("Repository");

export const repoInput = z
  .strictObject({
    name: z.string().min(1).max(100).openapi({ example: "warehouse-sync" }),
    description: z.string().max(500).optional(),
  })
  .openapi("RepositoryInput");

export const connectionSchema = z
  .object({
    cloneUrl: z.string(),
    url: z.string(),
    defaultBranch: z.string(),
    username: z.string(),
    password: z.string(),
    tokenScopes: z.array(grantRole),
    commands: z.object({ clone: z.string(), cloneWithToken: z.string() }),
  })
  .openapi("RepositoryConnection");

export const branchSchema = z
  .object({ name: z.string(), sha: z.string(), default: z.boolean() })
  .openapi("RepositoryBranch");

const person = z.object({ name: z.string(), email: z.string() });
export const commitSchema = z
  .object({
    sha: z.string(),
    message: z.string(),
    author: person,
    committer: person,
    parents: z.array(z.string()),
    tree: z.string(),
    authoredAt: z.number(),
    committedAt: z.number(),
  })
  .openapi("RepositoryCommit");

export const commitDetailSchema = commitSchema
  .extend({
    changes: z
      .array(z.object({ path: z.string(), change: z.enum(["added", "modified", "deleted"]) }))
      .openapi({ description: "Paths that differ from the first parent, at most 300" }),
    changesTruncated: z.boolean(),
  })
  .openapi("RepositoryCommitDetail");

export const filesSchema = z
  .object({
    ref: z.string(),
    path: z.string(),
    commit: commitSchema
      .nullable()
      .openapi({ description: "The newest commit of the ref; null while the repository is empty" }),
    commitCount: z.number().openapi({ description: "Commits on the ref, counted up to 1000" }),
    entries: z.array(
      z.object({
        name: z.string(),
        path: z.string(),
        type: z.enum(["folder", "file", "symlink", "submodule"]),
        sha: z.string(),
        lastCommit: z
          .object({
            sha: z.string(),
            message: z.string(),
            author: z.string(),
            authoredAt: z.number(),
          })
          .nullable()
          .openapi({ description: "Null when the change is older than the last 50 commits" }),
      }),
    ),
  })
  .openapi("RepositoryFiles");

export const fileSchema = z
  .object({
    path: z.string(),
    ref: z.string(),
    commit: z.string(),
    size: z.number(),
    truncated: z
      .boolean()
      .openapi({ description: "True above 1 MiB: `content` is null, clone to read it" }),
    encoding: z.enum(["utf-8", "base64"]),
    content: z.string().nullable(),
  })
  .openapi("RepositoryFile");

export const accessSchema = z
  .object({
    id: z.string(),
    subject,
    role: grantRole,
    createdAt: z.number(),
    updatedAt: z.number(),
  })
  .openapi("RepositoryAccess");
export const accessListSchema = z
  .object({ owner: identity, access: z.array(accessSchema) })
  .openapi("RepositoryAccessList");
export const accessInput = z
  .strictObject({
    subjectType: z.enum(["agent", "team", "user"]),
    subjectId: z.string().min(1).max(100),
    role: grantRole,
  })
  .openapi("RepositoryAccessInput");
export const accessUpdate = z.strictObject({ role: grantRole }).openapi("RepositoryAccessUpdate");
export const candidatesSchema = z
  .object({
    agents: z.array(z.object({ id: z.string(), name: z.string(), slug: z.string() })),
    teams: z.array(
      z.object({ id: z.string(), name: z.string(), kind: z.enum(["custom", "all_agents"]) }),
    ),
    people: z.array(z.object({ id: z.string(), name: z.string(), email: z.string() })),
  })
  .openapi("RepositoryCandidates");

export const tokenSchema = z
  .object({
    id: z.string(),
    scope: grantRole,
    prefix: z.string(),
    status: z.enum(["active", "expired", "revoked"]),
    createdAt: z.number(),
    expiresAt: z.number(),
    lastUsedAt: z.number().nullable(),
    revokedAt: z.number().nullable(),
  })
  .openapi("RepositoryToken");
export const tokenInput = z
  .strictObject({
    scope: grantRole,
    expiresIn: z.number().int().min(TOKEN_TTL.min).max(TOKEN_TTL.max).optional().openapi({
      description: "Seconds until the token expires, 60 to 7776000 (90 days). Default 86400",
    }),
  })
  .openapi("RepositoryTokenInput");
export const createdTokenSchema = z
  .object({
    token: tokenSchema,
    secret: z.string().openapi({ description: "Shown this once. It cannot be read again" }),
  })
  .openapi("CreatedRepositoryToken");

export const eventSchema = z
  .object({
    id: z.string(),
    action: z.string(),
    title: z.string(),
    at: z.string(),
    actor: subject,
    subject: subject.nullable(),
    detail: z.string(),
  })
  .openapi("RepositoryEvent");

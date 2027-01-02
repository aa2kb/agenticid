/** The Repositories API's shapes, declared once: validation and the OpenAPI description come from these. */
import { z } from "@hono/zod-openapi";

import { grantRole, identitySchema, subjectSchema } from "./subject-schemas";

const DESCRIPTION_MAX = 500;
/** What the platform calls the encoding of text. */
const { encoding: TEXT_ENCODING } = new TextDecoder();
/** How a file's content is written in a JSON answer: as it is, or as base64 when it is not text. */
export const FILE_ENCODINGS = [TEXT_ENCODING, "base64"] as const;

export const repoSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    owner: identitySchema,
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
    description: z.string().max(DESCRIPTION_MAX).optional(),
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

const pathChange = z.object({
  path: z.string(),
  change: z.enum(["added", "modified", "deleted"]),
});

export const commitDetailSchema = commitSchema
  .extend({
    changes: z
      .array(pathChange)
      .openapi({ description: "Paths that differ from the first parent, at most 300" }),
    changesTruncated: z.boolean(),
  })
  .openapi("RepositoryCommitDetail");

const lastCommitSchema = z.object({
  sha: z.string(),
  message: z.string(),
  author: z.string(),
  authoredAt: z.number(),
});
const fileEntrySchema = z.object({
  name: z.string(),
  path: z.string(),
  type: z.enum(["folder", "file", "symlink", "submodule"]),
  sha: z.string(),
  lastCommit: lastCommitSchema
    .nullable()
    .openapi({ description: "Null when the change is older than the last 50 commits" }),
});

export const filesSchema = z
  .object({
    ref: z.string(),
    path: z.string(),
    commit: commitSchema
      .nullable()
      .openapi({ description: "The newest commit of the ref; null while the repository is empty" }),
    commitCount: z.number().openapi({ description: "Commits on the ref, counted up to 1000" }),
    entries: z.array(fileEntrySchema),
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
    encoding: z.enum(FILE_ENCODINGS),
    content: z.string().nullable(),
  })
  .openapi("RepositoryFile");

export const eventSchema = z
  .object({
    id: z.string(),
    action: z.string(),
    title: z.string(),
    at: z.string(),
    actor: subjectSchema,
    subject: subjectSchema.nullable(),
    detail: z.string(),
  })
  .openapi("RepositoryEvent");

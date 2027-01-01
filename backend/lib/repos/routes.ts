import { OpenAPIHono, z } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { invalidRequest } from "../api/invalid";
import { body, json, keyIdentity, routeWith } from "../api/route";
import type { ApiEnv } from "../api/route";
import { errorBody } from "../api/schemas";
/**
 * The Repositories API, written once and mounted twice: /v1/repos… for agent keys and /api/repos… for the console (the
 * signed-in person, acting as themself). Both call the same services, so both enforce the same permissions. Every
 * operation has a command in the `agenticid` CLI .
 */
import { withSharing, sharingSchema } from "../workspace/sharing";
import type { Who } from "./access";
import { repoActivity } from "./activity";
import { branches, fileContent, files, getCommit, listCommits, readFile } from "./content";
import { candidates, listAccess, removeAccess, share, updateAccess } from "./grants";
import { connection, createRepo, getRepo, listRepos } from "./repos";
import {
  accessInput,
  accessListSchema,
  accessParam,
  accessSchema,
  accessUpdate,
  activityQuery,
  branchSchema,
  candidatesSchema,
  commitParam,
  commitDetailSchema,
  commitSchema,
  commitsQuery,
  connectionSchema,
  createdTokenSchema,
  eventSchema,
  fileQuery,
  fileSchema,
  filesQuery,
  filesSchema,
  listQuery,
  repoInput,
  repoParam,
  repoSchema,
  tokenInput,
  tokenParam,
  tokenSchema,
} from "./schemas";
import { createToken, listTokens, revokeToken } from "./tokens";

type Context = {
  var: { actor: { workspaceId: string; readAgentId?: string; agentId: string; userId?: string } };
  req: { url: string };
};
/** An agent with its key, or (the console sets no agent) the signed-in person. */
const who = (c: Context): Who => {
  const { workspaceId, agentId, userId } = c.var.actor;
  return !agentId && userId
    ? { workspaceId, type: "user", id: userId }
    : { workspaceId, type: "agent", id: c.var.actor.readAgentId ?? agentId };
};
const origin = (c: Context): string => new URL(c.req.url).origin;

const STORAGE = {
  503: json(
    errorBody,
    "Git storage is not set up or did not answer (`repos_unavailable`, `repo_storage_unavailable`)",
  ),
};
const INVALID = { 422: json(errorBody, "A value or a name is not valid") };

export const keyRepoIdentity: MiddlewareHandler<ApiEnv> = keyIdentity;

export function repoRoutes(
  prefix: string,
  identify: MiddlewareHandler<ApiEnv>,
  documented: boolean,
): OpenAPIHono<ApiEnv> {
  const route = <const R extends Parameters<typeof routeWith>[2]>(r: R) =>
    routeWith(identify, documented, r);
  const p = (path: string): string => `${prefix}/repos${path}`;
  const tags = ["Repositories"];
  const bytes = {
    description: "Opaque file bytes",
    content: { "application/octet-stream": { schema: z.string().openapi({ format: "binary" }) } },
  };
  const one = <S extends z.ZodType>(name: string, schema: S, description: string) =>
    json(z.object({ [name]: schema }) as z.ZodObject<Record<string, S>>, description);

  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(
      route({
        method: "get",
        path: p(""),
        tags,
        summary: "The repositories you own or that are shared with you",
        request: { query: listQuery },
        responses: {
          200: json(
            z.object({ repositories: z.array(repoSchema.extend({ sharing: sharingSchema })) }),
            "Repositories",
          ),
        },
      }),
      async (c) =>
        c.json(
          {
            repositories: await withSharing(
              "repo",
              who(c).workspaceId,
              await listRepos(who(c), origin(c), c.req.valid("query").scope),
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p(""),
        tags,
        summary: "Create a repository",
        description:
          "The repository is empty, private to you, and you are its owner. There is no limit on how many you create.",
        request: { body: body(repoInput) },
        responses: {
          201: one("repository", repoSchema, "The new repository"),
          ...INVALID,
          ...STORAGE,
        },
      }),
      async (c) =>
        c.json({ repository: await createRepo(who(c), origin(c), c.req.valid("json")) }, 201),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}"),
        tags,
        summary: "One repository (Read)",
        request: { params: repoParam },
        responses: { 200: one("repository", repoSchema, "The repository") },
      }),
      async (c) =>
        c.json({ repository: await getRepo(who(c), origin(c), c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/connection"),
        tags,
        summary: "How to connect with Git (Read)",
        request: { params: repoParam },
        responses: {
          200: one("connection", connectionSchema, "The remote and how to authenticate"),
        },
      }),
      async (c) =>
        c.json({ connection: await connection(who(c), origin(c), c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/branches"),
        tags,
        summary: "Branches (Read)",
        request: { params: repoParam },
        responses: {
          200: json(
            z.object({ branches: z.array(branchSchema) }),
            "Branches, the default branch first",
          ),
          ...STORAGE,
        },
      }),
      async (c) => c.json({ branches: await branches(who(c), c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/files"),
        tags,
        summary: "The files of a folder, at a branch or commit (Read)",
        request: { params: repoParam, query: filesQuery },
        responses: { 200: json(filesSchema, "Folders first"), ...INVALID, ...STORAGE },
      }),
      async (c) => c.json(await files(who(c), c.req.valid("param").id, c.req.valid("query")), 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/content"),
        tags,
        summary: "Stream a repository file, optionally with a byte Range (Read)",
        request: { params: repoParam, query: fileQuery },
        responses: {
          200: bytes,
          206: bytes,
          416: { description: "Unsatisfiable byte range" },
          ...INVALID,
          ...STORAGE,
        },
      }),
      async (c) =>
        (await fileContent(
          who(c),
          c.req.valid("param").id,
          c.req.valid("query"),
          c.req.header("range"),
        )) as never,
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/file"),
        tags,
        summary: "Read a file (Read)",
        request: { params: repoParam, query: fileQuery },
        responses: { 200: one("file", fileSchema, "The file"), ...INVALID, ...STORAGE },
      }),
      async (c) =>
        c.json(
          { file: await readFile(who(c), c.req.valid("param").id, c.req.valid("query")) },
          200,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/commits"),
        tags,
        summary: "Commits, newest first (Read)",
        description: "Follows the first parent. Pass `next` as `offset` for the next page.",
        request: { params: repoParam, query: commitsQuery },
        responses: {
          200: json(
            z.object({
              ref: z.string(),
              commits: z.array(commitSchema),
              next: z.number().nullable(),
            }),
            "A page of commits",
          ),
          ...STORAGE,
        },
      }),
      async (c) =>
        c.json(await listCommits(who(c), c.req.valid("param").id, c.req.valid("query")), 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/commits/{sha}"),
        tags,
        summary: "One commit (Read)",
        request: { params: commitParam },
        responses: {
          200: one("commit", commitDetailSchema, "The commit and the paths it changed"),
          ...STORAGE,
        },
      }),
      async (c) =>
        c.json(
          { commit: await getCommit(who(c), c.req.valid("param").id, c.req.valid("param").sha) },
          200,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/access"),
        tags,
        summary: "Who has access (owner)",
        request: { params: repoParam },
        responses: { 200: json(accessListSchema, "The owner and every grant") },
      }),
      async (c) => c.json(await listAccess(who(c), c.req.valid("param").id), 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/access/candidates"),
        tags,
        summary: "Agents, teams and people you can share with (owner)",
        request: { params: repoParam },
        responses: { 200: json(candidatesSchema, "Who can be picked") },
      }),
      async (c) => c.json(await candidates(who(c), c.req.valid("param").id), 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/{id}/access"),
        tags,
        summary: "Give an agent, team or person Read or Write (owner)",
        description:
          "Giving a role to someone who has one changes it. The highest of a caller's grants applies.",
        request: { params: repoParam, body: body(accessInput) },
        responses: { 200: one("grant", accessSchema, "The grant"), ...INVALID },
      }),
      async (c) =>
        c.json({ grant: await share(who(c), c.req.valid("param").id, c.req.valid("json")) }, 200),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/{id}/access/{grantId}"),
        tags,
        summary: "Change a grant between Read and Write (owner)",
        description: "Lowering it revokes the write tokens that no longer fit, at once.",
        request: { params: accessParam, body: body(accessUpdate) },
        responses: { 200: one("grant", accessSchema, "The grant"), ...INVALID },
      }),
      async (c) =>
        c.json(
          {
            grant: await updateAccess(
              who(c),
              c.req.valid("param").id,
              c.req.valid("param").grantId,
              c.req.valid("json"),
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "delete",
        path: p("/{id}/access/{grantId}"),
        tags,
        summary: "Remove a grant (owner)",
        description:
          "Access from another grant stays. Tokens that no longer fit are revoked at once.",
        request: { params: accessParam },
        responses: { 200: json(z.object({ id: z.string(), revoked: z.literal(true) }), "Removed") },
      }),
      async (c) =>
        c.json(
          await removeAccess(who(c), c.req.valid("param").id, c.req.valid("param").grantId),
          200,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/tokens"),
        tags,
        summary: "Your Git tokens for a repository",
        description: "Only your own. Secrets are never returned.",
        request: { params: repoParam },
        responses: { 200: json(z.object({ tokens: z.array(tokenSchema) }), "Your tokens") },
      }),
      async (c) => c.json({ tokens: await listTokens(who(c), c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/{id}/tokens"),
        tags,
        summary: "Create a Git token for yourself",
        description:
          "A read token clones, fetches and pulls; a write token also pushes and needs Write access. The `secret` is in this answer only.",
        request: { params: repoParam, body: body(tokenInput) },
        responses: { 201: json(createdTokenSchema, "The token and its secret"), ...INVALID },
      }),
      async (c) =>
        c.json(await createToken(who(c), c.req.valid("param").id, c.req.valid("json")), 201),
    )
    .openapi(
      route({
        method: "delete",
        path: p("/{id}/tokens/{tokenId}"),
        tags,
        summary: "Revoke one of your Git tokens",
        request: { params: tokenParam },
        responses: { 200: json(z.object({ id: z.string(), revoked: z.literal(true) }), "Revoked") },
      }),
      async (c) =>
        c.json(
          await revokeToken(who(c), c.req.valid("param").id, c.req.valid("param").tokenId),
          200,
        ),
    )
    .openapi(
      route({
        method: "get",
        path: p("/{id}/activity"),
        tags,
        summary: "What happened to a repository, as far as you may see it",
        request: { params: repoParam, query: activityQuery },
        responses: {
          200: json(
            z.object({ events: z.array(eventSchema), next: z.string().nullable() }),
            "Newest first",
          ),
        },
      }),
      async (c) =>
        c.json(await repoActivity(who(c), c.req.valid("param").id, c.req.valid("query")), 200),
    );
}

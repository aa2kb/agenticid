import { OpenAPIHono, z } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { invalidRequest } from "../api/invalid";
import { ApiProblem } from "../api/problem";
import { body, json, keyIdentity, routeWith } from "../api/route";
import type { ApiEnv } from "../api/route";
import { errorBody } from "../api/schemas";
import { requireDriveSelf } from "../keys/require-drive-self";
/**
 * The Drive API, written once and mounted twice: /v1/drives… for agent keys (scope drive:self) and /api/drives… for
 * the console (Clerk session plus the agent the person is acting as). Both call the same services, so both enforce
 * the same permissions.
 */
import { withSharing, sharingSchema } from "../workspace/sharing";
import { fileResponse, unsatisfiable } from "./deliver";
import { createSharedDrive, driveInfo, listDrives, renameDrive, retryProvision } from "./drives";
import type { Who } from "./drives";
import { candidates, listGrants, putGrant, removeGrant, transferOwnership } from "./grants";
import { MAX_FILE_BYTES } from "./names";
import { createFolder, fileInfo, listNodes, readFile, uploadFile } from "./nodes";
import {
  candidateTeam,
  downloadQuery,
  driveInput,
  driveParam,
  driveSchema,
  folderInput,
  grantInput,
  grantParams,
  grantSchema,
  listQuery,
  listingSchema,
  nodeParams,
  nodeSchema,
  transferInput,
  uploadQuery,
} from "./schemas";

const who = (c: {
  var: { actor: { workspaceId: string; readAgentId?: string; agentId: string } };
}): Who => ({
  workspaceId: c.var.actor.workspaceId,
  agentId: c.var.actor.readAgentId ?? c.var.actor.agentId,
});

const NOT_READY = {
  503: json(
    errorBody,
    "The drive's storage is not ready or not configured (`drive_not_ready`, `storage_unavailable`)",
  ),
};

/** The key authentication of /v1 plus the drive:self scope. */
export const keyDriveIdentity: MiddlewareHandler<ApiEnv> = async (c, next) => {
  await keyIdentity(c, async () => {
    requireDriveSelf(c.var.actor);
    await next();
  });
};

/**
 * `prefix`: "/v1" or "/api". `identify` sets the calling agent as `actor`. `documented`: the public API lists these
 * routes under the agent-key security scheme.
 */
export function driveRoutes(
  prefix: string,
  identify: MiddlewareHandler<ApiEnv>,
  documented: boolean,
): OpenAPIHono<ApiEnv> {
  const route = <const R extends Parameters<typeof routeWith>[2]>(r: R) =>
    routeWith(identify, documented, r);
  const p = (path: string): string => `${prefix}${path}`;

  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(
      route({
        method: "get",
        path: p("/drives"),
        tags: ["Drive"],
        summary: "Your drives: My Drive first, then the Shared Drives you own or were given",
        description:
          "My Drive is private to you. A Shared Drive has one owner; `role` is what you may do on each.",
        responses: {
          200: json(
            z.object({ drives: z.array(driveSchema.extend({ sharing: sharingSchema })) }),
            "Drives you can see",
          ),
        },
      }),
      async (c) =>
        c.json(
          { drives: await withSharing("drive", who(c).workspaceId, await listDrives(who(c))) },
          200,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p("/drives"),
        tags: ["Drive"],
        summary: "Create a Shared Drive you own",
        description:
          "Creates the drive and its private bucket. If the bucket cannot be created right now the drive is still created with `storage: failed`; retry with `POST /drives/{id}/provision`.",
        request: { body: body(driveInput) },
        responses: { 201: json(z.object({ drive: driveSchema }), "The new drive") },
      }),
      async (c) =>
        c.json({ drive: await createSharedDrive(who(c), c.req.valid("json").name) }, 201),
    )
    .openapi(
      route({
        method: "get",
        path: p("/drives/{id}"),
        tags: ["Drive"],
        summary: "One drive you can see",
        request: { params: driveParam },
        responses: { 200: json(z.object({ drive: driveSchema }), "The drive") },
      }),
      async (c) => c.json({ drive: await driveInfo(who(c), c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "patch",
        path: p("/drives/{id}"),
        tags: ["Drive"],
        summary: "Rename a Shared Drive (owner)",
        description:
          "Only the name changes. The bucket, the file keys and the contents stay as they are.",
        request: { params: driveParam, body: body(driveInput) },
        responses: { 200: json(z.object({ drive: driveSchema }), "The drive") },
      }),
      async (c) =>
        c.json(
          { drive: await renameDrive(who(c), c.req.valid("param").id, c.req.valid("json").name) },
          200,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p("/drives/{id}/provision"),
        tags: ["Drive"],
        summary: "Retry creating the drive's bucket (owner or editor)",
        description:
          "Safe to repeat: every attempt uses the same bucket name, so there is never a second bucket.",
        request: { params: driveParam },
        responses: {
          200: json(z.object({ drive: driveSchema }), "The drive, `storage: ready`"),
          ...NOT_READY,
        },
      }),
      async (c) => c.json({ drive: await retryProvision(who(c), c.req.valid("param").id) }, 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/drives/{id}/nodes"),
        tags: ["Drive"],
        summary: "The folders and files of a folder, or of the root",
        description:
          "Folders first, then by name. `q` keeps the names containing the text, in this folder only.",
        request: { params: driveParam, query: listQuery },
        responses: {
          200: json(
            listingSchema,
            "A page of items; pass `next` as `cursor` for the following page",
          ),
        },
      }),
      async (c) => {
        const { parent, q, cursor, limit } = c.req.valid("query");
        return c.json(
          await listNodes(who(c), c.req.valid("param").id, { parentId: parent, q, cursor, limit }),
          200,
        );
      },
    )
    .openapi(
      route({
        method: "post",
        path: p("/drives/{id}/folders"),
        tags: ["Drive"],
        summary: "Create a folder (owner or editor)",
        request: { params: driveParam, body: body(folderInput) },
        responses: { 201: json(z.object({ node: nodeSchema }), "The folder") },
      }),
      async (c) =>
        c.json(
          { node: await createFolder(who(c), c.req.valid("param").id, c.req.valid("json")) },
          201,
        ),
    )
    .openapi(
      route({
        method: "post",
        path: p("/drives/{id}/files"),
        tags: ["Drive"],
        summary: "Upload a file (owner or editor)",
        description: `The request body is the file's bytes (any content type); the name comes from \`name\`. Up to ${MAX_FILE_BYTES / 1024 / 1024} MiB. An existing name in the folder answers 409. The type the file is served with comes from its extension.`,
        request: { params: driveParam, query: uploadQuery },
        responses: {
          201: json(z.object({ node: nodeSchema }), "The file"),
          413: json(errorBody, "Too large (`file_too_large`)"),
          ...NOT_READY,
        },
      }),
      async (c) => {
        const declared = Number(c.req.header("content-length") ?? 0);
        if (declared > MAX_FILE_BYTES) {
          throw new ApiProblem(
            413,
            "file_too_large",
            `Files can be up to ${MAX_FILE_BYTES / 1024 / 1024} MiB`,
          );
        }
        const { name, parent } = c.req.valid("query");
        const bytes = await c.req.arrayBuffer();
        return c.json(
          {
            node: await uploadFile(who(c), c.req.valid("param").id, {
              parentId: parent,
              name,
              bytes,
            }),
          },
          201,
        );
      },
    )
    .openapi(
      route({
        method: "get",
        path: p("/drives/{id}/files/{nodeId}"),
        tags: ["Drive"],
        summary: "One file's or folder's details",
        request: { params: nodeParams },
        responses: { 200: json(z.object({ node: nodeSchema }), "The item") },
      }),
      async (c) => {
        const { id, nodeId } = c.req.valid("param");
        return c.json({ node: await fileInfo(who(c), id, nodeId) }, 200);
      },
    )
    .openapi(
      route({
        method: "get",
        path: p("/drives/{id}/files/{nodeId}/content"),
        tags: ["Drive"],
        summary: "The file's bytes",
        description:
          "Supports `Range` requests. PNG, JPEG, audio and plain-text types are `inline`; everything else, and anything with `?download=1`, is an attachment.",
        request: { params: nodeParams, query: downloadQuery },
        responses: {
          200: {
            description: "The file",
            content: {
              "application/octet-stream": { schema: z.string().openapi({ format: "binary" }) },
            },
          },
          206: { description: "The requested range" },
          416: { description: "The range cannot be satisfied" },
          ...NOT_READY,
        },
      }),
      async (c) => {
        const { id, nodeId } = c.req.valid("param");
        const file = await readFile(who(c), id, nodeId, {
          range: c.req.header("range"),
          download: Boolean(c.req.valid("query").download),
        });
        return "unsatisfiable" in file ? unsatisfiable(file.unsatisfiable) : fileResponse(file);
      },
    )
    .openapi(
      route({
        method: "get",
        path: p("/drives/{id}/grants"),
        tags: ["Drive"],
        summary: "Who has access to a Shared Drive (owner)",
        request: { params: driveParam },
        responses: {
          200: json(
            z.object({
              owner: z.object({ id: z.string(), name: z.string() }),
              grants: z.array(grantSchema),
            }),
            "The owner and every grant",
          ),
        },
      }),
      async (c) => c.json(await listGrants(who(c), c.req.valid("param").id), 200),
    )
    .openapi(
      route({
        method: "put",
        path: p("/drives/{id}/grants"),
        tags: ["Drive"],
        summary: "Give an agent or an agent team access, or change its role (owner)",
        description:
          "A grant covers the whole drive. An agent that has a direct grant and a team grant gets the higher role.",
        request: { params: driveParam, body: body(grantInput) },
        responses: { 200: json(z.object({ grant: grantSchema }), "The grant") },
      }),
      async (c) =>
        c.json(
          { grant: await putGrant(who(c), c.req.valid("param").id, c.req.valid("json")) },
          200,
        ),
    )
    .openapi(
      route({
        method: "delete",
        path: p("/drives/{id}/grants/{grantId}"),
        tags: ["Drive"],
        summary: "Remove one grant (owner)",
        description: "Other grants of the same agent, such as through a team, stay.",
        request: { params: grantParams },
        responses: { 200: json(z.object({ removed: z.literal(true) }), "Removed") },
      }),
      async (c) => {
        const { id, grantId } = c.req.valid("param");
        await removeGrant(who(c), id, grantId);
        return c.json({ removed: true as const }, 200);
      },
    )
    .openapi(
      route({
        method: "get",
        path: p("/drives/{id}/candidates"),
        tags: ["Drive"],
        summary: "Agents and teams the owner can share with or hand the drive to",
        request: { params: driveParam },
        responses: {
          200: json(
            z.object({
              agents: z.array(z.object({ id: z.string(), name: z.string(), slug: z.string() })),
              teams: z.array(candidateTeam),
            }),
            "Active agents except the owner, All Agents (first) and the active teams the owner belongs to",
          ),
        },
      }),
      async (c) => c.json(await candidates(who(c), c.req.valid("param").id), 200),
    )
    .openapi(
      route({
        method: "post",
        path: p("/drives/{id}/transfer"),
        tags: ["Drive"],
        summary: "Transfer ownership to another workspace agent (owner)",
        description:
          "One operation: the new agent becomes the single owner and you keep Editor access. A team cannot own a drive. Storage, links and the other grants do not change.",
        request: { params: driveParam, body: body(transferInput) },
        responses: {
          200: json(
            z.object({ drive: driveSchema }),
            "The drive as you now see it (role `editor`)",
          ),
        },
      }),
      async (c) =>
        c.json(
          {
            drive: await transferOwnership(
              who(c),
              c.req.valid("param").id,
              c.req.valid("json").agentId,
            ),
          },
          200,
        ),
    );
}

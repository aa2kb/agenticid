/** The Drive API's shapes, declared once: validation and the OpenAPI description come from these. */
import { z } from "@hono/zod-openapi";

import { linkFields } from "../items/link-schema";
import { DRIVE_NAME_MAX, NAME_MAX } from "./limits";

const role = z.enum(["owner", "editor", "viewer"]);

export const driveSchema = z
  .object({
    id: z.string(),
    kind: z.enum(["private", "shared"]),
    name: z.string(),
    role: role.openapi({ description: "What the calling agent may do on this drive" }),
    owner: z.object({ id: z.string(), name: z.string() }),
    storage: z.enum(["ready", "provisioning", "failed"]).openapi({
      description:
        "Whether the drive's private bucket exists. A private drive gets it with its first file",
    }),
    createdAt: z.number(),
    updatedAt: z.number(),
    ...linkFields,
  })
  .openapi("Drive");

export const nodeSchema = z
  .object({
    id: z.string(),
    kind: z.enum(["folder", "file"]),
    name: z.string(),
    parentId: z.string().nullable().openapi({ description: "null at the root of the drive" }),
    contentType: z.string().nullable(),
    size: z.number().nullable(),
    createdBy: z.string(),
    createdAt: z.number(),
    updatedAt: z.number(),
    ...linkFields,
  })
  .openapi("DriveNode");

export const listingSchema = z
  .object({
    folder: nodeSchema.nullable(),
    path: z.array(nodeSchema).openapi({ description: "Folders from the root to this folder" }),
    items: z.array(nodeSchema),
    next: z.string().nullable(),
  })
  .openapi("DriveListing");

export const driveParam = z.object({
  id: z.string().openapi({ param: { name: "id", in: "path" } }),
});
export const nodeParams = driveParam.extend({
  nodeId: z.string().openapi({ param: { name: "nodeId", in: "path" } }),
});
export const grantParams = driveParam.extend({
  grantId: z.string().openapi({ param: { name: "grantId", in: "path" } }),
});

export const driveInput = z
  .strictObject({ name: z.string().min(1).max(DRIVE_NAME_MAX).openapi({ example: "Research" }) })
  .openapi("DriveInput");

export const listQuery = z.object({
  parent: z
    .string()
    .optional()
    .openapi({ description: "A folder id; omit for the root of the drive" }),
  q: z
    .string()
    .max(100)
    .optional()
    .openapi({ description: "Keeps the names that contain this text, in this folder" }),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

export const folderInput = z
  .strictObject({ parentId: z.string().optional(), name: z.string().min(1).max(NAME_MAX) })
  .openapi("FolderInput");

export const uploadQuery = z.object({
  name: z.string().min(1).max(NAME_MAX).openapi({ description: "The file's name" }),
  parent: z.string().optional().openapi({ description: "A folder id; omit for the root" }),
});

export const downloadQuery = z.object({
  download: z
    .enum(["1", "true"])
    .optional()
    .openapi({ description: "Force a download instead of an inline preview" }),
});

export const grantSchema = z
  .object({
    id: z.string(),
    subject: z.object({
      type: z.enum(["agent", "team"]),
      id: z.string(),
      name: z.string(),
      kind: z.enum(["custom", "all_agents"]).optional().openapi({
        description: "For a team: `all_agents` is the automatic team of every active agent",
      }),
      archived: z.boolean().optional().openapi({
        description:
          "For a team: it is archived, so this grant gives nothing until the team is restored",
      }),
    }),
    role: z.enum(["viewer", "editor"]),
    createdAt: z.number(),
  })
  .openapi("DriveGrant");

export const candidateTeam = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["custom", "all_agents"]),
  label: z
    .string()
    .openapi({ description: "How to show it in a picker; All Agents says it is automatic" }),
});

export const grantInput = z
  .strictObject({
    subjectType: z.enum(["agent", "team"]),
    subjectId: z
      .string()
      .min(1)
      .openapi({ description: "An agent id (ag_…) or an agent team id (tm_…)" }),
    role: z.enum(["viewer", "editor"]),
  })
  .openapi("DriveGrantInput");

export const transferInput = z
  .strictObject({
    agentId: z
      .string()
      .min(1)
      .openapi({ description: "The workspace agent that becomes the owner" }),
  })
  .openapi("DriveTransferInput");

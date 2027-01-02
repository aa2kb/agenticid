import { z } from "@hono/zod-openapi";

import { body } from "../api/body";
import { json } from "../api/json";
import type { Operation } from "../api/mounted-route";
import { errorBody } from "../api/schemas";
import { OPAQUE } from "./content-type-for";
import { MAX_FILE_BYTES } from "./limits";
import { NOT_READY, TAGS } from "./operation-parts";
import {
  downloadQuery,
  driveParam,
  folderInput,
  listQuery,
  listingSchema,
  nodeParams,
  nodeSchema,
  uploadQuery,
} from "./schemas";

const nodeReply = z.object({ node: nodeSchema });
const fileBytes = z.string().openapi({ format: "binary" });

export const listNodesOperation = {
  method: "get",
  path: "/drives/{id}/nodes",
  tags: TAGS,
  summary: "The folders and files of a folder, or of the root",
  description:
    "Folders first, then by name. `q` keeps the names containing the text, in this folder only.",
  request: { params: driveParam, query: listQuery },
  responses: {
    200: json(listingSchema, "A page of items; pass `next` as `cursor` for the following page"),
  },
} satisfies Operation;

export const createFolderOperation = {
  method: "post",
  path: "/drives/{id}/folders",
  tags: TAGS,
  summary: "Create a folder (owner or editor)",
  request: { params: driveParam, body: body(folderInput) },
  responses: { 201: json(nodeReply, "The folder") },
} satisfies Operation;

export const uploadFileOperation = {
  method: "post",
  path: "/drives/{id}/files",
  tags: TAGS,
  summary: "Upload a file (owner or editor)",
  description: `The request body is the file's bytes (any content type); the name comes from \`name\`. Up to ${MAX_FILE_BYTES / 1024 / 1024} MiB. An existing name in the folder answers 409. The type the file is served with comes from its extension.`,
  request: { params: driveParam, query: uploadQuery },
  responses: {
    201: json(nodeReply, "The file"),
    413: json(errorBody, "Too large (`file_too_large`)"),
    ...NOT_READY,
  },
} satisfies Operation;

export const fileInfoOperation = {
  method: "get",
  path: "/drives/{id}/files/{nodeId}",
  tags: TAGS,
  summary: "One file's or folder's details",
  request: { params: nodeParams },
  responses: { 200: json(nodeReply, "The item") },
} satisfies Operation;

export const fileContentOperation = {
  method: "get",
  path: "/drives/{id}/files/{nodeId}/content",
  tags: TAGS,
  summary: "The file's bytes",
  description:
    "Supports `Range` requests. PNG, JPEG, audio and plain-text types are `inline`; everything else, and anything with `?download=1`, is an attachment.",
  request: { params: nodeParams, query: downloadQuery },
  responses: {
    200: { description: "The file", content: { [OPAQUE]: { schema: fileBytes } } },
    206: { description: "The requested range" },
    416: { description: "The range cannot be satisfied" },
    ...NOT_READY,
  },
} satisfies Operation;

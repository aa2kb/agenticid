import { z } from "@hono/zod-openapi";

import { body } from "../api/body";
import { json } from "../api/json";
import type { Operation } from "../api/mounted-route";
import { sharingSchema } from "../workspace/sharing";
import { NOT_READY, TAGS } from "./operation-parts";
import { driveInput, driveParam, driveSchema } from "./schemas";

const driveReply = z.object({ drive: driveSchema });
const drivesReply = z.object({ drives: z.array(driveSchema.extend({ sharing: sharingSchema })) });

export const listDrivesOperation = {
  method: "get",
  path: "/drives",
  tags: TAGS,
  summary: "Your drives: My Drive first, then the Shared Drives you own or were given",
  description:
    "My Drive is private to you. A Shared Drive has one owner; `role` is what you may do on each.",
  responses: { 200: json(drivesReply, "Drives you can see") },
} satisfies Operation;

export const createDriveOperation = {
  method: "post",
  path: "/drives",
  tags: TAGS,
  summary: "Create a Shared Drive you own",
  description:
    "Creates the drive and its private bucket. If the bucket cannot be created right now the drive is still created with `storage: failed`; retry with `POST /drives/{id}/provision`.",
  request: { body: body(driveInput) },
  responses: { 201: json(driveReply, "The new drive") },
} satisfies Operation;

export const driveInfoOperation = {
  method: "get",
  path: "/drives/{id}",
  tags: TAGS,
  summary: "One drive you can see",
  request: { params: driveParam },
  responses: { 200: json(driveReply, "The drive") },
} satisfies Operation;

export const renameDriveOperation = {
  method: "patch",
  path: "/drives/{id}",
  tags: TAGS,
  summary: "Rename a Shared Drive (owner)",
  description:
    "Only the name changes. The bucket, the file keys and the contents stay as they are.",
  request: { params: driveParam, body: body(driveInput) },
  responses: { 200: json(driveReply, "The drive") },
} satisfies Operation;

export const provisionDriveOperation = {
  method: "post",
  path: "/drives/{id}/provision",
  tags: TAGS,
  summary: "Retry creating the drive's bucket (owner or editor)",
  description:
    "Safe to repeat: every attempt uses the same bucket name, so there is never a second bucket.",
  request: { params: driveParam },
  responses: { 200: json(driveReply, "The drive, `storage: ready`"), ...NOT_READY },
} satisfies Operation;

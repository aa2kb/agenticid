import { driveBuckets, drives } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { notFound } from "../api/not-found";
import type { OpenedDrive, Who } from "./access";
import { rolesFor } from "./roles-for";

/** One drive this agent may see, with its role and bucket; 404 otherwise. */
export async function openDrive(who: Who, driveId: string): Promise<OpenedDrive> {
  const { workspaceId } = who;
  const [drive] = await db
    .select()
    .from(drives)
    .where(and(eq(drives.workspaceId, workspaceId), eq(drives.id, driveId)))
    .limit(1);
  if (!drive) throw notFound();
  const roles = await rolesFor(who, [drive]);
  const role = roles.get(drive.id);
  if (!role) throw notFound();
  const [bucket] = await db
    .select()
    .from(driveBuckets)
    .where(and(eq(driveBuckets.workspaceId, workspaceId), eq(driveBuckets.driveId, drive.id)))
    .limit(1);
  if (!bucket) throw notFound();
  return { drive, bucket, role };
}

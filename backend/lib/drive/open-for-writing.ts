import { driveNodes } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";
import { can } from "./access";
import type { OpenedDrive, Who } from "./access";
import { checkedName } from "./checked-name";
import { folderTrail } from "./folder-trail";
import { MAX_DEPTH } from "./limits";
import { nameTaken } from "./name-taken";
import type { NodeRow } from "./node-info";
import { openDrive } from "./open-drive";

type Place = {
  driveId: string;
  /** The folder it goes in; empty for the root. */
  parentId: string;
};
/** A name that is free in its folder, ready to store. */
type FreePlace = Pick<NodeRow, "workspaceId" | "driveId" | "parentId" | "name" | "nameKey">;

async function isNameTaken(place: FreePlace): Promise<boolean> {
  const hasName = and(
    eq(driveNodes.driveId, place.driveId),
    eq(driveNodes.parentId, place.parentId),
    eq(driveNodes.nameKey, place.nameKey),
    eq(driveNodes.workspaceId, place.workspaceId),
  );
  const found = await db.select({ id: driveNodes.id }).from(driveNodes).where(hasName).limit(1);
  return found.length > 0;
}

/** Opens a drive to add a file or folder to it, and checks the place and the name it will get. */
export async function openForWriting(
  who: Who,
  { driveId, parentId }: Place,
  rawName: string,
): Promise<OpenedDrive & { place: FreePlace }> {
  const opened = await openDrive(who, driveId);
  if (!can.write(opened.role)) {
    // A Viewer sees the drive, so the refusal can say why; everyone else got 404 above.
    throw new ApiProblemError(403, "forbidden", "Your role on this drive does not allow that");
  }
  const trail = await folderTrail(opened.drive, parentId);
  if (trail.length >= MAX_DEPTH) {
    throw new ApiProblemError(409, "too_deep", `Folders can be nested ${MAX_DEPTH} levels deep`);
  }
  const { key: nameKey, name } = checkedName(rawName);
  const place = { workspaceId: who.workspaceId, driveId, parentId, name, nameKey };
  if (await isNameTaken(place)) throw nameTaken();
  return { ...opened, place };
}

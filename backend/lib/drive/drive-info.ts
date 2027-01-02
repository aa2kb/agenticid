import { notFound } from "../api/not-found";
import type { Who } from "./access";
import { describeDrives } from "./describe-drives";
import type { DriveInfo } from "./describe-drives";
import { openDrive } from "./open-drive";

/** One drive this agent may see, as the API shows it; 404 otherwise. */
export async function driveInfo(who: Who, driveId: string): Promise<DriveInfo> {
  const { drive } = await openDrive(who, driveId);
  const [info] = await describeDrives(who, [drive]);
  if (!info) throw notFound();
  return info;
}

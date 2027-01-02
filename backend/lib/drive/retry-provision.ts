import { ApiProblemError } from "../api/problem";
import { can } from "./access";
import type { Who } from "./access";
import type { DriveInfo } from "./describe-drives";
import { driveInfo } from "./drive-info";
import { openDrive } from "./open-drive";
import { provision } from "./provision";

/** Retries provisioning of a drive that is `provisioning` or `failed`. Owners and editors may; the result is the drive. */
export async function retryProvision(who: Who, driveId: string): Promise<DriveInfo> {
  const { bucket, role } = await openDrive(who, driveId);
  if (!can.write(role)) {
    throw new ApiProblemError(403, "forbidden", "Only the owner or an editor can do that");
  }
  await provision(bucket);
  return driveInfo(who, driveId);
}

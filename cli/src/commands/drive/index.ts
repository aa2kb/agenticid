import type { Command } from "../../types";
import { driveCandidates } from "./candidates";
import { driveCreate } from "./create";
import { driveDownload } from "./download";
import { driveGet } from "./get";
import { driveGrantsList } from "./grants/list";
import { driveGrantsRemove } from "./grants/remove";
import { driveGrantsSet } from "./grants/set";
import { driveInfo } from "./info";
import { driveList } from "./list";
import { driveLs } from "./ls";
import { driveMkdir } from "./mkdir";
import { driveProvision } from "./provision";
import { driveRename } from "./rename";
import { driveTransfer } from "./transfer";
import { driveUpload } from "./upload";

/** The `drive` commands, in the order the help lists them. */
export const DRIVE_COMMANDS: readonly Command[] = [
  driveList,
  driveCreate,
  driveGet,
  driveRename,
  driveProvision,
  driveLs,
  driveMkdir,
  driveUpload,
  driveInfo,
  driveDownload,
  driveGrantsList,
  driveGrantsSet,
  driveGrantsRemove,
  driveCandidates,
  driveTransfer,
];

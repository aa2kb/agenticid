import { CURSOR_FLAG } from "../flags/page-flags";
import type { Flag, Positional } from "../types";

/** The drive a command works on. */
export const DRIVE_ARGUMENT: Positional = {
  name: "drive",
  description: "Drive id (drv_…) or its exact name; `My Drive` is yours",
  required: true,
};

/** The file or folder a command works on. */
export const NODE_ARGUMENT: Positional = {
  name: "node",
  description: "File or folder id (nd_…, see `drive ls`)",
  required: true,
};

/** `--limit` and `--cursor`, for a page of a folder. */
export const FOLDER_PAGE_FLAGS: Flag[] = [
  { name: "limit", type: "number", description: "How many (1 to 500)" },
  CURSOR_FLAG,
];

import type { Flag } from "../types";

/** `--main`, for the main key of the workspace. */
export const MAIN_FLAG: Flag = {
  name: "main",
  type: "boolean",
  description: "The workspace's main (admin) key instead of an agent key",
};

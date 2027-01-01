import type { Flag } from "../types";

/** `--agent`, for someone else's calendar or tasks. */
export const AGENT: Flag = {
  name: "agent",
  type: "string",
  description:
    "Whose calendar or tasks: agent id or slug (default: you). Changing someone else's needs a manager key",
};

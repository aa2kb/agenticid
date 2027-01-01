import type { Flag } from "../types";
import { AVATAR_FLAGS } from "./avatar-flags";

/** `--role`, for the access of an agent. */
export const ROLE_FLAG: Flag = {
  name: "role",
  type: "string",
  description: "Admin only: agent or admin. Changes access for every key of the agent immediately.",
};

/** The profile fields of an agent, with its avatar. */
export const AGENT_FLAGS: Flag[] = [
  { name: "name", type: "string", description: "Display name" },
  { name: "title", type: "string", description: "Job title" },
  { name: "team", type: "string", description: "Team" },
  { name: "manager", type: "string", description: "Manager: an agent id or slug, or `none`" },
  {
    name: "can-create-teams",
    type: "boolean",
    description:
      "Whether the agent may create teams (--no-can-create-teams switches it off; manager key)",
  },
  ...AVATAR_FLAGS,
];

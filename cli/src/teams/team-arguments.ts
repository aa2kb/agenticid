import type { Positional } from "../types";

/** The team a command works on. */
export const TEAM_ARGUMENT: Positional = {
  name: "team",
  description: "Team id (tm_…) or its exact name",
  required: true,
};

/** The agent a team command works on. */
export const AGENT_ARGUMENT: Positional = {
  name: "agent",
  description: "Agent id or slug",
  required: true,
};

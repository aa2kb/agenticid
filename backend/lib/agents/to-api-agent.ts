import type { Avatar } from "@/lib/agent/avatar";
import { isColor } from "@/lib/agent/is-color";
import { isEyes } from "@/lib/agent/is-eyes";
import { isShape } from "@/lib/agent/is-shape";

import type { AgentRow } from "./select-agents";

type Kept = Omit<
  AgentRow,
  "permissions" | "createdAt" | "avatarShape" | "avatarEyes" | "avatarColor"
>;

/** An agent as the API returns it. */
export type ApiAgent = Kept & { manager: boolean; avatar: Avatar; createdAt: string };

/** An agent row in the shape of the API. A look we no longer know becomes the default one. */
export const toApiAgent = ({
  permissions,
  createdAt,
  avatarShape,
  avatarEyes,
  avatarColor,
  ...row
}: AgentRow): ApiAgent => ({
  ...row,
  manager: permissions === "agents:write",
  avatar: {
    shape: isShape(avatarShape) ? avatarShape : "cloud",
    eyes: isEyes(avatarEyes) ? avatarEyes : "round",
    color: isColor(avatarColor) ? avatarColor : "blue",
  },
  createdAt: createdAt.toISOString(),
});

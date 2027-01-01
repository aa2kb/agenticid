import type { Command } from "../../types";
import { agentsActivity } from "./activity";
import { agentsAvatarGet } from "./avatar/get";
import { agentsAvatarRandomize } from "./avatar/randomize";
import { agentsAvatarSet } from "./avatar/set";
import { agentsCreate } from "./create";
import { agentsDeactivate } from "./deactivate";
import { agentsEvent } from "./event";
import { agentsGet } from "./get";
import { agentsList } from "./list";
import { agentsProfile } from "./profile";
import { agentsReactivate } from "./reactivate";
import { agentsUpdate } from "./update";

/** The `agents` commands, in the order the help lists them. */
export const AGENTS_COMMANDS: readonly Command[] = [
  agentsList,
  agentsGet,
  agentsCreate,
  agentsUpdate,
  agentsDeactivate,
  agentsProfile,
  agentsActivity,
  agentsEvent,
  agentsAvatarGet,
  agentsAvatarSet,
  agentsAvatarRandomize,
  agentsReactivate,
];

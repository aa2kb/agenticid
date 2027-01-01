import { readSwitch } from "../flags/read-switch";
import { readText } from "../flags/read-text";
import type { Context } from "../types";
import { findAgentId } from "./find-agent-id";
import { readAvatar } from "./read-avatar";

type Profile = {
  avatar: ReturnType<typeof readAvatar>;
  canCreateTeams: boolean | undefined;
  displayName: string | undefined;
  title: string | undefined;
  team: string | undefined;
  managerId: string | null | undefined;
};

/** Reads `--manager`: an agent, or null for `none`. */
async function readManagerId(context: Context): Promise<string | null | undefined> {
  const manager = readText(context, "manager");
  if (manager === undefined) return undefined;
  return manager === "none" ? null : findAgentId(context, manager);
}

/** Reads the profile fields that were given. The others are undefined and not sent. */
export async function readProfile(context: Context): Promise<Profile> {
  return {
    avatar: readAvatar(context),
    canCreateTeams: readSwitch(context, "can-create-teams"),
    displayName: readText(context, "name"),
    title: readText(context, "title"),
    team: readText(context, "team"),
    managerId: await readManagerId(context),
  };
}

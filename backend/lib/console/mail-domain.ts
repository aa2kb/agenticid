import type { SettingsData } from "@/lib/console/types";

import type { Workspace } from "../workspaces";

/** The domain of a workspace's agents, and how their addresses are built. */
export const mailDomain = ({
  slug,
  mailDomain: name,
}: Workspace): NonNullable<SettingsData["domain"]> => ({
  name,
  addressPattern: `<agent>.${slug}@${name}`,
});

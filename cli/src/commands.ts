import { addTargetFlag } from "./add-target-flag";
import { AGENTS_COMMANDS } from "./commands/agents";
import { CALENDAR_COMMANDS } from "./commands/calendar";
import { commandsCommand } from "./commands/commands";
import { CONFIG_COMMANDS } from "./commands/config";
import { consoleRead } from "./commands/console/read";
import { DATABASES_COMMANDS } from "./commands/databases";
import { DRIVE_COMMANDS } from "./commands/drive";
import { ITEMS_COMMANDS } from "./commands/items";
import { KEYS_COMMANDS } from "./commands/keys";
import { MAIL_COMMANDS } from "./commands/mail";
import { mcpConfig } from "./commands/mcp/config";
import { REPOS_COMMANDS } from "./commands/repos";
import { searchCommand } from "./commands/search";
import { TASKS_COMMANDS } from "./commands/tasks";
import { TEAMS_COMMANDS } from "./commands/teams";
import { versionCommand } from "./commands/version";
import { whoamiCommand } from "./commands/whoami";
import { WORKSPACE_COMMANDS } from "./commands/workspace";
import type { Command } from "./types";

/** Every command, in the order the help lists them. */
const ALL: readonly Command[] = [
  ...CONFIG_COMMANDS,
  ...WORKSPACE_COMMANDS,
  consoleRead,
  whoamiCommand,
  ...MAIL_COMMANDS,
  ...AGENTS_COMMANDS,
  ...TEAMS_COMMANDS,
  ...CALENDAR_COMMANDS,
  ...TASKS_COMMANDS,
  ...ITEMS_COMMANDS,
  searchCommand,
  ...DRIVE_COMMANDS,
  ...DATABASES_COMMANDS,
  ...REPOS_COMMANDS,
  ...KEYS_COMMANDS,
  mcpConfig,
  commandsCommand,
  versionCommand,
];

/** The command registry: everything `agenticid` can do. The help and the docs are written from it. */
export const commands: readonly Command[] = ALL.map((command) => addTargetFlag(command));

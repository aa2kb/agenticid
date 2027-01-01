import type { Command } from "../../types";
import { workspaceAddress } from "./address";
import { workspaceBrand } from "./brand";
import { workspaceBranding } from "./branding";
import { workspaceCheck } from "./check";
import { workspaceCreate } from "./create";
import { workspaceLogo } from "./logo";
import { workspaceRename } from "./rename";

/** The `workspace` commands, in the order the help lists them. */
export const WORKSPACE_COMMANDS: readonly Command[] = [
  workspaceAddress,
  workspaceCheck,
  workspaceCreate,
  workspaceRename,
  workspaceBranding,
  workspaceBrand,
  workspaceLogo,
];

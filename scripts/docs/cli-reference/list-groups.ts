import { commands } from "../../../cli/src/commands";
import type { Command } from "../../../cli/src/types";
import { groupOf } from "./group-of";

type Group = { members: readonly Command[]; name: string };

/** The commands per page of the reference: "general" first, then the groups in registry order. */
export function listGroups(): readonly Group[] {
  const found = new Set(commands.map((command) => groupOf(command)));
  const names = [...new Set(["general", ...found])].filter((name) => found.has(name));
  return names.map((name) => ({
    members: commands.filter((command) => groupOf(command) === name),
    name,
  }));
}

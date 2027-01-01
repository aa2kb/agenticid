import { readFilledText } from "../flags/read-filled-text";
import type { Context } from "../types";
import { findTeamId } from "./find-team-id";

/** Reads `--team`, when a list is asked for one team only. */
export async function readTeamFlag(context: Context): Promise<string | undefined> {
  const team = readFilledText(context, "team");
  return team === undefined ? undefined : findTeamId(context, team);
}

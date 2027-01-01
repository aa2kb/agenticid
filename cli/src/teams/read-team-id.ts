import { readArgument } from "../flags/read-argument";
import type { Context } from "../types";
import { findTeamId } from "./find-team-id";

/** Reads the team a command works on: the first word after its name. */
export async function readTeamId(context: Context): Promise<string> {
  return findTeamId(context, readArgument(context, 0));
}

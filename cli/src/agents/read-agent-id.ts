import { readArgument } from "../flags/read-argument";
import type { Context } from "../types";
import { findAgentId } from "./find-agent-id";

/** Reads the agent a command works on: the first word after its name. */
export async function readAgentId(context: Context): Promise<string> {
  return findAgentId(context, readArgument(context, 0));
}

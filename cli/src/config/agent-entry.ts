import type { AgentEntry } from "./config";

/** What is saved for an agent: its key, with its name when it has one. */
export function agentEntry(key: string, name: string): AgentEntry {
  return name === "" ? { api_key: key } : { api_key: key, name };
}

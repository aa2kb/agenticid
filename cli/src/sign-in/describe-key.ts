import type { Context } from "../types";

/** Says which key is in use. */
export function describeKey({ keySource, agent }: Context): string {
  if (keySource === "agent") return `agent ${agent ?? ""}`;
  if (keySource === "main") return "main key";
  return keySource === "env" ? "AGENTICID_API_KEY" : "not signed in";
}

import { isRecord } from "@/lib/is-record";
import { jsonObject } from "@/lib/json-object";

import { isTimeout } from "../is-timeout";
import type { Io } from "../types";

const TIMEOUT_MS = 30_000;
const UNAUTHORIZED = 401;

/** The agent a key belongs to, or why that could not be found out. */
export type KeyOwner = { id: string; name: string } | { reason: string };

type SavedKey = { key: string; apiUrl: string };

async function askServer(io: Io, { key, apiUrl }: SavedKey): Promise<KeyOwner> {
  const response = await io.fetch(`${apiUrl}/v1/me`, {
    headers: { authorization: `Bearer ${key}`, accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === UNAUTHORIZED) return { reason: "the key no longer works" };
  if (!response.ok) return { reason: `the API answered ${response.status}` };
  const { agent } = jsonObject(await response.text());
  if (!isRecord(agent) || typeof agent.id !== "string") throw new Error("No agent in the answer");
  return { id: agent.id, name: typeof agent.displayName === "string" ? agent.displayName : "" };
}

/** Asks a server whose key it is. A server that does not answer is a reason to skip the key, not an error. */
export async function readKeyOwner(io: Io, saved: SavedKey): Promise<KeyOwner> {
  return askServer(io, saved).catch((error: unknown) => {
    const reason = isTimeout(error) ? "no answer within 30 seconds from" : "cannot reach";
    return { reason: `${reason} ${saved.apiUrl}` };
  });
}

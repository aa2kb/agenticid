import { randomAvatar } from "@/lib/agent/random-avatar";

import type { Caller } from "../teams/caller";
import { setAvatar } from "./set-avatar";
import type { ApiAgent } from "./to-api-agent";

/** Gives an agent a random look, under the same rules as choosing one. */
export async function randomizeAvatar(caller: Caller, ref: string): Promise<ApiAgent> {
  return setAvatar(caller, ref, randomAvatar());
}

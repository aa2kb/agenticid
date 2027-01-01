import { isRecord } from "@/lib/is-record";

import type { Actor } from "../keys/actor";
import type { Caller } from "../teams/caller";

const inWorkspace = (value: unknown): boolean =>
  isRecord(value) && typeof value.workspaceId === "string";
const isActor = (value: unknown): value is Actor => inWorkspace(value);
const isCaller = (value: unknown): value is Caller => inWorkspace(value);

/**
 * Who the console's own server passed along with a request (`app.fetch(request, { actor, caller })`), as the environment of that
 * request. Both are undefined when nobody is signed in.
 */
export function signedIn(env: unknown): {
  actor: Actor | undefined;
  caller: Caller | undefined;
} {
  const { actor, caller } = isRecord(env) ? env : {};
  return {
    actor: isActor(actor) ? actor : undefined,
    caller: isCaller(caller) ? caller : undefined,
  };
}

import type { Actor } from "./actor";
import { AGENTS_WRITE } from "./scopes";

/** Whether the key may manage the directory. */
export const isManager = (actor: Actor): boolean => actor.scopes.includes(AGENTS_WRITE);

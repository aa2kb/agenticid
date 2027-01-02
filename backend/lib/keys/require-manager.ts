import { forbidden } from "../api/problem";
import type { Actor } from "./actor";
import { isManager } from "./is-manager";

/** Changing the directory: only keys of manager agents. */
export function requireManager(actor: Actor): void {
  if (!isManager(actor)) throw forbidden();
}

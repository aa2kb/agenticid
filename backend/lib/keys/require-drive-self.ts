import { forbidden } from "../api/forbidden";
import type { Actor } from "./actor";
import { DRIVE_SELF } from "./scopes";

/** Using the agent's own drives (My Drive, and the Shared Drives it owns or was given). */
export function requireDriveSelf(actor: Actor): void {
  if (!actor.scopes.includes(DRIVE_SELF)) throw forbidden();
}

import { forbidden } from "../api/forbidden";
import type { Actor } from "./actor";

/** Managing roles and keys: only agents with the Admin role. */
export function requireAdmin(actor: Actor): void {
  if (actor.role !== "admin") throw forbidden();
}

/** The permission rules of the agent API. */
import { forbidden } from "../api/problem";
import type { Actor } from "./actor";
import { AGENTS_WRITE, DRIVE_SELF, MAIL_SELF } from "./scopes";

export const isManager = (actor: Actor): boolean => actor.scopes.includes(AGENTS_WRITE);

export function requireManager(actor: Actor): void {
  if (!isManager(actor)) throw forbidden();
}

/** Own identity, or a manager. A worker gets the same refusal for every other id, so ids reveal nothing. */
export function requireSelfOrManager(actor: Actor, agentId: string): void {
  if (actor.agentId !== agentId) requireManager(actor);
}

/** Reading and sending the agent's own mail. */
export function requireMailSelf(actor: Actor): void {
  if (!actor.scopes.includes(MAIL_SELF)) throw forbidden();
}

/** Using the agent's own drives (My Drive, and the Shared Drives it owns or was given). */
export function requireDriveSelf(actor: Actor): void {
  if (!actor.scopes.includes(DRIVE_SELF)) throw forbidden();
}

export function requireAdmin(actor: Actor): void {
  if (actor.role !== "admin") throw forbidden();
}

import { forbidden } from "../api/forbidden";
import type { Actor } from "./actor";
import { MAIL_SELF } from "./scopes";

/** Reading and sending the agent's own mail. */
export function requireMailSelf(actor: Actor): void {
  if (!actor.scopes.includes(MAIL_SELF)) throw forbidden();
}

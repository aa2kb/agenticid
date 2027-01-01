import type { Actor } from "../keys/actor";
import type { Caller } from "../teams/caller";

/** The signed-in person of the console as an asker, handed to the console's API apps with each request. */
export class Asker {
  readonly actor: Actor;
  readonly caller: Caller;

  constructor(actor: Actor, caller: Caller) {
    this.actor = actor;
    this.caller = caller;
  }
}

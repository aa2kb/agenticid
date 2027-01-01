import type { Caller } from "./caller";

/** The signed-in person of the console, handed to the console's API apps with each request. */
export class ConsoleCaller {
  readonly caller: Caller;

  constructor(caller: Caller) {
    this.caller = caller;
  }
}

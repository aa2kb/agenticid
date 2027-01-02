/** The last moment a JavaScript date can hold, in milliseconds. */
const LAST_MOMENT = 8_640_000_000_000_000;

/** The moment an event names. A missing or impossible one stops the event, which Clerk then sends again. */
export function validDate(milliseconds: number): Date {
  if (!Number.isSafeInteger(milliseconds) || milliseconds <= 0 || milliseconds > LAST_MOMENT) {
    throw new Error("Missing event time");
  }
  return new Date(milliseconds);
}

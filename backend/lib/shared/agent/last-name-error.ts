import { displayName } from "./display-name";
import { namePartError } from "./name-part-error";
import { DISPLAY_NAME_MAX } from "./rules";

/** Why an agent with this first name cannot have this last name, or null. */
export function lastNameError(first: string, last: string): string | null {
  if (displayName(first, last).length > DISPLAY_NAME_MAX) {
    return `The full name can have at most ${DISPLAY_NAME_MAX} characters`;
  }
  return namePartError("Last name", last);
}

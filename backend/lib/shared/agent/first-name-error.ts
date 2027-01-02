import { namePartError } from "./name-part-error";

/** Why an agent cannot have this first name, or null. */
export const firstNameError = (first: string): string | null =>
  first.trim() ? namePartError("First name", first) : "Enter a first name";

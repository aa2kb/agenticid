import { NAME_PART_MAX } from "./rules";

/** Why a first or last name cannot be used, or null. */
export function namePartError(label: string, value: string): string | null {
  if (/\p{Cc}/u.test(value)) return `${label} cannot have line breaks`;
  return value.trim().length > NAME_PART_MAX
    ? `${label} can have at most ${NAME_PART_MAX} characters`
    : null;
}

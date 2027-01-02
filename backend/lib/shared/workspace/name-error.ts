import { NAME_MAX, NAME_MIN } from "./limits";

/** Why a name cannot be used, or null. The form and the API share this check. */
export function nameError(name: string): string | null {
  const { length } = name.trim();
  if (length < NAME_MIN) return `Name needs at least ${NAME_MIN} characters`;
  return length > NAME_MAX ? `Name can have at most ${NAME_MAX} characters` : null;
}

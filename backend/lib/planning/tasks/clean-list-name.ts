import { cleanLine } from "./clean-line";
import { LIST_NAME_MAX } from "./rules";

export type ListName = { name: string; nameKey: string };

/** A list's name as it is stored, with the lower-case key that keeps names unique. */
export function cleanListName(raw: string): ListName {
  const rule = { field: "name", max: LIST_NAME_MAX, empty: "Enter a list name" };
  const name = cleanLine(raw, rule);
  return { name, nameKey: name.toLowerCase() };
}

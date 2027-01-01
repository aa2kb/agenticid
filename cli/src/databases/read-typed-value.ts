/** Reads a typed value for a field: whole numbers and true or false follow the type, `null` empties the field. */
export function readTypedValue(
  type: string | undefined,
  text: string,
): string | number | boolean | null {
  if (text === "null") return null;
  if (type === "integer" && /^-?\d+$/u.test(text.trim())) return Number(text);
  if (type === "checkbox" && (text === "true" || text === "false")) return text === "true";
  return text;
}

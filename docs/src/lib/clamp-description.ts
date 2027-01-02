/** Room for the HTML escapes within what search engines show. */
const MAX_LENGTH = 145;

/** A cut at a word end never leaves less than this. */
const MIN_LENGTH = 60;

/** A description search engines show whole: at most 145 characters (room for HTML escapes), cut at a word end. */
export function clampDescription(text: string): string {
  const flat = text.replaceAll(/\s+/gu, " ").trim();
  if (flat.length <= MAX_LENGTH) return flat;
  const cut = flat.slice(0, MAX_LENGTH - 1);
  const end = Math.max(cut.lastIndexOf(" "), MIN_LENGTH);
  return `${cut.slice(0, end).replace(/[\s,;:.-]+$/u, "")}…`;
}

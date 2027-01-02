/** The full name of an agent: its first and last name, or only the one that is filled in. */
export const displayName = (first: string, last: string): string =>
  [first.trim(), last.trim()].filter(Boolean).join(" ");

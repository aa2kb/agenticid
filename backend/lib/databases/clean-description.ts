const DESCRIPTION_MAX = 500;

/** A database description as it is stored: trimmed and cut to the limit. */
export const cleanDescription = (description: string): string =>
  description.trim().slice(0, DESCRIPTION_MAX);

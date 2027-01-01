const MAX_LENGTH = 300;

/** The start of an error's message, to keep with the record it concerns. */
export const errorText = (error: unknown): string =>
  (error instanceof Error ? error.message : "Unknown error").slice(0, MAX_LENGTH);

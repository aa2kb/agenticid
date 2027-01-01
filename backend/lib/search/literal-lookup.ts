/**
 * The nearest vector to a tracking number or code can be entirely unrelated, so a code must occur in the text as it is written.
 * Keep natural-language questions (even ones containing numbers) semantic: they answer null.
 */
export function literalLookup(query: string): string | null {
  return /\p{N}/u.test(query) && /^[\p{L}\p{M}\p{N}._-]+$/u.test(query)
    ? query.toLowerCase()
    : null;
}

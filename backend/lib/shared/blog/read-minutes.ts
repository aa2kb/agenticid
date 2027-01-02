const WORDS_PER_MINUTE = 220;

/** How many minutes a text takes to read, at least 1. */
export function readMinutes(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

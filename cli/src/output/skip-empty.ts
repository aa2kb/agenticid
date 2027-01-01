/** Turns an empty text into nothing, so its line is left out. */
export function skipEmpty(text: string): string | undefined {
  return text === "" ? undefined : text;
}

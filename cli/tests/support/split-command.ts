/** Splits a command line into its words. Double quotes keep a value with spaces, or an empty one, together. */
export function splitCommand(command: string): readonly string[] {
  return [...command.matchAll(/"([^"]*)"|\S+/gu)].map(([word, quoted]) => quoted ?? word);
}

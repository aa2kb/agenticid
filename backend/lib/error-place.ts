const FRAMES = 4;
const FRAME = /^\s+at .+:\d+:\d+\)?$/u;

/**
 * Where in the code an error was made, for the log: the first lines of its stack. Never the line with its message, which can hold
 * someone's address or text.
 */
export function errorPlace(error: unknown): string[] {
  if (!(error instanceof Error)) return [];
  const { stack = "", message } = error;
  return stack
    .replace(message, "")
    .split("\n")
    .filter((line) => FRAME.test(line))
    .slice(0, FRAMES)
    .map((line) => line.trim());
}

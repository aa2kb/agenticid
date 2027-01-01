import { clipText } from "../output/clip-text";

const LENGTH = 72;

/** The first line of a commit message, cut when it is long. */
export function clipFirstLine(message: string): string {
  return clipText(message.split("\n")[0] ?? "", LENGTH);
}

const TYPES: ReadonlyMap<string, string> = new Map([
  ["txt", "text/plain"],
  ["md", "text/markdown"],
  ["csv", "text/csv"],
  ["json", "application/json"],
  ["html", "text/html"],
  ["pdf", "application/pdf"],
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["gif", "image/gif"],
]);

/** The content type of a file, read from the end of its name. */
export function readFileType(filename: string): string | undefined {
  return TYPES.get(filename.split(".").at(-1)?.toLowerCase() ?? "");
}

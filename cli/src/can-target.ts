const GROUPS: ReadonlySet<string> = new Set([
  "drive",
  "databases",
  "repos",
  "items",
  "search",
  "mail",
]);

const READS: ReadonlySet<string> = new Set([
  "list",
  "get",
  "connect",
  "activity",
  "timeline",
  "overview",
  "usage",
  "candidates",
  "ls",
  "info",
  "download",
  "resolve",
  "search",
  "read",
  "thread",
  "threads",
  "attachment",
]);

/** Whether a command can read another agent's data. Grant commands have an --agent with another meaning. */
export function canTarget([group = "", ...rest]: readonly string[]): boolean {
  return GROUPS.has(group) && READS.has(rest.at(-1) ?? group);
}

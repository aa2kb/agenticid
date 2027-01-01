/** `in:tasks foo` or `foo in:drive/dr_1`: the typed scope, and the query without it. */
export function splitQuery(text: string): { query: string; typed: string | null } {
  const query = text
    .replaceAll(/(?:^|\s)in:\S+/gi, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
  return { query, typed: /(?:^|\s)in:(\S+)/i.exec(text)?.[1] ?? null };
}

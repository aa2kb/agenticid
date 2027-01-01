/** The query of a console link, with its question mark; empty when no value is set. */
export function queryText(pairs: Readonly<Record<string, string | null | undefined>>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(pairs)) if (value) query.set(name, value);
  const text = query.toString();
  return text ? `?${text}` : "";
}

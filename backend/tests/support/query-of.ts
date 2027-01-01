type Value = string | number | boolean | undefined;

/** Options as the query of a URL, with its question mark; an option that is not given is left out. */
export function queryOf(options: Readonly<Record<string, Value>>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined) query.set(key, String(value));
  }
  return query.size > 0 ? `?${query.toString()}` : "";
}

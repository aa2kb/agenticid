/** Writes the query of a request. An empty value is left out, but the API gets to refuse an empty one in a list. */
export function writeQuery(values: object): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries<unknown>({ ...values })) {
    const isList = Array.isArray(value);
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined && (isList || item !== "")) query.append(name, String(item));
    }
  }
  const text = query.toString();
  return text === "" ? "" : `?${text}`;
}

/** The same entries without one of them. */
export function dropEntry<Value>(
  entries: Readonly<Record<string, Value>> | null | undefined,
  name: string,
): Record<string, Value> {
  return Object.fromEntries(Object.entries(entries ?? {}).filter(([key]) => key !== name));
}

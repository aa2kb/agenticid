const SHOWN = 10;

/** The first characters of a key, enough to recognise it. */
export function maskKey(key: string): string {
  return `${key.slice(0, SHOWN)}…`;
}

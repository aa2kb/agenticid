const IDENT = /^[a-z][a-z0-9_]*$/;

/** A quoted SQL identifier; throws for anything that is not a validated name. */
export function ident(name: string): string {
  if (!IDENT.test(name)) throw new Error(`Unsafe identifier ${JSON.stringify(name)}`);
  return `"${name}"`;
}

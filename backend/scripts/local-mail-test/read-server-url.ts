const PROTOCOLS: ReadonlySet<string> = new Set(["postgres:", "postgresql:"]);

/** Reads TEST_POSTGRES_URL. Only a PostgreSQL server on this machine is accepted, with no options that could redirect it. */
export function readServerUrl(value: string | undefined): URL {
  const url = URL.parse(value ?? "");
  const isPlain = url?.search === "" && url.hash === "";
  if (!isPlain || url.hostname !== "127.0.0.1" || !PROTOCOLS.has(url.protocol)) {
    throw new Error("Set TEST_POSTGRES_URL to a disposable local PostgreSQL 18 server");
  }
  return url;
}

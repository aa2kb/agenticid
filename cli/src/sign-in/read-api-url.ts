import { usageError } from "../flags/usage-error";

const LOCAL_HOSTS: ReadonlySet<string> = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Checks the address of the API. It must be https, so a key is never sent unencrypted; this computer may use http. */
export function readApiUrl(given: string): string {
  const address = given.replace(/\/+$/u, "");
  const url = URL.parse(address);
  if (!url) throw usageError(`"${address}" is not a web address`);
  const isLocal = url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname);
  if (url.protocol === "https:" || isLocal) return address;
  throw usageError("The API address must start with https:// (a key is never sent unencrypted)");
}

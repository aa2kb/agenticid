import { readConsoleConfig } from "./read-console-config.ts";
import type { Settings } from "./settings.ts";

const isLoopback = ({ hostname, protocol }: URL): boolean =>
  protocol === "http:" && ["localhost", "127.0.0.1"].includes(hostname);

function trustedOrigin(address: string): URL {
  const url = new URL(address);
  const isTrusted = url.protocol === "https:" || isLoopback(url);
  if (url.href !== `${url.origin}/` || !isTrusted) {
    throw new Error("Expected a trusted HTTPS or loopback origin");
  }
  return url;
}

/** An empty variable counts as one that is not set. */
const given = (value: string | undefined, fallback: string): string =>
  value === undefined || value === "" ? fallback : value;

/** Reads the console's config.json and the PORT and CONSOLE_ORIGIN variables. Throws on an unsafe address. */
export function readSettings(root: string, env: NodeJS.ProcessEnv): Settings {
  const { apiUrl, clerkPublishableKey } = readConsoleConfig(root);
  const port = Number(given(env.PORT, "4180"));
  const api = trustedOrigin(apiUrl);
  const origin = trustedOrigin(given(env.CONSOLE_ORIGIN, `http://127.0.0.1:${port}`));
  if (api.origin === origin.origin) {
    throw new Error("Set apiUrl to the backend, not the console listener");
  }
  return { api, isSample: clerkPublishableKey === "", origin, port, root };
}

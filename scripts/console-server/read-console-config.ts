import { readFileSync } from "node:fs";
import { resolve } from "node:path";

type ConsoleConfig = { apiUrl: string; clerkPublishableKey: string };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** The two values of the console's config.json that this server needs. */
export function readConsoleConfig(root: string): ConsoleConfig {
  const config: unknown = JSON.parse(readFileSync(resolve(root, "config.json"), "utf8"));
  if (!isRecord(config) || typeof config.apiUrl !== "string") {
    throw new TypeError("Set apiUrl in config.json");
  }
  const key = config.clerkPublishableKey ?? "";
  if (typeof key !== "string" || !/^(pk_(live|test)_[A-Za-z0-9+/=_-]+)?$/.test(key)) {
    throw new TypeError("Expected a Clerk publishable key");
  }
  return { apiUrl: config.apiUrl, clerkPublishableKey: key };
}

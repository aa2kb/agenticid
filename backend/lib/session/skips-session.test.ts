import { expect, it } from "vitest";

import { APP_URL, SITE_URL } from "@/lib/brand";

import { skipsSession } from "./skips-session";

const skips = (address: string): boolean => {
  const url = new URL(address);
  return skipsSession(url, url.pathname);
};

it.each([
  "/v1/agents",
  "/git/repo/info/refs",
  "/mcp",
  "/api/webhooks/clerk",
  "/sign-out",
  "/app",
  "/app/inbox",
])("leaves %s to its own identity", (path) => {
  expect(skips(APP_URL + path)).toBe(true);
});

it.each(["/", "/inbox", "/api/me", "/v1", "/git", "/mcp/other", "/api/webhooks/other", "/apps"])(
  "reads the session for %s",
  (path) => {
    expect(skips(APP_URL + path)).toBe(false);
  },
);

it("never reads a session on the apex", () => {
  expect(skips(`${SITE_URL}/api/me`)).toBe(true);
});

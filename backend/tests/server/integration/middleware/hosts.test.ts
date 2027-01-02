import { expect, it, vi } from "vitest";

import { request } from "../../../support/app";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const SITE = "https://agenticid.cloud";
const APP = "https://app.agenticid.cloud";
const CONTENT = "https://content.agenticid.cloud";

it("says so when the static files are not there", async () => {
  const response = await request("/docs", { origin: SITE });
  expect(response.status).toBe(503);
  expect(await response.text()).toBe("Static assets are not available");
});

it("never serves the built files by their internal path", async () => {
  const response = await request("/_sites/docs/index.html", { origin: APP });
  expect(response.status).toBe(404);
  expect(await response.text()).toBe("Not found");
});

it("answers the content host with that host's headers alone", async () => {
  const response = await request("/api/me", { origin: CONTENT });
  expect(response.status).toBe(404);
  expect(response.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
  expect(response.headers.get("x-robots-tag")).toBe("noindex");
  expect(response.headers.has("content-type")).toBe(false);
});

it("marks an answer of the app host for search engines and with its timing", async () => {
  const response = await request("/api/me", { origin: APP });
  expect(response.status).toBe(401);
  expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  expect(response.headers.get("server-timing")).toMatch(/^app;dur=/);
});

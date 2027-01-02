import { Hono } from "hono";
import type { Context } from "hono";
import { expect, it } from "vitest";

import { APP_URL } from "@/lib/brand";

import { finishAnswer } from "./finish-answer";

const OTHER = "https://preview.example.com";
const app = new Hono();
app.use("*", async (c: Context, next) => {
  await next();
  finishAnswer(c, performance.now());
});
app.all("/app/", (c) => {
  c.header("x-old", "1");
  return c.redirect("/app", 301);
});
app.all("*", (c) => c.text("answer", 200, { "cache-control": "public" }));

const answer = async (address: string, method = "GET"): Promise<Response> =>
  app.request(address, { method });

it("never caches workspace settings", async () => {
  const settings = await answer(`${OTHER}/api/workspace/address`);
  expect(settings.headers.get("cache-control")).toBe("private, no-store");
  const other = await answer(`${OTHER}/api/workspaces`);
  expect(other.headers.get("cache-control")).toBe("public");
});

it("tells how long an API call took, and only an API call", async () => {
  for (const path of ["/api/me", "/v1/me"]) {
    const { headers } = await answer(OTHER + path);
    expect(headers.get("server-timing")).toMatch(/^app;dur=\d+\.\d$/);
  }
  expect((await answer(`${OTHER}/inbox`)).headers.has("server-timing")).toBe(false);
});

it("turns the page router's redirect of a retired address into a 404", async () => {
  const response = await answer(`${OTHER}/app/`);
  expect(response.status).toBe(404);
  expect(response.headers.get("location")).toBeNull();
  expect(response.headers.get("x-old")).toBeNull();
  expect(response.headers.get("content-type")).toBe("text/html; charset=utf-8");
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.text()).toContain("<h1>Page not found</h1>");
  expect(await (await answer(`${OTHER}/app/`, "HEAD")).text()).toBe("");
});

it("keeps the app, and only the app, out of search engines", async () => {
  const inApp = await answer(`${APP_URL}/inbox`);
  expect(inApp.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  expect(inApp.headers.get("cache-control")).toBe("public");
  expect(await inApp.text()).toBe("answer");
  expect((await answer(`${APP_URL}/app/`)).headers.get("x-robots-tag")).toBe("noindex, nofollow");
  expect((await answer(`${OTHER}/inbox`)).headers.has("x-robots-tag")).toBe(false);
});

import { describe, expect, it, vi } from "vitest";

import { APP_URL } from "@/lib/brand";

import { CONTENT_ORIGIN, contentResponse } from "./content";

const FILE = "/api/drives/drv_1/files/fil_1/content";
const HEADERS = {
  origin: APP_URL,
  authorization: "Bearer example",
  "x-console-org": "org_1",
};
type Changes = { path?: string; method?: string; headers?: Record<string, string> };

const request = ({ path = FILE, method = "GET", headers = {} }: Changes): Request =>
  new Request(CONTENT_ORIGIN + path, { method, headers: { ...HEADERS, ...headers } });

describe("contentResponse", () => {
  it.each<[string, Changes, number]>([
    ["a path that is no preview", { path: "/api/me" }, 404],
    ["another origin", { headers: { origin: "https://other.example" } }, 403],
    ["a session cookie", { headers: { cookie: "__session=x" } }, 403],
    ["a write", { method: "POST" }, 405],
    ["no bearer token", { headers: { authorization: "" } }, 401],
    ["no workspace", { headers: { "x-console-org": "" } }, 401],
  ])("refuses %s without asking the app", async (_name, changes, status) => {
    const serve = vi.fn<() => Promise<Response>>();
    const response = await contentResponse(request(changes), serve);
    expect(response.status).toBe(status);
    expect(response.headers.get("content-security-policy")).toContain("sandbox");
    expect(serve).not.toHaveBeenCalled();
  });

  it("lets only the app's origin read a refusal", async () => {
    const serve = vi.fn<() => Promise<Response>>();
    const outsider = await contentResponse(
      request({ headers: { origin: "https://other.example" } }),
      serve,
    );
    expect(outsider.headers.has("access-control-allow-origin")).toBe(false);
    const insider = await contentResponse(request({ headers: { authorization: "" } }), serve);
    expect(insider.headers.get("access-control-allow-origin")).toBe(APP_URL);
  });

  it("turns a redirect to sign-in into a 401", async () => {
    const redirect = new Response(null, { status: 302, headers: { location: "/sign-in" } });
    const response = await contentResponse(request({}), async () => redirect);
    expect(response.status).toBe(401);
    expect(response.headers.has("location")).toBe(false);
  });
});

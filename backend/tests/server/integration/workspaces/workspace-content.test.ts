import "./setup";
import { describe, expect, it } from "vitest";

import { APP_URL } from "@/lib/brand";
import { CONTENT_ORIGIN, contentResponse } from "@/server/workspace/content";

import { request } from "../../../support/app";
import { seedWorld } from "../../../support/teams-world";
import { workspaceSession } from "./workspace-session";

describe("Workspace controls", () => {
  it("restricts content to bearer reads, the app origin and one workspace", async () => {
    const { orgId, session } = await workspaceSession(await seedWorld());
    const path = "/api/messages/msg_missing/attachments/att_missing";
    const bearer = session("admin");
    const options = {
      origin: CONTENT_ORIGIN,
      headers: { origin: APP_URL, "x-console-org": orgId },
      bearer,
    };
    expect((await request("/api/me", options)).status).toBe(404);
    expect((await request(path, { ...options, cookie: bearer })).status).toBe(403);
    const foreign = { ...options.headers, "x-console-org": "wrong" };
    expect((await request(path, { ...options, headers: foreign })).status).toBe(403);
    const missing = await request(path, options);
    expect(missing.status).toBe(404);
    expect(missing.headers.get("access-control-allow-origin")).toBe(APP_URL);
    const preflight = await contentResponse(
      new Request(CONTENT_ORIGIN + path, { method: "OPTIONS", headers: { origin: APP_URL } }),
      async () => {
        throw new Error("Unexpected session read");
      },
    );
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-headers")).toContain("x-console-org");
    const response = await contentResponse(
      new Request(CONTENT_ORIGIN + path, {
        headers: { ...options.headers, authorization: "Bearer example" },
      }),
      async () => new Response("bytes", { headers: { "set-cookie": "unsafe" } }),
    );
    expect(await response.text()).toBe("bytes");
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(response.headers.get("content-security-policy")).toContain("sandbox");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });
});

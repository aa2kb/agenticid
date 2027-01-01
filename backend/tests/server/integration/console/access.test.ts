import "./setup";
import { workspaces } from "@schema";
import { expect, it, describe } from "vitest";
import { db, eq } from "void/db";

import { request } from "../../../support/app";
import { sessionToken } from "../../../support/clerk";
import { member, pages } from "./page";

const PAGES: readonly string[] = [
  "/",
  "/agents",
  "/agents/bot-beta",
  "/org-chart",
  "/inbox?message=msg_beta",
  "/webhooks",
  "/settings",
];
const FILES: readonly [string, string] = [
  "/api/messages/msg_beta/raw",
  "/api/messages/msg_beta/attachments/att_beta",
];

/** Every page that shows something of workspace beta, and every file that is not refused. */
async function betaLeaks(cookie: string): Promise<string[]> {
  const leaks: string[] = [];
  for (const path of PAGES) {
    const res = await request(path, { cookie, document: true });
    const body = pages.shell.parse(await res.json());
    if (body.console.workspaceName === "Name beta") leaks.push(`${path}: workspace name`);
    // The profile path itself names the agent, so look for the stored values.
    for (const stored of ["Name beta", "Bot beta", "Secret beta", "Body of beta", "msg_beta"]) {
      if (JSON.stringify(body).includes(stored)) leaks.push(`${path}: ${stored}`);
    }
  }
  for (const path of FILES) {
    const { status } = await request(path, { cookie });
    if (status !== 404) leaks.push(`${path}: ${status}`);
  }
  return leaks;
}

describe("losing access", () => {
  it("gives nothing once the session no longer carries the organization", async () => {
    expect((await request(FILES[0], { cookie: member("beta") })).status).toBe(200);
    expect(
      await betaLeaks(sessionToken({ sub: "user_beta", email: "member@beta.example" })),
    ).toEqual([]);
  });

  it("gives nothing from any page or download while the workspace is suspended", async () => {
    await db.update(workspaces).set({ status: "suspended" }).where(eq(workspaces.id, "ws_beta"));
    expect(await betaLeaks(member("beta"))).toEqual([]);
    await db.update(workspaces).set({ status: "active" }).where(eq(workspaces.id, "ws_beta"));
  });

  it("gives nothing to an unlinked organization, or to the other workspace", async () => {
    expect(await betaLeaks(member("unlinked"))).toEqual([]);
    expect(await betaLeaks(member("alpha"))).toEqual([]);
  });
});

describe("mail downloads", () => {
  it("sends the workspace's own files as opaque attachments", async () => {
    const res = await request("/api/messages/msg_alpha/attachments/att_alpha", {
      cookie: member("alpha"),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/octet-stream");
    expect(res.headers.get("content-disposition")).toMatch(
      /^attachment; filename="invoice _x_\.html"/,
    );
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toContain("sandbox");
    expect(await res.text()).toBe("<b>alpha</b>");
    const raw = await request("/api/messages/msg_alpha/raw", { cookie: member("alpha") });
    expect(await raw.text()).toContain("Body of alpha.");
  });

  it.each([
    "/api/messages/msg_beta/raw",
    "/api/messages/msg_beta/attachments/att_beta",
    "/api/messages/msg_alpha/attachments/att_beta",
  ])("answers 404 to another workspace for %s", async (path) => {
    const res = await request(path, { cookie: member("alpha") });
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("answers 401 without a session", async () => {
    expect((await request("/api/messages/msg_alpha/raw")).status).toBe(401);
  });
});

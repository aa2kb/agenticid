import "./setup";
import { expect, it } from "vitest";

import { request } from "../../../support/app";
import { sessionToken } from "../../../support/clerk";
import { member } from "./page";

const headers: Readonly<Record<string, string>> = { "x-console-shell": "1" };
const part = (name: string, query = "", cookie = member("alpha")): ReturnType<typeof request> =>
  request(`/api/console${query}`, { cookie, headers: { "x-console-part": name } });
it.each([
  "",
  "/inbox",
  "/settings",
  "/agents",
  "/keys",
  "/tasks",
  "/calendar",
  "/databases",
  "/repositories",
  "/drive",
  "/search",
])("serves a guarded shell for %s", async (path) => {
  const res = await request(`/api/console${path}`, { cookie: member("alpha"), headers });
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toContain("no-store");
  const data = await res.text();
  expect(data).toContain('"progressive":true');
  expect(data).not.toContain("Secret alpha");
  if (!["/tasks", "/calendar", "/drive", "/databases"].includes(path)) {
    expect(data).not.toContain("bot-alpha");
  }
});
it("keeps old clients working and refuses unsigned or mismatched reads", async () => {
  expect((await request("/api/console", { headers })).status).toBe(302);
  expect((await request("/api/console", { headers: { "x-console-part": "counts" } })).status).toBe(
    401,
  );
  expect(
    (
      await request("/api/console", {
        cookie: member("alpha"),
        headers: { "x-console-part": "counts", "x-console-org": "org_beta" },
      })
    ).status,
  ).toBe(403);
  expect((await part("unknown")).status).toBe(400);
  expect((await part("directory", "?offset=-1")).status).toBe(400);
  for (const name of ["people", "keys"]) expect((await part(name)).status).toBe(403);
});
it("only returns the requested section within the selected workspace", async () => {
  const admin = sessionToken({
    sub: "user_alpha",
    email: "member@alpha.example",
    o: { id: "org_alpha", rol: "admin" },
  });
  for (const name of [
    "counts",
    "days",
    "total",
    "storage",
    "busiest",
    "activity",
    "audit",
    "domain",
    "people",
    "keys",
    "org",
    "agent",
    "reports",
    "directory",
    "message",
  ]) {
    const res = await part(name, "?slug=bot-alpha&message=msg_alpha", admin);
    expect(res.status, name).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const body = await res.text();
    expect(body).not.toContain("beta");
    expect(body).not.toContain('"shared"');
    if (name === "message") expect(body).toContain("Body of alpha.");
    if (name === "agent") {
      expect(JSON.parse(body)).toMatchObject([{ slug: "bot-alpha", messageCount: 1 }]);
    }
  }
  expect(await (await part("message", "?message=msg_beta")).json()).toBeNull();
  expect(await (await part("agent", "?slug=bot-beta")).json()).toEqual([]);
});
it("refuses a section without the name it needs, and every section outside a workspace", async () => {
  for (const name of ["agent", "reports", "message"]) {
    const refused = await part(name);
    expect(refused.status, name).toBe(400);
    expect(await refused.json()).toMatchObject({ error: { code: "invalid_input" } });
  }
  expect((await part("counts", "", member("unlinked"))).status).toBe(403);
});

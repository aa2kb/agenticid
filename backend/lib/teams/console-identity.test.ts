import { Hono } from "hono";
import { expect, it } from "vitest";

import { ApiProblemError } from "../api/problem";
import type { ApiEnv } from "../api/route";
import { ConsoleCaller } from "./console-caller";
import { consoleIdentity } from "./console-identity";

const app = new Hono<ApiEnv>()
  .use(consoleIdentity)
  .get("/", (c) => c.json({ actor: c.get("caller").actorId }));
app.onError((error, c) =>
  error instanceof ApiProblemError ? c.json({ code: error.code }, error.status) : c.json({}, 500),
);

it("passes on the person the console's handler signed in", async () => {
  const caller = new ConsoleCaller({
    workspaceId: "ws_1",
    workspaceSlug: "orchard",
    mailDomain: "mail.example.com",
    agentId: null,
    admin: false,
    readAll: true,
    actorType: "member",
    actorId: "user_1",
  });
  const response = await app.request("/", {}, caller);
  expect(await response.json()).toEqual({ actor: "user_1" });
});

it("refuses a request that did not come through that handler", async () => {
  const response = await app.request("/");
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ code: "unauthorized" });
});

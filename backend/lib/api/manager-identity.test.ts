import { Hono } from "hono";
import { beforeEach, expect, it, vi } from "vitest";

import type { Actor } from "../keys/actor";
import { managerIdentity } from "./manager-identity";
import { onApiError } from "./on-api-error";
import { keyIdentity } from "./route";
import type { ApiEnv } from "./route";

const keys = vi.hoisted(() => ({
  actorForKey: vi.fn<(header: string | undefined) => Promise<Actor | null>>(),
  forReading: vi.fn<(actor: Actor, agent: string) => Promise<Actor>>(),
}));
vi.mock("../keys/actor", () => ({ actorForKey: keys.actorForKey }));
vi.mock("../keys/subject", () => ({
  dataPath: (path: string): boolean => path.startsWith("/v1/me/messages"),
  forReading: keys.forReading,
}));

const actor = (agentId: string, scopes: Actor["scopes"] = []): Actor => ({
  workspaceId: "ws_1",
  workspaceSlug: "acme",
  mailDomain: "mail.example.com",
  agentId,
  keyId: "key_1",
  scopes,
});

const app = new Hono<ApiEnv>();
app.onError(onApiError);
app.use("/v1/agents", managerIdentity);
app.use("/v1/me/*", keyIdentity);
app.all("*", (c) => c.text(c.var.actor.agentId));

const codeOf = async (response: Response): Promise<[number, unknown]> => [
  response.status,
  await response.json(),
];

beforeEach(() => {
  keys.actorForKey.mockReset().mockResolvedValue(actor("agent_key"));
  keys.forReading.mockReset().mockResolvedValue(actor("agent_selected"));
});

it("acts as the agent of the key", async () => {
  const response = await app.request("/v1/me/messages", { headers: { authorization: "Bearer k" } });
  expect(await response.text()).toBe("agent_key");
  expect(keys.actorForKey).toHaveBeenCalledWith("Bearer k");
});

it("refuses a request without a valid key", async () => {
  keys.actorForKey.mockResolvedValue(null);
  for (const path of ["/v1/me/messages", "/v1/agents"]) {
    expect(await codeOf(await app.request(path))).toEqual([
      401,
      { error: { code: "unauthorized", message: "A valid API key is required" } },
    ]);
  }
});

it("reads the data of a selected agent", async () => {
  const response = await app.request("/v1/me/messages?agent=billing");
  expect(await response.text()).toBe("agent_selected");
  expect(keys.forReading).toHaveBeenCalledWith(actor("agent_key"), "billing");
});

it("ignores a selector where no agent data is read", async () => {
  expect(await (await app.request("/v1/me/other?agent=billing")).text()).toBe("agent_key");
  expect(keys.forReading).not.toHaveBeenCalled();
});

it.each([
  ["POST", "/v1/me/messages?agent=billing"],
  ["GET", "/v1/me/messages?agent=billing&agent=sales"],
])("refuses a selector on a write and a second one (%s)", async (method, path) => {
  expect(await codeOf(await app.request(path, { method }))).toEqual([
    400,
    {
      error: {
        code: "invalid_request",
        message: "An agent selector is only allowed once on a read",
      },
    },
  ]);
});

it("keeps other keys out of the routes of managers", async () => {
  const [status] = await codeOf(await app.request("/v1/agents", { method: "POST" }));
  expect(status).toBe(403);
  keys.actorForKey.mockResolvedValue(actor("agent_manager", ["agents:write"]));
  expect(await (await app.request("/v1/agents", { method: "POST" })).text()).toBe("agent_manager");
});

import { expect, it } from "vitest";

import { CONFIG_FILE, createTerminal } from "../support/create-terminal";
import { KEY, meAnswers, signedIn } from "../support/sample-agent";

it("login checks the key, saves it, and whoami uses the file", async () => {
  const terminal = createTerminal({ answers: meAnswers });
  expect(await terminal.run(`login --key ${KEY}`)).toBe(0);
  expect(terminal.seen[0]?.headers.authorization).toBe(`Bearer ${KEY}`);
  expect(terminal.config()).toEqual({
    default_workspace: "default",
    workspaces: {
      default: { default_agent: "ag_1", agents: { ag_1: { api_key: KEY, name: "Ada" } } },
    },
  });
  expect(terminal.out()).not.toContain(KEY);
  const files = { [CONFIG_FILE]: terminal.configText() };
  const again = createTerminal({ files, answers: meAnswers });
  expect(await again.run("whoami")).toBe(0);
  expect(again.json()).toMatchObject({
    keySource: "agent",
    agentKey: "ag_1",
    workspace: "default",
  });
  expect(again.seen[0]?.headers.authorization).toBe(`Bearer ${KEY}`);
});

it("login reads the key from the hidden prompt, and saves nothing for a wrong key", async () => {
  const terminal = createTerminal({ secret: KEY, answers: meAnswers });
  expect(await terminal.run("login")).toBe(0);
  expect(terminal.config().workspaces.default?.agents?.ag_1?.api_key).toBe(KEY);
  const refusal = { error: { code: "invalid_key", message: "That key is not valid" } };
  const bad = createTerminal({ answers: { "GET /v1/me": { status: 401, body: refusal } } });
  expect(await bad.run("login --key ia_live_wrong")).toBe(2);
  expect(bad.error()).toHaveProperty("code", "invalid_key");
  expect(bad.files.size).toBe(0);
});

it("the environment key wins over the saved one, and workspaces are separate", async () => {
  const workspaces = {
    default: { main_key: "ia_live_saved" },
    work: { main_key: "ia_live_work", api_url: "https://work.example.com" },
  };
  const files = { [CONFIG_FILE]: JSON.stringify({ workspaces }) };
  const env = createTerminal({ env: signedIn, files, answers: meAnswers });
  await env.run("whoami");
  expect(env.seen[0]?.headers.authorization).toBe(`Bearer ${KEY}`);
  const work = createTerminal({ files, answers: meAnswers });
  await work.run("whoami --workspace work");
  await work.run("whoami --profile work");
  expect(work.seen.map((request) => request.headers.authorization)).toEqual([
    "Bearer ia_live_work",
    "Bearer ia_live_work",
  ]);
  expect(work.seen[0]?.path).toBe("/v1/me");
});

it("without a key, commands stop with exit 2 before any request", async () => {
  const terminal = createTerminal();
  expect(await terminal.run("mail list")).toBe(2);
  expect(terminal.error()).toHaveProperty("code", "not_signed_in");
  expect(terminal.seen).toHaveLength(0);
});

it("a revoked key answers exit 2 and other refusals exit 3", async () => {
  const missing = { error: { code: "not_found", message: "No such message" } };
  const revoked = { error: { code: "invalid_key", message: "no" } };
  const terminal = createTerminal({
    env: signedIn,
    answers: {
      "GET /v1/me": { status: 401, body: revoked },
      "GET /v1/me/messages/msg_x": { status: 404, body: missing },
    },
  });
  expect(await terminal.run("whoami")).toBe(2);
  const other = createTerminal({
    env: signedIn,
    answers: { "GET /v1/me/messages/msg_x": { status: 404, body: missing } },
  });
  expect(await other.run("mail read msg_x")).toBe(3);
  expect(other.error()).toEqual(missing.error);
});

it("an unreachable API is exit 4", async () => {
  const terminal = createTerminal({ env: signedIn });
  terminal.io.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  expect(await terminal.run("whoami")).toBe(4);
  expect(terminal.error()).toHaveProperty("code", "network");
});

it("logout forgets one agent, the main key, a workspace or everything", async () => {
  const workspaces = {
    default: {
      main_key: KEY,
      default_agent: "ag_1",
      agents: { ag_1: { api_key: "a" }, ag_2: { api_key: "b" } },
    },
    work: { main_key: "k" },
  };
  const saved = JSON.stringify({ default_workspace: "default", workspaces });
  const terminal = createTerminal({ files: { [CONFIG_FILE]: saved } });
  expect(await terminal.run("logout --agent ag_1")).toBe(0);
  const rest = { agents: { ag_2: { api_key: "b" } } };
  expect(terminal.config().workspaces.default).toEqual({ main_key: KEY, ...rest });
  expect(await terminal.run("logout --main")).toBe(0);
  expect(terminal.config().workspaces.default).toEqual(rest);
  expect(await terminal.run("logout")).toBe(0);
  expect(Object.keys(terminal.config().workspaces)).toEqual(["work"]);
  expect(terminal.config().default_workspace).toBeUndefined();
  expect(await terminal.run("logout --all")).toBe(0);
  expect(terminal.config().workspaces).toEqual({});
});

import { expect, it } from "vitest";

import type { Answer, Answers } from "../support/create-fake-api";
import { CONFIG_FILE, createTerminal } from "../support/create-terminal";
import { KEY, meAnswers, signedIn } from "../support/sample-agent";
import { agentAnswers } from "../support/sample-key";

const forbidden: Answer = {
  status: 403,
  body: { error: { code: "forbidden", message: "This key cannot do that" } },
};

it("keys list never shows a secret, and rotate saves the new key when the old one came from the file", async () => {
  const saved = { default: { default_agent: "ag_1", agents: { ag_1: { api_key: KEY } } } };
  const files = { [CONFIG_FILE]: JSON.stringify({ workspaces: saved }) };
  const terminal = createTerminal({ files, answers: agentAnswers });
  expect(await terminal.run("keys list")).toBe(0);
  expect(terminal.out()).toContain("ia_live_abcd");
  expect(await terminal.run("keys rotate --yes")).toBe(0);
  expect(terminal.config().workspaces.default?.agents?.ag_1?.api_key).toBe("ia_live_newsecret");
  expect(terminal.out()).not.toContain("ia_live_newsecret");
  const env = createTerminal({ env: signedIn, answers: agentAnswers });
  expect(await env.run("keys rotate --yes")).toBe(0);
  expect(env.json()).toHaveProperty("key", "ia_live_newsecret");
  const unsure = createTerminal({ env: signedIn, answers: agentAnswers });
  expect(await unsure.run("keys rotate")).toBe(1);
});

it("rotate --agent issues a key for another agent with the main key, saves it under that agent ID, and leaves the main key alone", async () => {
  const bob = { id: "ag_2", slug: "bob", address: "bob.acme@mail.agenticid.cloud" };
  const apiKey = {
    id: "key_2",
    prefix: "ia_live_forb",
    scopes: ["mail:self"],
    createdAt: "2026-12-09T10:00:00.000Z",
  };
  const answers: Answers = {
    ...meAnswers,
    "GET /v1/agents?q=bob&limit=200": { body: { agents: [bob] } },
    "POST /v1/agents/ag_2/keys": { status: 201, body: { key: "ia_live_forbob", apiKey } },
  };
  const files = {
    [CONFIG_FILE]: JSON.stringify({ workspaces: { default: { main_key: KEY } } }),
  };
  const terminal = createTerminal({ files, answers });
  expect(await terminal.run("keys rotate --agent bob")).toBe(1);
  expect(await terminal.run("keys rotate --agent bob --yes")).toBe(0);
  expect(terminal.seen.at(-1)?.path).toBe("/v1/agents/ag_2/keys");
  expect(terminal.seen.at(-1)?.headers.authorization).toBe(`Bearer ${KEY}`);
  expect(terminal.config().workspaces.default).toEqual({
    main_key: KEY,
    agents: { ag_2: { api_key: "ia_live_forbob" } },
  });
  expect(terminal.out()).not.toContain("ia_live_forbob");
});

it("rotate --agent passes the API's refusal through when the key is not a manager key", async () => {
  const answers = { ...meAnswers, "POST /v1/agents/ag_2/keys": forbidden };
  const terminal = createTerminal({ env: signedIn, answers });
  expect(await terminal.run("keys rotate --agent ag_2 --yes")).toBe(3);
  expect(terminal.error()).toHaveProperty("code", "forbidden");
  expect(terminal.out()).toBe("");
});

it("a worker key is refused by manager commands with the API's own error", async () => {
  const answers = { ...meAnswers, "GET /v1/agents/ag_1/keys": forbidden };
  const terminal = createTerminal({ env: signedIn, answers });
  expect(await terminal.run("keys list --agent ag_1")).toBe(3);
  expect(terminal.error()).toHaveProperty("code", "forbidden");
});

it("keys create --save keeps the new key under its agent ID", async () => {
  const body = { key: "ia_live_newforbob", apiKey: { id: "key_2", prefix: "ia_live_newf" } };
  const terminal = createTerminal({
    files: { [CONFIG_FILE]: JSON.stringify({ workspaces: { default: { main_key: "main" } } }) },
    answers: { "POST /v1/agents/ag_2/keys": { status: 201, body } },
  });
  expect(await terminal.run("keys create --agent ag_2 --name Invoices --save")).toBe(0);
  expect(terminal.config().workspaces.default?.agents?.ag_2).toEqual({
    api_key: "ia_live_newforbob",
    name: "Invoices",
  });
  expect(terminal.out()).not.toContain("ia_live_newforbob");
});

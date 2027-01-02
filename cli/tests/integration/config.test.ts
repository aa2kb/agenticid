import { expect, it } from "vitest";

import { CONFIG_FILE, createTerminal } from "../support/create-terminal";
import { agent, me } from "../support/sample-agent";

it("fails closed for a malformed config file, without echoing it", async () => {
  const terminal = createTerminal({ files: { [CONFIG_FILE]: "workspaces: [ia_live_secret" } });
  expect(await terminal.run("whoami")).toBe(1);
  expect(terminal.error()).toHaveProperty("code", "invalid_config");
  expect(terminal.err()).not.toContain("ia_live_secret");
});

it("login --main saves the workspace's main key; config use and config list never print a key", async () => {
  const admin = { ...me, agent: { ...agent, role: "admin" } };
  const terminal = createTerminal({ answers: { "GET /v1/me": { body: admin } } });
  const login = "login --workspace acme";
  expect(await terminal.run(`${login} --main --key ia_live_mainsecret`)).toBe(0);
  expect(await terminal.run(`${login} --agent ag_1 --key ia_live_agentsecret`)).toBe(0);
  expect(await terminal.run(`${login} --agent ag_9 --key ia_live_other`)).toBe(1);
  expect(terminal.config()).toEqual({
    default_workspace: "acme",
    workspaces: {
      acme: {
        main_key: "ia_live_mainsecret",
        agents: { ag_1: { api_key: "ia_live_agentsecret", name: "Ada" } },
      },
    },
  });
  expect(await terminal.run("config use --workspace acme --agent ag_1")).toBe(0);
  expect(terminal.config().workspaces.acme?.default_agent).toBe("ag_1");
  expect(await terminal.run("config use --workspace acme --main")).toBe(0);
  expect(terminal.config().workspaces.acme).toBeDefined();
  expect(terminal.config().workspaces.acme?.default_agent).toBeUndefined();
  expect(await terminal.run("config list")).toBe(0);
  expect(terminal.out()).not.toContain("mainsecret");
  expect(terminal.out()).not.toContain("agentsecret");
  expect(terminal.out()).toContain("ia_live_ma…");
});

it("config import copies old sign-ins under their agent IDs and leaves the old file alone", async () => {
  const profiles = {
    default: { key: "ia_live_old1" },
    billing: { key: "ia_live_old2" },
    gone: { key: "ia_live_revoked" },
  };
  const ids = new Map([
    ["Bearer ia_live_old1", "ag_1"],
    ["Bearer ia_live_old2", "ag_2"],
  ]);
  const old = JSON.stringify({ profiles });
  const terminal = createTerminal({ files: { "/old/config.json": old } });
  terminal.io.legacyConfigFile = "/old/config.json";
  terminal.io.fetch = async (_url, init) => {
    const id = ids.get(new Headers(init?.headers).get("authorization") ?? "");
    return id === undefined
      ? Response.json({ error: { code: "invalid_key", message: "no" } }, { status: 401 })
      : Response.json({ agent: { id, displayName: id } });
  };
  expect(await terminal.run("config import --workspace acme")).toBe(0);
  const agents = {
    ag_1: { api_key: "ia_live_old1", name: "ag_1" },
    ag_2: { api_key: "ia_live_old2", name: "ag_2" },
  };
  expect(terminal.config()).toEqual({
    default_workspace: "acme",
    workspaces: { acme: { default_agent: "ag_1", agents } },
  });
  expect(terminal.json()).toHaveProperty("skipped", [
    { from: "gone", reason: "the key no longer works" },
  ]);
  expect(new TextDecoder().decode(terminal.files.get("/old/config.json"))).toBe(old);
});

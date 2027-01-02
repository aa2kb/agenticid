import { describe, expect, it, vi } from "vitest";

import type { Console } from "@/lib/console/types";

import { shellProps } from "./shell-props";
import type { ShellRequest } from "./shell-screens";

vi.mock("void/db", () => ({}));
vi.mock("void/env", () => ({ env: {} }));
vi.mock("../../home", () => ({ NO_STATS: { days: [] } }));
vi.mock("../../inbox/search-text", () => ({ searchText: (text = "") => text }));

const console: Console = {
  mode: "live",
  basePath: "",
  workspaceName: "Acme",
  account: null,
  agents: [],
};
const ask = (change: Partial<ShellRequest> = {}): ShellRequest => ({
  console,
  agent: "ada",
  admin: false,
  creation: null,
  query: {},
  param: (name) => `the ${name}`,
  ...change,
});

describe("shellProps", () => {
  it("offers keys to admins of a workspace only", () => {
    const keys = { people: [], keys: [] };
    expect(shellProps("/keys", ask({ admin: true }))).toEqual({ console, access: keys });
    expect(shellProps("/keys", ask())).toEqual({ console, access: null });
    const nowhere = { ...console, workspaceName: null };
    expect(shellProps("/keys", ask({ admin: true, console: nowhere })).access).toBeNull();
    expect(shellProps("/agents/ada", ask()).keys).toBeNull();
    expect(shellProps("/agents/ada", ask({ admin: true }))).toEqual({
      console,
      slug: "the slug",
      agent: null,
      reports: [],
      keys: [],
    });
  });

  it("lets only admins change calendars and tasks", () => {
    const query = { tasks: "1", task: "tk_1" };
    for (const path of ["/tasks", "/calendar"]) {
      expect(shellProps(path, ask({ query }))).toEqual({
        console,
        agent: "ada",
        canWrite: false,
        deadlines: true,
        list: null,
        task: "tk_1",
      });
      expect(shellProps(path, ask({ admin: true })).canWrite).toBe(true);
    }
  });
});

describe("shellProps reads the address", () => {
  it("opens a screen where it says, and ignores empty or unknown values", () => {
    expect(shellProps("/agents", ask({ query: { team: "", view: "grid" } })).initial).toEqual({
      team: null,
      view: "cards",
      q: "",
    });
    expect(shellProps("/agents", ask({ query: { team: "Ops", view: "list" } })).initial).toEqual({
      team: "Ops",
      view: "list",
      q: "",
    });
    expect(shellProps("/inbox", ask({ query: { agent: "" } })).inbox).toMatchObject({
      agentFilter: null,
    });
    const long = "x".repeat(1000);
    const search = shellProps("/search", ask({ query: { q: long, in: long } }));
    expect(search).toEqual({ console, q: "x".repeat(200), scope: "x".repeat(600) });
  });

  it("names the item, the repository or nothing at the other addresses", () => {
    expect(shellProps("/items/doc/1", ask())).toEqual({
      console,
      agent: "ada",
      itemRef: "the ref",
    });
    expect(shellProps("/repositories/r1", ask())).toEqual({ console, repo: "the id" });
    expect(shellProps("/webhooks", ask())).toEqual({ console });
  });
});

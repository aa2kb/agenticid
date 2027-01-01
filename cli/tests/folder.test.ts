import { expect, it } from "vitest";

import { runCommandLine as run } from "../src/main";
import { harness, me } from "./support";

/** Two workspaces: acme with a main key and two agents, beta with one agent. */
const workspaces = {
  acme: {
    main_key: "main",
    default_agent: "ag_billing",
    agents: { ag_billing: { api_key: "first" }, ag_support: { api_key: "second" } },
  },
  beta: { agents: { ag_beta: { api_key: "third" } } },
  default: { main_key: "fallback" },
};

function terminal(file: string | undefined, env = {}) {
  const h = harness({
    files: { "/cfg/config.yaml": JSON.stringify({ workspaces }) },
    env,
    answers: { "GET /v1/me": { body: me } },
  });
  h.io.folderFile = async () => (file === undefined ? undefined : new TextEncoder().encode(file));
  return h;
}
const keys = (h: ReturnType<typeof harness>) => h.seen.map((r) => r.headers.authorization);

it("uses the current folder then lets explicit selections override even an unreadable selector", async () => {
  const h = terminal('{"workspace":"acme","agent":"ag_billing"}');
  expect(await run(["whoami"], h.io)).toBe(0);
  h.io.folderFile = async () => new TextEncoder().encode("workspace: acme\nagent: ag_support\n");
  expect(await run(["whoami"], h.io)).toBe(0);
  h.io.folderFile = async () => new TextEncoder().encode('{"profile":"beta","agent":"ag_beta"}');
  expect(await run(["whoami"], h.io)).toBe(0);
  h.io.folderFile = async () => {
    throw new Error();
  };
  h.io.env.AGENTICID_WORKSPACE = "acme";
  await run(["whoami"], h.io);
  await run(["whoami", "--workspace", "acme", "--agent", "ag_support"], h.io);
  h.io.env.AGENTICID_API_KEY = "explicit";
  await run(["whoami", "--workspace", "beta"], h.io);
  expect(keys(h)).toEqual([
    "Bearer first",
    "Bearer second",
    "Bearer third",
    "Bearer first",
    "Bearer second",
    "Bearer explicit",
  ]);
});

it("a workspace without a picked agent uses its default agent, else its main key; with no workspace, the default workspace", async () => {
  const h = terminal(undefined);
  await run(["whoami", "--workspace", "acme"], h.io);
  await run(["whoami", "--workspace", "beta"], h.io); // no main key and no default agent: not signed in
  await run(["whoami"], h.io);
  expect(keys(h)).toEqual(["Bearer first", "Bearer fallback"]);
});

it("an agent picked on purpose never falls back to the main key", async () => {
  const h = terminal(undefined);
  expect(await run(["whoami", "--workspace", "acme", "--agent", "ag_unknown"], h.io)).toBe(2);
  expect(JSON.parse(h.err()).error.code).toBe("missing_agent");
  expect(h.seen).toHaveLength(0);
});

it("a command's own --agent stays a target and is signed with the main key", async () => {
  const h = terminal(undefined);
  h.answers["GET /v1/me/messages"] = { body: { messages: [], next: null } };
  await run(["mail", "list", "--workspace", "acme", "--agent", "ag_support"], h.io);
  expect(h.seen[0]).toMatchObject({
    path: expect.stringContaining("agent=ag_support"),
    headers: { authorization: "Bearer main" },
  });
});

it("--workspace is free on commands with their own --team; --profile picks the workspace where --workspace is the command's own", async () => {
  const h = terminal(undefined);
  h.answers["GET /v1/agents"] = { body: { agents: [] } };
  h.answers["GET /v1/agents?q=Finance&limit=200"] = { body: { agents: [] } };
  await run(
    ["agents", "list", "--team", "Finance", "--workspace", "beta", "--agent", "ag_beta"],
    h.io,
  );
  expect(h.seen[0]!.headers.authorization).toBe("Bearer third");
  const g = terminal(undefined);
  g.answers["GET /v1/databases/dbs_1/candidates"] = { body: { workspace: { id: "ws_1" } } };
  g.answers["POST /v1/databases/dbs_1/grants"] = { body: { grant: { id: "gr_1" } } };
  g.io.env.AGENTICID_AGENT = "ag_beta"; // there --agent names whom to share with
  expect(
    await run(
      [
        "databases",
        "grants",
        "grant",
        "dbs_1",
        "--workspace",
        "--role",
        "viewer",
        "--profile",
        "beta",
      ],
      g.io,
    ),
  ).toBe(0);
  expect(g.seen.map((r) => r.headers.authorization)).toEqual(["Bearer third", "Bearer third"]);
  expect(g.seen[1]!.body).toMatchObject({ subjectType: "workspace", subjectId: "ws_1" });
});

it.each([
  "bad: [",
  "null",
  "{}",
  "- a",
  '{"workspace":"missing"}',
  '{"workspace":"acme","key":"secret"}',
  '{"workspace":"acme","apiUrl":"https://example.org"}',
  '{"workspace":"acme","profile":"beta"}',
  '{"agent":""}',
])("fails closed for invalid selectors %s", async (file) => {
  const h = terminal(file);
  expect(await run(["whoami"], h.io)).not.toBe(0);
  expect(h.seen).toHaveLength(0);
  expect(h.err()).not.toContain("secret");
});

it("fails closed for a malformed config file, without echoing it", async () => {
  const h = harness({ files: { "/cfg/config.yaml": "workspaces: [ia_live_secret" } });
  expect(await run(["whoami"], h.io)).toBe(1);
  expect(JSON.parse(h.err()).error.code).toBe("invalid_config");
  expect(h.err()).not.toContain("ia_live_secret");
});

it("login --main saves the workspace's main key; config use and config list never print a key", async () => {
  const admin = { ...me, agent: { ...me.agent, role: "admin" } };
  const h = harness({ answers: { "GET /v1/me": { body: admin } } });
  expect(
    await run(["login", "--workspace", "acme", "--main", "--key", "ia_live_mainsecret"], h.io),
  ).toBe(0);
  expect(
    await run(
      ["login", "--workspace", "acme", "--agent", "ag_1", "--key", "ia_live_agentsecret"],
      h.io,
    ),
  ).toBe(0);
  expect(
    await run(["login", "--workspace", "acme", "--agent", "ag_9", "--key", "ia_live_other"], h.io),
  ).toBe(1);
  expect(h.config()).toEqual({
    default_workspace: "acme",
    workspaces: {
      acme: {
        main_key: "ia_live_mainsecret",
        agents: { ag_1: { api_key: "ia_live_agentsecret", name: "Ada" } },
      },
    },
  });
  expect(await run(["config", "use", "--workspace", "acme", "--agent", "ag_1"], h.io)).toBe(0);
  expect(h.config().workspaces.acme.default_agent).toBe("ag_1");
  expect(await run(["config", "use", "--workspace", "acme", "--main"], h.io)).toBe(0);
  expect(h.config().workspaces.acme.default_agent).toBeUndefined();
  expect(await run(["config", "list"], h.io)).toBe(0);
  expect(h.out()).not.toContain("mainsecret");
  expect(h.out()).not.toContain("agentsecret");
  expect(h.out()).toContain("ia_live_ma…");
});

it("keys create --save keeps the new key under its agent ID", async () => {
  const h = harness({
    files: {
      "/cfg/config.yaml": JSON.stringify({ workspaces: { default: { main_key: "main" } } }),
    },
    answers: {
      "POST /v1/agents/ag_2/keys": {
        status: 201,
        body: { key: "ia_live_newforbob", apiKey: { id: "key_2", prefix: "ia_live_newf" } },
      },
    },
  });
  expect(
    await run(["keys", "create", "--agent", "ag_2", "--name", "Invoices", "--save"], h.io),
  ).toBe(0);
  expect(h.config().workspaces.default.agents.ag_2).toEqual({
    api_key: "ia_live_newforbob",
    name: "Invoices",
  });
  expect(h.out()).not.toContain("ia_live_newforbob");
});

it("config import copies old sign-ins under their agent IDs and leaves the old file alone", async () => {
  const old = JSON.stringify({
    profiles: {
      default: { key: "ia_live_old1" },
      billing: { key: "ia_live_old2" },
      gone: { key: "ia_live_revoked" },
    },
  });
  const ids: Record<string, string> = {
    "Bearer ia_live_old1": "ag_1",
    "Bearer ia_live_old2": "ag_2",
  };
  const h = harness({ files: { "/old/config.json": old } });
  h.io.legacyConfigFile = "/old/config.json";
  h.io.fetch = (async (_url: string, init: RequestInit) => {
    const id = ids[new Headers(init.headers).get("authorization") ?? ""];
    return id
      ? Response.json({ agent: { id, displayName: id } })
      : Response.json({ error: { code: "invalid_key", message: "no" } }, { status: 401 });
  }) as typeof fetch;
  expect(await run(["config", "import", "--workspace", "acme"], h.io)).toBe(0);
  expect(h.config()).toEqual({
    default_workspace: "acme",
    workspaces: {
      acme: {
        default_agent: "ag_1",
        agents: {
          ag_1: { api_key: "ia_live_old1", name: "ag_1" },
          ag_2: { api_key: "ia_live_old2", name: "ag_2" },
        },
      },
    },
  });
  expect(JSON.parse(h.out()).skipped).toEqual([
    { from: "gone", reason: "the key no longer works" },
  ]);
  expect(new TextDecoder().decode(h.files.get("/old/config.json"))).toBe(old);
});

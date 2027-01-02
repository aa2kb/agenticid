/** Which workspace and agent a command uses: the current folder's .agenticid, the environment and the flags. */
import { expect, it } from "vitest";

import type { Answers } from "../support/create-fake-api";
import { CONFIG_FILE, createTerminal } from "../support/create-terminal";
import { meAnswers } from "../support/sample-agent";

type Terminal = ReturnType<typeof createTerminal>;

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

function openFolder({ file, answers }: { file?: string; answers?: Answers } = {}): Terminal {
  const terminal = createTerminal({
    files: { [CONFIG_FILE]: JSON.stringify({ workspaces }) },
    answers: { ...meAnswers, ...answers },
  });
  terminal.io.folderFile = async () => (file === undefined ? undefined : Buffer.from(file));
  return terminal;
}

const listKeys = ({ seen }: Terminal): readonly (string | undefined)[] =>
  seen.map((request) => request.headers.authorization);

it("uses the current folder then lets explicit selections override even an unreadable selector", async () => {
  const terminal = openFolder({ file: '{"workspace":"acme","agent":"ag_billing"}' });
  expect(await terminal.run("whoami")).toBe(0);
  terminal.io.folderFile = async () => Buffer.from("workspace: acme\nagent: ag_support\n");
  expect(await terminal.run("whoami")).toBe(0);
  terminal.io.folderFile = async () => Buffer.from('{"profile":"beta","agent":"ag_beta"}');
  expect(await terminal.run("whoami")).toBe(0);
  terminal.io.folderFile = async () => {
    throw new Error("unreadable");
  };
  terminal.io.env.AGENTICID_WORKSPACE = "acme";
  await terminal.run("whoami");
  await terminal.run("whoami --workspace acme --agent ag_support");
  terminal.io.env.AGENTICID_API_KEY = "explicit";
  await terminal.run("whoami --workspace beta");
  expect(listKeys(terminal)).toEqual([
    "Bearer first",
    "Bearer second",
    "Bearer third",
    "Bearer first",
    "Bearer second",
    "Bearer explicit",
  ]);
});

it("a workspace without a picked agent uses its default agent, else its main key; with no workspace, the default workspace", async () => {
  const terminal = openFolder();
  await terminal.run("whoami --workspace acme");
  await terminal.run("whoami --workspace beta"); // no main key and no default agent: not signed in
  await terminal.run("whoami");
  expect(listKeys(terminal)).toEqual(["Bearer first", "Bearer fallback"]);
});

it("an agent picked on purpose never falls back to the main key", async () => {
  const terminal = openFolder();
  expect(await terminal.run("whoami --workspace acme --agent ag_unknown")).toBe(2);
  expect(terminal.error()).toHaveProperty("code", "missing_agent");
  expect(terminal.seen).toHaveLength(0);
});

it("a command's own --agent stays a target and is signed with the main key", async () => {
  const body = { messages: [], next: null };
  const terminal = openFolder({ answers: { "GET /v1/me/messages": { body } } });
  await terminal.run("mail list --workspace acme --agent ag_support");
  expect(terminal.seen[0]).toMatchObject({
    path: expect.stringContaining("agent=ag_support") as string,
    headers: { authorization: "Bearer main" },
  });
});

it("--workspace is free on commands with their own --team; --profile picks the workspace where --workspace is the command's own", async () => {
  const terminal = openFolder({
    answers: {
      "GET /v1/agents": { body: { agents: [] } },
      "GET /v1/agents?q=Finance&limit=200": { body: { agents: [] } },
    },
  });
  await terminal.run("agents list --team Finance --workspace beta --agent ag_beta");
  expect(terminal.seen[0]?.headers.authorization).toBe("Bearer third");
  const grants = openFolder({
    answers: {
      "GET /v1/databases/dbs_1/candidates": { body: { workspace: { id: "ws_1" } } },
      "POST /v1/databases/dbs_1/grants": { body: { grant: { id: "gr_1" } } },
    },
  });
  grants.io.env.AGENTICID_AGENT = "ag_beta"; // there --agent names whom to share with
  const line = "databases grants grant dbs_1 --workspace --role viewer --profile beta";
  expect(await grants.run(line)).toBe(0);
  expect(listKeys(grants)).toEqual(["Bearer third", "Bearer third"]);
  expect(grants.seen[1]?.body).toMatchObject({ subjectType: "workspace", subjectId: "ws_1" });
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
  const terminal = openFolder({ file });
  expect(await terminal.run("whoami")).not.toBe(0);
  expect(terminal.seen).toHaveLength(0);
  expect(terminal.err()).not.toContain("secret");
});

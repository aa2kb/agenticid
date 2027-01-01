/** The command line (issue #23): every command against a stubbed API, help for each, sign-in handling and exit codes. */
import { describe, expect, it } from "vitest";

import { commands, commandTree } from "../src/commands";
import { run, VERSION } from "../src/main";
import { when } from "../src/render";
import { agent, detail, harness, me, summary } from "./support";

const KEY = "ia_live_testkey";
const signedIn = { AGENTICID_API_KEY: KEY };
const errorOf = (h: ReturnType<typeof harness>) =>
  JSON.parse(h.err()).error as { code: string; message: string };

describe("help", () => {
  it("prints top-level help with every command", async () => {
    const h = harness();
    expect(await run([], h.io)).toBe(0);
    for (const c of commands) expect(h.out()).toContain(c.path.join(" "));
    expect(h.out()).toContain("Exit codes");
  });

  it.each(commands.map((c) => [c.path.join(" "), c] as const))(
    "`%s --help` shows usage, flags and an example",
    async (_name, cmd) => {
      for (const argv of [
        [...cmd.path, "--help"],
        ["help", ...cmd.path],
      ]) {
        const h = harness();
        expect(await run(argv, h.io)).toBe(0);
        expect(h.out()).toContain(`Usage: agenticid ${cmd.path.join(" ")}`);
        expect(h.out()).toContain("--json");
        expect(h.out()).toContain(cmd.example.split("\n").join("\n  "));
        for (const f of cmd.flags) expect(h.out()).toContain(`--${f.name}`);
      }
    },
  );

  it("lists a group's commands", async () => {
    const h = harness();
    expect(await run(["mail"], h.io)).toBe(0);
    expect(h.out()).toContain("mail send");
  });

  it("prints the whole tree as JSON that matches the commands", async () => {
    const h = harness();
    expect(await run(["commands"], h.io)).toBe(0);
    const tree = JSON.parse(h.out());
    expect(tree).toEqual(commandTree(VERSION));
    expect(tree.commands.map((c: { name: string }) => c.name)).toEqual(
      commands.map((c) => c.path.join(" ")),
    );
  });

  it("prints the version", async () => {
    const h = harness();
    expect(await run(["version"], h.io)).toBe(0);
    expect(JSON.parse(h.out())).toEqual({ version: VERSION });
  });
});

describe("usage errors", () => {
  it("rejects unknown commands, flags and missing arguments with exit 1 and JSON on stderr", async () => {
    for (const argv of [
      ["bogus"],
      ["mail", "bogus"],
      ["whoami", "--nope"],
      ["mail", "read"],
      ["mail", "list", "--limit", "abc"],
      ["mail", "read", "a", "b"],
    ]) {
      const h = harness({ env: signedIn });
      expect(await run(argv, h.io), argv.join(" ")).toBe(1);
      expect(errorOf(h).code).toBe("usage");
      expect(h.out()).toBe("");
    }
  });

  it("takes a value that starts with a dash (an RSVP token can) as a value, and still rejects a mistyped flag", async () => {
    const dashed = "-a-value-that-starts-with-a-dash";
    const h = harness({
      answers: { [`GET /v1/calendar/rsvp/${dashed}`]: { body: { title: "Standup" } } },
    });
    expect(await run(["calendar", "rsvp", "view", dashed], h.io)).toBe(0);
    expect(h.seen[0]!.path).toBe(`/v1/calendar/rsvp/${dashed}`);
    const bad = harness({ env: signedIn });
    expect(await run(["whoami", "-x"], bad.io)).toBe(1);
    expect(errorOf(bad).message).toContain("Unknown flag -x");
  });

  it("refuses an unencrypted API address except on this computer", async () => {
    const h = harness({ env: { ...signedIn, AGENTICID_API_URL: "http://example.com" } });
    expect(await run(["whoami"], h.io)).toBe(1);
    expect(h.seen).toHaveLength(0);
    const local = harness({
      env: { ...signedIn, AGENTICID_API_URL: "http://localhost:8787/" },
      answers: { "GET /v1/me": { body: me } },
    });
    expect(await run(["whoami"], local.io)).toBe(0);
    expect(local.seen[0]!.path).toBe("/v1/me");
  });
});

describe("sign-in", () => {
  it("login checks the key, saves it, and whoami uses the file", async () => {
    const h = harness({ answers: { "GET /v1/me": { body: me } } });
    expect(await run(["login", "--key", KEY], h.io)).toBe(0);
    expect(h.seen[0]!.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(h.config()).toEqual({
      default_workspace: "default",
      workspaces: {
        default: { default_agent: "ag_1", agents: { ag_1: { api_key: KEY, name: "Ada" } } },
      },
    });
    expect(h.out()).not.toContain(KEY);
    const again = harness({
      files: { "/cfg/config.yaml": h.configText() },
      answers: { "GET /v1/me": { body: me } },
    });
    expect(await run(["whoami"], again.io)).toBe(0);
    expect(JSON.parse(again.out())).toMatchObject({
      keySource: "agent",
      agentKey: "ag_1",
      workspace: "default",
    });
    expect(again.seen[0]!.headers.authorization).toBe(`Bearer ${KEY}`);
  });

  it("login reads the key from the hidden prompt, and saves nothing for a wrong key", async () => {
    const h = harness({ secret: KEY, answers: { "GET /v1/me": { body: me } } });
    expect(await run(["login"], h.io)).toBe(0);
    expect(h.config().workspaces.default.agents.ag_1.api_key).toBe(KEY);
    const bad = harness({
      answers: {
        "GET /v1/me": {
          status: 401,
          body: { error: { code: "invalid_key", message: "That key is not valid" } },
        },
      },
    });
    expect(await run(["login", "--key", "ia_live_wrong"], bad.io)).toBe(2);
    expect(errorOf(bad).code).toBe("invalid_key");
    expect(bad.files.size).toBe(0);
  });

  it("the environment key wins over the saved one, and workspaces are separate", async () => {
    const files = {
      "/cfg/config.yaml": JSON.stringify({
        workspaces: {
          default: { main_key: "ia_live_saved" },
          work: { main_key: "ia_live_work", api_url: "https://work.example.com" },
        },
      }),
    };
    const env = harness({ env: signedIn, files, answers: { "GET /v1/me": { body: me } } });
    await run(["whoami"], env.io);
    expect(env.seen[0]!.headers.authorization).toBe(`Bearer ${KEY}`);
    const work = harness({ files, answers: { "GET /v1/me": { body: me } } });
    await run(["whoami", "--workspace", "work"], work.io);
    await run(["whoami", "--profile", "work"], work.io);
    expect(work.seen.map((r) => r.headers.authorization)).toEqual([
      "Bearer ia_live_work",
      "Bearer ia_live_work",
    ]);
    expect(work.seen[0]!.path).toBe("/v1/me");
  });

  it("without a key, commands stop with exit 2 before any request", async () => {
    const h = harness();
    expect(await run(["mail", "list"], h.io)).toBe(2);
    expect(errorOf(h).code).toBe("not_signed_in");
    expect(h.seen).toHaveLength(0);
  });

  it("a revoked key answers exit 2 and other refusals exit 3", async () => {
    const h = harness({
      env: signedIn,
      answers: {
        "GET /v1/me": { status: 401, body: { error: { code: "invalid_key", message: "no" } } },
        "GET /v1/me/messages/msg_x": {
          status: 404,
          body: { error: { code: "not_found", message: "No such message" } },
        },
      },
    });
    expect(await run(["whoami"], h.io)).toBe(2);
    const nf = harness({
      env: signedIn,
      answers: {
        "GET /v1/me/messages/msg_x": {
          status: 404,
          body: { error: { code: "not_found", message: "No such message" } },
        },
      },
    });
    expect(await run(["mail", "read", "msg_x"], nf.io)).toBe(3);
    expect(errorOf(nf)).toEqual({ code: "not_found", message: "No such message" });
  });

  it("an unreachable API is exit 4", async () => {
    const h = harness({ env: signedIn });
    h.io.fetch = async () => {
      throw new TypeError("fetch failed");
    };
    expect(await run(["whoami"], h.io)).toBe(4);
    expect(errorOf(h).code).toBe("network");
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
    const h = harness({
      files: { "/cfg/config.yaml": JSON.stringify({ default_workspace: "default", workspaces }) },
    });
    expect(await run(["logout", "--agent", "ag_1"], h.io)).toBe(0);
    expect(h.config().workspaces.default).toEqual({
      main_key: KEY,
      agents: { ag_2: { api_key: "b" } },
    });
    expect(await run(["logout", "--main"], h.io)).toBe(0);
    expect(h.config().workspaces.default).toEqual({ agents: { ag_2: { api_key: "b" } } });
    expect(await run(["logout"], h.io)).toBe(0);
    expect(Object.keys(h.config().workspaces)).toEqual(["work"]);
    expect(h.config().default_workspace).toBeUndefined();
    expect(await run(["logout", "--all"], h.io)).toBe(0);
    expect(h.config().workspaces).toEqual({});
  });
});

describe("mail", () => {
  const answers = {
    "GET /v1/me/messages": { body: { messages: [summary], next: "cur_2" } },
    "GET /v1/me/messages/msg_1": { body: { message: detail } },
    "GET /v1/me/threads": {
      body: {
        threads: [
          {
            id: "th_1",
            subject: "Invoice 1042",
            messageCount: 2,
            unreadCount: 1,
            lastAt: "2026-12-09T10:30:15.000Z",
            lastSnippet: "Hi",
            lastFrom: { address: "bob@example.com", name: "Bob" },
          },
        ],
        next: null,
      },
    },
    "GET /v1/me/threads/th_1": {
      body: { thread: { id: "th_1", subject: "Invoice 1042", messages: [detail] } },
    },
    "POST /v1/me/messages": {
      status: 201,
      body: { message: { ...detail, direction: "out" }, rejected: [] },
    },
    "POST /v1/me/messages/msg_1/reply": {
      status: 201,
      body: {
        message: { ...detail, direction: "out" },
        rejected: [{ address: "x@example.com", code: "bounced" }],
      },
    },
    "PATCH /v1/me/messages/msg_1": { body: { message: { ...detail, read: true } } },
    "GET /v1/me/messages/msg_1/attachments/att_1": { bytes: new Uint8Array([1, 2, 3, 4, 5]) },
  };

  it("list sends the filters and prints JSON when piped, a table on a terminal", async () => {
    const piped = harness({ env: signedIn, answers });
    expect(
      await run(
        ["mail", "list", "--unread", "--direction", "in", "--limit", "5", "--q", "inv"],
        piped.io,
      ),
    ).toBe(0);
    expect(piped.seen[0]!.path).toBe("/v1/me/messages?direction=in&unread=true&q=inv&limit=5");
    expect(JSON.parse(piped.out()).messages[0].id).toBe("msg_1");
    const tty = harness({ env: signedIn, answers, tty: true });
    await run(["mail", "list"], tty.io);
    expect(tty.out()).toContain("Invoice 1042");
    expect(tty.out()).toContain("NEW");
    expect(tty.out()).toContain("--cursor cur_2");
    const forced = harness({ env: signedIn, answers, tty: true });
    await run(["mail", "list", "--json"], forced.io);
    expect(JSON.parse(forced.out()).next).toBe("cur_2");
  });

  it("read, threads, thread and mark call the right routes", async () => {
    const h = harness({ env: signedIn, answers, tty: true });
    await run(["mail", "read", "msg_1"], h.io);
    expect(h.out()).toContain("Please pay.");
    expect(h.out()).toContain("invoice.pdf (att_1");
    await run(["mail", "threads"], h.io);
    await run(["mail", "thread", "th_1"], h.io);
    await run(["mail", "mark", "msg_1", "--unread"], h.io);
    await run(["mail", "mark", "msg_1"], h.io);
    expect(h.seen.map((s) => `${s.method} ${s.path}`)).toEqual([
      "GET /v1/me/messages/msg_1",
      "GET /v1/me/threads",
      "GET /v1/me/threads/th_1",
      "PATCH /v1/me/messages/msg_1",
      "PATCH /v1/me/messages/msg_1",
    ]);
    expect(h.seen[3]!.body).toEqual({ read: false });
    expect(h.seen[4]!.body).toEqual({ read: true });
  });

  it("send builds the message from flags, a file and standard input", async () => {
    const files = {
      "/tmp/body.txt": "From a file",
      "/tmp/report.csv": "a,b",
      "/tmp/page.html": "<p>hi</p>",
    };
    const h = harness({ env: signedIn, answers, files });
    expect(
      await run(
        [
          "mail",
          "send",
          "--to",
          "a@example.com,b@example.com",
          "--cc",
          "c@example.com",
          "--subject",
          "Hello",
          "--text-file",
          "/tmp/body.txt",
          "--html-file",
          "/tmp/page.html",
          "--attach",
          "/tmp/report.csv",
        ],
        h.io,
      ),
    ).toBe(0);
    expect(h.seen[0]!.body).toEqual({
      to: ["a@example.com", "b@example.com"],
      cc: ["c@example.com"],
      bcc: [],
      subject: "Hello",
      text: "From a file",
      html: "<p>hi</p>",
      attachments: [
        {
          filename: "report.csv",
          contentType: "text/csv",
          content: Buffer.from("a,b").toString("base64"),
        },
      ],
    });
    expect(JSON.parse(h.out()).message.id).toBe("msg_1");
    const piped = harness({ env: signedIn, answers, stdin: "From stdin" });
    await run(
      ["mail", "send", "--to", "a@example.com", "--subject", "Hi", "--text", "-"],
      piped.io,
    );
    expect((piped.seen[0]!.body as { text: string }).text).toBe("From stdin");
  });

  it("send needs recipients, a subject and a body, and not two bodies", async () => {
    for (const argv of [
      ["--subject", "S", "--text", "t"],
      ["--to", "a@example.com", "--text", "t"],
      ["--to", "a@example.com", "--subject", "S"],
      ["--to", "a@example.com", "--subject", "S", "--text", "t", "--text-file", "x"],
      ["--to", "a@example.com", "--subject", "S", "--text-file", "/nope"],
    ]) {
      const h = harness({ env: signedIn, answers });
      expect(await run(["mail", "send", ...argv], h.io), argv.join(" ")).toBe(1);
      expect(h.seen).toHaveLength(0);
    }
  });

  it("reply posts to the message, with reply-all, and names recipients that were refused", async () => {
    const h = harness({ env: signedIn, answers, tty: true });
    expect(await run(["mail", "reply", "msg_1", "--text", "Done", "--all"], h.io)).toBe(0);
    expect(h.seen[0]).toMatchObject({
      method: "POST",
      path: "/v1/me/messages/msg_1/reply",
      body: { text: "Done", replyAll: true },
    });
    expect(h.out()).toContain("Not accepted: x@example.com (bounced)");
  });

  it("attachment writes the bytes to a file or to standard output", async () => {
    const h = harness({ env: signedIn, answers });
    expect(await run(["mail", "attachment", "msg_1", "att_1", "--out", "/tmp/in.pdf"], h.io)).toBe(
      0,
    );
    expect([...h.files.get("/tmp/in.pdf")!]).toEqual([1, 2, 3, 4, 5]);
    expect(JSON.parse(h.out())).toEqual({ path: "/tmp/in.pdf", sizeBytes: 5 });
    await run(["mail", "attachment", "msg_1", "att_1"], h.io);
    expect([...h.bytes[0]!]).toEqual([1, 2, 3, 4, 5]);
  });

  it("ids are escaped in the path", async () => {
    const h = harness({ env: signedIn, answers });
    await run(["mail", "read", "../x"], h.io);
    expect(h.seen[0]!.path).toBe("/v1/me/messages/..%2Fx");
  });
});

describe("agents and keys", () => {
  const key = {
    id: "key_1",
    agentId: "ag_1",
    prefix: "ia_live_abcd",
    scopes: ["mail:self"],
    createdAt: "2026-12-09T10:00:00.000Z",
    lastUsedAt: null,
    revokedAt: null,
  };
  const answers = {
    "GET /v1/me": { body: me },
    "GET /v1/agents": { body: { agents: [agent] } },
    "GET /v1/agents/ag_1": { body: { agent } },
    "POST /v1/agents": { status: 201, body: { agent } },
    "PATCH /v1/agents/ag_1": { body: { agent: { ...agent, title: "Boss" } } },
    "DELETE /v1/agents/ag_1": { body: { agent: { ...agent, status: "deactivated" } } },
    "GET /v1/keys": { body: { apiKeys: [key] } },
    "POST /v1/agents/ag_1/keys": { status: 201, body: { key: "ia_live_newsecret", apiKey: key } },
    "DELETE /v1/keys/key_1": {
      body: { apiKey: { ...key, revokedAt: "2026-12-09T11:00:00.000Z" } },
    },
  };

  it("resolves a slug to an id and sends the changes", async () => {
    const h = harness({ env: signedIn, answers });
    expect(await run(["agents", "get", "ada"], h.io)).toBe(0);
    expect(
      await run(["agents", "update", "ada", "--title", "Boss", "--manager", "none"], h.io),
    ).toBe(0);
    expect(
      await run(["agents", "create", "--slug", "bob", "--name", "Bob", "--team", "Ops"], h.io),
    ).toBe(0);
    expect(h.seen.filter((s) => s.method !== "GET").map((s) => [s.method, s.path, s.body])).toEqual(
      [
        ["PATCH", "/v1/agents/ag_1", { title: "Boss", managerId: null }],
        ["POST", "/v1/agents", { slug: "bob", displayName: "Bob", team: "Ops" }],
      ],
    );
    const nope = harness({ env: signedIn, answers });
    expect(await run(["agents", "get", "ghost"], nope.io)).toBe(3);
    expect(await run(["agents", "update", "ada"], nope.io)).toBe(1);
  });

  it("deactivate and revoke need --yes", async () => {
    const h = harness({ env: signedIn, answers });
    expect(await run(["agents", "deactivate", "ada"], h.io)).toBe(1);
    expect(await run(["keys", "revoke", "key_1"], h.io)).toBe(1);
    expect(h.seen.filter((s) => s.method !== "GET")).toHaveLength(0);
    expect(await run(["agents", "deactivate", "ada", "--yes"], h.io)).toBe(0);
    expect(await run(["keys", "revoke", "key_1", "--yes"], h.io)).toBe(0);
    expect(h.seen.filter((s) => s.method === "DELETE").map((s) => s.path)).toEqual([
      "/v1/agents/ag_1",
      "/v1/keys/key_1",
    ]);
  });

  it("keys list never shows a secret, and rotate saves the new key when the old one came from the file", async () => {
    const files = {
      "/cfg/config.yaml": JSON.stringify({
        workspaces: { default: { default_agent: "ag_1", agents: { ag_1: { api_key: KEY } } } },
      }),
    };
    const h = harness({ files, answers });
    expect(await run(["keys", "list"], h.io)).toBe(0);
    expect(h.out()).toContain("ia_live_abcd");
    expect(await run(["keys", "rotate", "--yes"], h.io)).toBe(0);
    expect(h.config().workspaces.default.agents.ag_1.api_key).toBe("ia_live_newsecret");
    expect(h.out()).not.toContain("ia_live_newsecret");
    const env = harness({ env: signedIn, answers });
    expect(await run(["keys", "rotate", "--yes"], env.io)).toBe(0);
    expect(JSON.parse(env.out()).key).toBe("ia_live_newsecret");
    expect(await run(["keys", "rotate"], harness({ env: signedIn, answers }).io)).toBe(1);
  });

  it("rotate --agent issues a key for another agent with the main key, saves it under that agent ID, and leaves the main key alone", async () => {
    const files = {
      "/cfg/config.yaml": JSON.stringify({ workspaces: { default: { main_key: KEY } } }),
    };
    const h = harness({
      files,
      answers: {
        "GET /v1/me": { body: me },
        "GET /v1/agents?q=bob&limit=200": {
          body: { agents: [{ id: "ag_2", slug: "bob", address: "bob.acme@mail.agenticid.cloud" }] },
        },
        "POST /v1/agents/ag_2/keys": {
          status: 201,
          body: {
            key: "ia_live_forbob",
            apiKey: {
              id: "key_2",
              prefix: "ia_live_forb",
              scopes: ["mail:self"],
              createdAt: "2026-12-09T10:00:00.000Z",
            },
          },
        },
      },
    });
    expect(await run(["keys", "rotate", "--agent", "bob"], h.io)).toBe(1);
    expect(await run(["keys", "rotate", "--agent", "bob", "--yes"], h.io)).toBe(0);
    expect(h.seen.at(-1)!.path).toBe("/v1/agents/ag_2/keys");
    expect(h.seen.at(-1)!.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(h.config().workspaces.default).toEqual({
      main_key: KEY,
      agents: { ag_2: { api_key: "ia_live_forbob" } },
    });
    expect(h.out()).not.toContain("ia_live_forbob");
  });

  it("rotate --agent passes the API's refusal through when the key is not a manager key", async () => {
    const h = harness({
      env: signedIn,
      answers: {
        "GET /v1/me": { body: me },
        "POST /v1/agents/ag_2/keys": {
          status: 403,
          body: { error: { code: "forbidden", message: "This key cannot do that" } },
        },
      },
    });
    expect(await run(["keys", "rotate", "--agent", "ag_2", "--yes"], h.io)).toBe(3);
    expect(errorOf(h).code).toBe("forbidden");
    expect(h.out()).toBe("");
  });

  it("a worker key is refused by manager commands with the API's own error", async () => {
    const h = harness({
      env: signedIn,
      answers: {
        "GET /v1/agents/ag_1/keys": {
          status: 403,
          body: { error: { code: "forbidden", message: "This key cannot do that" } },
        },
        "GET /v1/me": { body: me },
      },
    });
    expect(await run(["keys", "list", "--agent", "ag_1"], h.io)).toBe(3);
    expect(errorOf(h).code).toBe("forbidden");
  });
});

describe("drive", () => {
  const drv = {
    id: "drv_1",
    kind: "shared",
    name: "Research",
    role: "owner",
    owner: { id: "ag_1", name: "Ada" },
    storage: "ready",
    createdAt: 1,
    updatedAt: 2,
  };
  const priv = { ...drv, id: "drv_0", kind: "private", name: "My Drive" };
  const node = {
    id: "nd_1",
    kind: "file",
    name: "a.txt",
    parentId: null,
    contentType: "text/plain",
    size: 3,
    createdBy: "ag_1",
    createdAt: 1,
    updatedAt: 2,
  };
  const answers = {
    "GET /v1/drives": { body: { drives: [priv, drv] } },
    "POST /v1/drives": { status: 201, body: { drive: drv } },
    "GET /v1/drives/drv_1": { body: { drive: drv } },
    "PATCH /v1/drives/drv_1": { body: { drive: { ...drv, name: "Market" } } },
    "POST /v1/drives/drv_1/provision": { body: { drive: drv } },
    "GET /v1/drives/drv_1/nodes": { body: { folder: null, path: [], items: [node], next: null } },
    "POST /v1/drives/drv_1/folders": {
      status: 201,
      body: { node: { ...node, kind: "folder", name: "Reports" } },
    },
    "POST /v1/drives/drv_1/files": { status: 201, body: { node } },
    "GET /v1/drives/drv_1/files/nd_1": { body: { node } },
    "GET /v1/drives/drv_1/files/nd_1/content": { bytes: new Uint8Array([104, 105]) },
    "GET /v1/drives/drv_1/grants": {
      body: {
        owner: { id: "ag_1", name: "Ada" },
        grants: [
          {
            id: "gr_1",
            subject: { type: "team", id: "tm_1", name: "Finance" },
            role: "viewer",
            createdAt: 1,
          },
        ],
      },
    },
    "PUT /v1/drives/drv_1/grants": {
      body: {
        grant: {
          id: "gr_1",
          subject: { type: "agent", id: "ag_2", name: "Bob" },
          role: "editor",
          createdAt: 1,
        },
      },
    },
    "DELETE /v1/drives/drv_1/grants/gr_1": { body: { removed: true } },
    "GET /v1/drives/drv_1/candidates": {
      body: {
        agents: [{ id: "ag_2", name: "Bob", slug: "bob" }],
        teams: [{ id: "tm_1", name: "Finance", kind: "custom", label: "Finance" }],
      },
    },
    "POST /v1/drives/drv_1/transfer": { body: { drive: { ...drv, role: "editor" } } },
    "GET /v1/agents?q=bob&limit=200": {
      body: { agents: [{ id: "ag_2", slug: "bob", address: "bob.acme@mail.agenticid.cloud" }] },
    },
    "GET /v1/teams?q=Finance&status=all&limit=100": {
      body: { teams: [{ id: "tm_1", name: "Finance" }] },
    },
    "GET /v1/teams?q=All+Agents&status=all&limit=100": {
      body: { teams: [{ id: "tm_all_1", name: "All Agents", kind: "all_agents" }] },
    },
  };

  it("lists, creates, shows, renames and provisions drives, by id or exact name", async () => {
    const h = harness({ env: signedIn, answers });
    expect(await run(["drive", "list"], h.io)).toBe(0);
    expect(JSON.parse(h.out()).drives).toHaveLength(2);
    await run(["drive", "create", "--name", "Research"], h.io);
    expect(h.seen.at(-1)).toMatchObject({
      method: "POST",
      path: "/v1/drives",
      body: { name: "Research" },
    });
    await run(["drive", "get", "research"], h.io);
    expect(h.seen.at(-1)!.path).toBe("/v1/drives/drv_1");
    await run(["drive", "rename", "drv_1", "--name", "Market"], h.io);
    expect(h.seen.at(-1)).toMatchObject({
      method: "PATCH",
      path: "/v1/drives/drv_1",
      body: { name: "Market" },
    });
    await run(["drive", "provision", "drv_1"], h.io);
    expect(h.seen.at(-1)).toMatchObject({ method: "POST", path: "/v1/drives/drv_1/provision" });
    expect(await run(["drive", "get", "Nope"], harness({ env: signedIn, answers }).io)).toBe(3);
    expect(await run(["drive", "create"], harness({ env: signedIn, answers }).io)).toBe(1);
  });

  it("lists a folder, makes a folder and shows an item", async () => {
    const h = harness({ env: signedIn, answers, tty: true });
    expect(
      await run(["drive", "ls", "drv_1", "--parent", "nd_9", "--q", "a", "--limit", "5"], h.io),
    ).toBe(0);
    expect(h.seen.at(-1)!.path).toBe("/v1/drives/drv_1/nodes?parent=nd_9&q=a&limit=5");
    expect(h.out()).toContain("a.txt");
    await run(["drive", "mkdir", "drv_1", "--name", "Reports", "--parent", "nd_9"], h.io);
    expect(h.seen.at(-1)).toMatchObject({
      method: "POST",
      path: "/v1/drives/drv_1/folders",
      body: { name: "Reports", parentId: "nd_9" },
    });
    await run(["drive", "info", "drv_1", "nd_1"], h.io);
    expect(h.seen.at(-1)!.path).toBe("/v1/drives/drv_1/files/nd_1");
  });

  it("uploads the file's bytes with its name, and downloads them to a file, standard output or a range", async () => {
    const h = harness({ env: signedIn, answers, files: {} });
    h.files.set("/tmp/a.txt", new Uint8Array([97, 98, 99]));
    expect(await run(["drive", "upload", "drv_1", "/tmp/a.txt", "--parent", "nd_9"], h.io)).toBe(0);
    expect(h.seen.at(-1)).toMatchObject({
      method: "POST",
      path: "/v1/drives/drv_1/files?name=a.txt&parent=nd_9",
      body: [97, 98, 99],
    });
    expect(h.seen.at(-1)!.headers["content-type"]).toBe("application/octet-stream");
    expect(await run(["drive", "upload", "drv_1", "/tmp/missing"], h.io)).toBe(1);
    expect(
      await run(
        [
          "drive",
          "download",
          "drv_1",
          "nd_1",
          "--out",
          "/tmp/out.txt",
          "--attachment",
          "--range",
          "bytes=0-1",
        ],
        h.io,
      ),
    ).toBe(0);
    expect(h.seen.at(-1)!.path).toBe("/v1/drives/drv_1/files/nd_1/content?download=1");
    expect(h.seen.at(-1)!.headers.range).toBe("bytes=0-1");
    expect([...h.files.get("/tmp/out.txt")!]).toEqual([104, 105]);
    await run(["drive", "download", "drv_1", "nd_1"], h.io);
    expect([...h.bytes[0]!]).toEqual([104, 105]);
  });

  it("manages grants, candidates and ownership", async () => {
    const h = harness({ env: signedIn, answers });
    await run(["drive", "grants", "list", "drv_1"], h.io);
    expect(JSON.parse(h.out()).grants[0].id).toBe("gr_1");
    await run(["drive", "grants", "set", "drv_1", "--agent", "bob", "--role", "editor"], h.io);
    expect(h.seen.at(-1)).toMatchObject({
      method: "PUT",
      path: "/v1/drives/drv_1/grants",
      body: { subjectType: "agent", subjectId: "ag_2", role: "editor" },
    });
    await run(["drive", "grants", "set", "drv_1", "--team", "Finance", "--role", "viewer"], h.io);
    expect(h.seen.at(-1)!.body).toEqual({ subjectType: "team", subjectId: "tm_1", role: "viewer" });
    for (const bad of [
      ["--role", "viewer"],
      ["--agent", "bob", "--team", "Finance", "--role", "viewer"],
      ["--agent", "bob", "--role", "owner"],
    ]) {
      expect(
        await run(
          ["drive", "grants", "set", "drv_1", ...bad],
          harness({ env: signedIn, answers }).io,
        ),
      ).toBe(1);
    }
    await run(
      ["drive", "grants", "set", "drv_1", "--team", "All Agents", "--role", "viewer"],
      h.io,
    );
    expect(h.seen.at(-1)!.body).toEqual({
      subjectType: "team",
      subjectId: "tm_all_1",
      role: "viewer",
    });
    await run(["drive", "grants", "remove", "drv_1", "gr_1"], h.io);
    expect(h.seen.at(-1)).toMatchObject({ method: "DELETE", path: "/v1/drives/drv_1/grants/gr_1" });
    await run(["drive", "candidates", "drv_1"], h.io);
    expect(h.seen.at(-1)!.path).toBe("/v1/drives/drv_1/candidates");
    expect(
      await run(["drive", "transfer", "drv_1", "bob"], harness({ env: signedIn, answers }).io),
    ).toBe(1);
    expect(await run(["drive", "transfer", "drv_1", "bob", "--yes"], h.io)).toBe(0);
    expect(h.seen.at(-1)).toMatchObject({
      method: "POST",
      path: "/v1/drives/drv_1/transfer",
      body: { agentId: "ag_2" },
    });
  });

  it("passes the API's permission refusals through for every kind of operation, with exit 3 and the API's code", async () => {
    const refusal = (status: number, code: string) => ({
      status,
      body: { error: { code, message: "Refused" } },
    });
    const cases: [string[], string, number, string][] = [
      [["drive", "grants", "list", "drv_1"], "GET /v1/drives/drv_1/grants", 403, "forbidden"],
      [
        ["drive", "grants", "set", "drv_1", "--agent", "ag_2", "--role", "viewer"],
        "PUT /v1/drives/drv_1/grants",
        403,
        "forbidden",
      ],
      [["drive", "rename", "drv_1", "--name", "X"], "PATCH /v1/drives/drv_1", 403, "forbidden"],
      [
        ["drive", "mkdir", "drv_1", "--name", "X"],
        "POST /v1/drives/drv_1/folders",
        403,
        "forbidden",
      ],
      [
        ["drive", "transfer", "drv_1", "ag_2", "--yes"],
        "POST /v1/drives/drv_1/transfer",
        403,
        "forbidden",
      ],
      [["drive", "info", "drv_2", "nd_1"], "GET /v1/drives/drv_2/files/nd_1", 404, "not_found"],
      [["drive", "ls", "drv_1"], "GET /v1/drives/drv_1/nodes", 403, "insufficient_scope"],
    ];
    for (const [argv, route, status, code] of cases) {
      const h = harness({ env: signedIn, answers: { [route]: refusal(status, code) } });
      expect(await run(argv, h.io), argv.join(" ")).toBe(3);
      expect(errorOf(h).code).toBe(code);
      expect(h.out()).toBe("");
    }
  });
});

describe("databases: an update never replaces a newer edit", () => {
  const conflict = {
    status: 409,
    body: {
      error: {
        code: "version_conflict",
        message:
          "Someone changed this row (it is now at version 3). Reload it and apply your change again",
      },
    },
  };
  const required = {
    status: 428,
    body: { error: { code: "version_required", message: "Send the row's version" } },
  };
  const answers = {
    "PATCH /v1/databases/dbs_1/tables/orders/rows/rec_1": {
      body: { row: { id: "rec_1", version: 2, data: { units__integer: 14 } } },
    },
    "PATCH /v1/databases/dbs_1/tables/orders": {
      body: {
        table: {
          key: "orders",
          label: "Customer orders",
          updatedAt: 1_765_540_800_001,
          fields: [],
        },
      },
    },
    "PATCH /v1/databases/dbs_1/tables/orders/fields/units__integer": {
      body: {
        field: {
          key: "units__integer",
          name: "units",
          type: "integer",
          label: "Units",
          required: false,
          default: null,
          settings: {},
          updatedAt: 1_765_540_800_001,
        },
        impact: { rows: 0, invalid: 0, rewrites: 0, samples: [] },
        applied: true,
      },
    },
  };
  /** Runs a command that must be refused before anything is sent, and returns its message. */
  const refused = async (argv: string[]) => {
    const h = harness({ env: signedIn, answers });
    expect(await run(argv, h.io), argv.join(" ")).toBe(1);
    expect(errorOf(h).code).toBe("usage");
    expect(h.seen, "nothing is sent").toEqual([]);
    expect(h.out()).toBe("");
    return errorOf(h).message;
  };

  it("rows update without --version is a usage error that sends nothing, and says where the version comes from", async () => {
    expect(
      await refused([
        "databases",
        "rows",
        "update",
        "dbs_1",
        "orders",
        "rec_1",
        "--set",
        "units__integer=14",
      ]),
    ).toMatch(
      /--version is required.*`databases rows get`.*`version`.*never replaces a newer edit/,
    );
  });

  it("tables update and fields update without --updated-at are usage errors that send nothing", async () => {
    expect(
      await refused([
        "databases",
        "tables",
        "update",
        "dbs_1",
        "orders",
        "--label",
        "Customer orders",
      ]),
    ).toMatch(/--updated-at is required.*`databases tables get`/);
    expect(
      await refused([
        "databases",
        "fields",
        "update",
        "dbs_1",
        "orders",
        "units__integer",
        "--label",
        "Units",
      ]),
    ).toMatch(/--updated-at is required.*`databases fields get`.*--preview/);
    // Also when a default would need a lookup first.
    expect(
      await refused([
        "databases",
        "fields",
        "update",
        "dbs_1",
        "orders",
        "units__integer",
        "--default",
        "3",
      ]),
    ).toMatch(/--updated-at is required/);
  });

  it("sends the number as given, and a preview needs no --updated-at", async () => {
    const row = harness({ env: signedIn, answers });
    expect(
      await run(
        [
          "databases",
          "rows",
          "update",
          "dbs_1",
          "orders",
          "rec_1",
          "--set",
          "units__integer=14",
          "--version",
          "1",
        ],
        row.io,
      ),
    ).toBe(0);
    expect(row.seen.map((r) => r.body)).toEqual([{ data: { units__integer: 14 }, version: 1 }]);
    const table = harness({ env: signedIn, answers });
    expect(
      await run(
        [
          "databases",
          "tables",
          "update",
          "dbs_1",
          "orders",
          "--label",
          "Customer orders",
          "--updated-at",
          "1765540800000",
        ],
        table.io,
      ),
    ).toBe(0);
    expect(table.seen.map((r) => r.body)).toEqual([
      { label: "Customer orders", updatedAt: 1_765_540_800_000 },
    ]);
    const field = harness({ env: signedIn, answers });
    expect(
      await run(
        [
          "databases",
          "fields",
          "update",
          "dbs_1",
          "orders",
          "units__integer",
          "--label",
          "Units",
          "--updated-at",
          "1765540800000",
        ],
        field.io,
      ),
    ).toBe(0);
    expect(field.seen.map((r) => r.body)).toEqual([
      { label: "Units", updatedAt: 1_765_540_800_000 },
    ]);
    const preview = harness({ env: signedIn, answers });
    expect(
      await run(
        [
          "databases",
          "fields",
          "update",
          "dbs_1",
          "orders",
          "units__integer",
          "--type",
          "decimal",
          "--preview",
        ],
        preview.io,
      ),
    ).toBe(0);
    expect(preview.seen.map((r) => r.body)).toEqual([{ type: "decimal", preview: true }]);
    const notNumber = harness({ env: signedIn, answers });
    expect(
      await run(
        [
          "databases",
          "tables",
          "update",
          "dbs_1",
          "orders",
          "--label",
          "X",
          "--updated-at",
          "soon",
        ],
        notNumber.io,
      ),
    ).toBe(1);
    expect(notNumber.seen).toEqual([]);
  });

  it("prints the server's 428 and 409 as they are and exits 3", async () => {
    for (const [answer, code] of [
      [conflict, "version_conflict"],
      [required, "version_required"],
    ] as const) {
      const h = harness({
        env: signedIn,
        answers: { "PATCH /v1/databases/dbs_1/tables/orders/rows/rec_1": answer },
      });
      expect(
        await run(
          [
            "databases",
            "rows",
            "update",
            "dbs_1",
            "orders",
            "rec_1",
            "--set",
            "units__integer=14",
            "--version",
            "1",
          ],
          h.io,
        ),
      ).toBe(3);
      expect(errorOf(h)).toEqual({ code, message: answer.body.error.message });
      expect(h.out()).toBe("");
    }
    // A refusal without a body (a proxy in between) is still an error with the status.
    const bare = harness({
      env: signedIn,
      answers: { "PATCH /v1/databases/dbs_1/tables/orders": { status: 428, body: "no json" } },
    });
    expect(
      await run(
        ["databases", "tables", "update", "dbs_1", "orders", "--label", "X", "--updated-at", "1"],
        bare.io,
      ),
    ).toBe(3);
    expect(errorOf(bare).code).toBe("http_428");
  });

  it("shows updatedAt and version in the readable output so they can be copied", async () => {
    const field = {
      key: "units__integer",
      name: "units",
      type: "integer",
      label: "Units",
      required: false,
      default: null,
      settings: {},
      archived: false,
      updatedAt: 1_765_540_800_123,
    };
    const table = {
      key: "orders",
      label: "Orders",
      archived: false,
      updatedAt: 1_765_540_800_456,
      fields: [field],
    };
    const h = harness({
      env: signedIn,
      tty: true,
      answers: {
        "GET /v1/databases/dbs_1/tables": { body: { tables: [table] } },
        "GET /v1/databases/dbs_1/tables/orders": { body: { table } },
        "GET /v1/databases/dbs_1/tables/orders/fields": { body: { fields: [field] } },
        "GET /v1/databases/dbs_1/tables/orders/fields/units__integer": { body: { field } },
        "GET /v1/databases/dbs_1/tables/orders/rows/rec_1": {
          body: {
            row: { id: "rec_1", version: 7, archivedAt: null, data: { units__integer: 14 } },
          },
        },
      },
    });
    const text = async (...argv: string[]) => {
      const before = h.out().length;
      expect(await run(["databases", ...argv], h.io)).toBe(0);
      return h.out().slice(before);
    };
    expect(await text("tables", "list", "dbs_1")).toMatch(/UPDATED-AT[\s\S]*1765540800456/);
    expect(await text("tables", "get", "dbs_1", "orders")).toContain("Updated-at 1765540800456");
    expect(await text("fields", "list", "dbs_1", "orders")).toMatch(
      /UPDATED-AT[\s\S]*1765540800123/,
    );
    expect(await text("fields", "get", "dbs_1", "orders", "units__integer")).toContain(
      "Updated-at 1765540800123",
    );
    expect(await text("rows", "get", "dbs_1", "orders", "rec_1")).toContain("(version 7");
  });
});

describe("mcp config", () => {
  it("prints connection snippets with a placeholder, never the saved key unless asked", async () => {
    const h = harness({ env: signedIn });
    expect(await run(["mcp", "config"], h.io)).toBe(0);
    const out = JSON.parse(h.out());
    expect(out["claude-code"]).toBe(
      'claude mcp add --transport http agenticid https://app.agenticid.cloud/mcp --header "Authorization: Bearer <your AgenticID key>"',
    );
    expect(out.openbot.url).toBe("https://app.agenticid.cloud/mcp");
    expect(h.out()).not.toContain(KEY);
    const withKey = harness({ env: signedIn });
    await run(["mcp", "config", "--format", "json", "--with-key"], withKey.io);
    expect(JSON.parse(withKey.out()).json.mcpServers.agenticid.headers.Authorization).toBe(
      `Bearer ${KEY}`,
    );
    expect(await run(["mcp", "config", "--format", "xml"], harness().io)).toBe(1);
  });
});

describe("times in tables", () => {
  it("shows hours and minutes, with or without milliseconds", () => {
    expect(when("2026-12-09T12:14:33.000Z")).toBe("2026-12-09 12:14Z");
    expect(when("2026-12-09T12:14:33Z")).toBe("2026-12-09 12:14Z");
  });
});

describe("console sections", () => {
  it("never substitutes an agent key for a member session", async () => {
    const h = harness({ env: signedIn });
    expect(await run(["console", "read", "keys"], h.io)).toBe(2);
    expect(h.seen).toHaveLength(0);
  });
  it("maps section, filters, pagination and denial to the member API", async () => {
    const h = harness({
      env: { AGENTICID_SESSION_TOKEN: "test-session" },
      answers: {
        "GET /api/console": {
          status: 403,
          body: { error: { code: "forbidden", message: "Section unavailable" } },
        },
      },
    });
    expect(await run(["console", "read", "keys", "--slug", "test", "--offset", "25"], h.io)).toBe(
      3,
    );
    expect(h.seen[0]).toMatchObject({
      path: "/api/console?offset=25&slug=test",
      headers: { "x-console-part": "keys", authorization: "Bearer test-session" },
    });
    expect(h.err()).not.toContain("test-session");
  });
});

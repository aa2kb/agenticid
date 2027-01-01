/**
 * Saved sign-ins in ~/.agenticid/config.yaml: `login`, `logout` and `config list|use|import`.
 * Each workspace holds the workspace's main key and one key per agent ID.
 */
import { configPath, DEFAULT_API_URL, mask, readConfig, writeConfig } from "./config";
import type { Config, Workspace } from "./config";
import { bool, show, str } from "./helpers";
import type { Json } from "./helpers";
import { table } from "./render";
import { CliError, EXIT } from "./types";
import type { Command, Context } from "./types";

const usage = (message: string) => new CliError("usage", message, EXIT.usage);
const MAIN = {
  name: "main",
  type: "boolean" as const,
  description: "The workspace's main (admin) key instead of an agent key",
};

/** The agent the person named on purpose: --agent, AGENTICID_AGENT or the current .agenticid. Never a default. */
const namedAgent = (c: Context) => str(c, "agent")?.trim() || c.chosenAgent || undefined;

const workspaceOf = (config: Config, name: string): Workspace => (config.workspaces[name] ??= {});

const describe = (c: Context) =>
  c.keySource === "agent"
    ? `agent ${c.agent}`
    : c.keySource === "main"
      ? "main key"
      : c.keySource === "env"
        ? "AGENTICID_API_KEY"
        : "not signed in";

export const sourceLabel = describe;

export const configCommands: Command[] = [
  {
    path: ["login"],
    summary: "Save an agent's key, or the workspace's main key, in ~/.agenticid/config.yaml",
    example:
      "agenticid login --workspace acme --agent ag_0123456789abcdef   (or: agenticid login --workspace acme --main)",
    positionals: [],
    flags: [
      {
        name: "key",
        type: "string",
        description: "The key (otherwise AGENTICID_API_KEY or a hidden prompt)",
      },
      MAIN,
    ],
    run: async (c) => {
      let key = str(c, "key") ?? c.io.env.AGENTICID_API_KEY;
      if (!key) key = (await c.io.secret("AgenticID key: ")) ?? (await c.io.stdin()).trim();
      key = key?.trim();
      if (!key) throw usage("No key given. Create one on the agent's page in the console");
      const wanted = namedAgent(c);
      const main = bool(c, "main");
      if (main && wanted) throw usage("Use --main or --agent, not both");
      const me = (await c.call("GET", "/v1/me", undefined, key)) as Json;
      const id: string = me.agent.id;
      if (!main && wanted && wanted !== id) {
        throw new CliError(
          "wrong_agent",
          `This key belongs to agent ${id}, not ${wanted}`,
          EXIT.usage,
        );
      }
      const config = await readConfig(c.io);
      const p = workspaceOf(config, c.workspace);
      if (c.apiUrl === DEFAULT_API_URL) {
        delete p.api_url;
      } else {
        p.api_url = c.apiUrl;
      }
      if (main) {
        p.main_key = key;
      } else {
        p.agents = {
          ...p.agents,
          [id]: { api_key: key, ...(me.agent.displayName ? { name: me.agent.displayName } : {}) },
        };
        if (!p.default_agent && !p.main_key) p.default_agent = id;
      }
      config.default_workspace ??= c.workspace;
      await writeConfig(c.io, config);
      const admin = me.agent.role === "admin";
      const as = main ? "main key" : `agent ${id}`;
      show(
        c,
        {
          workspace: c.workspace,
          saved: main ? "main" : "agent",
          agent: me.agent,
          scopes: me.scopes,
          ...(main && !admin ? { warning: "This key's agent is not an Admin" } : {}),
        },
        () =>
          `Signed in as ${me.agent.displayName} <${me.agent.address}> (workspace ${c.workspace}, ${as})\n${main && !admin ? "Note: this key's agent is not an Admin, so admin commands will be refused\n" : ""}`,
      );
    },
  },
  {
    path: ["logout"],
    summary: "Forget saved keys: one agent's, the main key, a whole workspace or everything",
    example:
      "agenticid logout --workspace acme --agent ag_0123456789abcdef   (or: --main, or no flag for the whole workspace, or --all)",
    positionals: [],
    flags: [{ name: "all", type: "boolean", description: "Forget every workspace" }, MAIN],
    run: async (c) => {
      const config = await readConfig(c.io);
      const agent = namedAgent(c);
      const p = config.workspaces[c.workspace];
      let had: string[] = [];
      if (bool(c, "all")) {
        had = Object.keys(config.workspaces);
        config.workspaces = {};
        delete config.default_workspace;
      } else if (bool(c, "main")) {
        if (p?.main_key) had = [`${c.workspace} main key`];
        if (p) delete p.main_key;
      } else if (agent) {
        if (p?.agents?.[agent]) had = [`${c.workspace} agent ${agent}`];
        if (p?.agents) delete p.agents[agent];
        if (p?.default_agent === agent) delete p.default_agent;
      } else {
        if (p) had = [c.workspace];
        delete config.workspaces[c.workspace];
        if (config.default_workspace === c.workspace) delete config.default_workspace;
      }
      await writeConfig(c.io, config);
      show(c, { loggedOut: had }, () =>
        had.length > 0 ? `Signed out of ${had.join(", ")}\n` : "Nothing was saved\n",
      );
    },
  },
  {
    path: ["config", "list"],
    summary: "Show saved workspaces, main keys and agent keys (keys masked)",
    example: "agenticid config list",
    positionals: [],
    flags: [],
    run: async (c) => {
      const config = await readConfig(c.io);
      const workspaces = Object.entries(config.workspaces).map(([name, p]) => ({
        name,
        default: name === (config.default_workspace ?? "default"),
        apiUrl: p.api_url ?? DEFAULT_API_URL,
        mainKey: mask(p.main_key) ?? null,
        defaultAgent: p.default_agent ?? null,
        agents: Object.entries(p.agents ?? {}).map(([id, a]) => ({
          id,
          name: a.name ?? null,
          key: mask(a.api_key),
        })),
      }));
      const rows = workspaces.flatMap((p) => [
        ...(p.mainKey
          ? [[`${p.name}${p.default ? " *" : ""}`, "main", "", p.mainKey, p.apiUrl]]
          : []),
        ...p.agents.map((a) => [
          `${p.name}${p.default ? " *" : ""}`,
          a.id === p.defaultAgent ? `${a.id} *` : a.id,
          a.name ?? "",
          a.key ?? "",
          p.apiUrl,
        ]),
      ]);
      show(
        c,
        { file: configPath(c.io), defaultWorkspace: config.default_workspace ?? null, workspaces },
        () =>
          `${configPath(c.io)}\n${rows.length > 0 ? table(rows, ["WORKSPACE", "AGENT", "NAME", "KEY", "API"]) : "No saved keys. Run agenticid login\n"}${rows.length > 0 ? "* default\n" : ""}`,
      );
    },
  },
  {
    path: ["config", "use"],
    summary: "Set the default workspace, and its default agent (--agent) or the main key (--main)",
    example: "agenticid config use --workspace acme --agent ag_0123456789abcdef",
    positionals: [],
    flags: [MAIN],
    run: async (c) => {
      const config = await readConfig(c.io);
      const p = config.workspaces[c.workspace];
      if (!p) {
        throw new CliError(
          "missing_workspace",
          `No saved workspace ${c.workspace}. Run agenticid login --workspace ${c.workspace}`,
          EXIT.signIn,
        );
      }
      const agent = str(c, "agent")?.trim();
      if (agent && bool(c, "main")) throw usage("Use --main or --agent, not both");
      if (agent) {
        if (!p.agents?.[agent]) {
          throw new CliError(
            "missing_agent",
            `No saved key for agent ${agent} in workspace ${c.workspace}`,
            EXIT.signIn,
          );
        }
        p.default_agent = agent;
      }
      if (bool(c, "main")) {
        if (!p.main_key) {
          throw new CliError(
            "missing_main",
            `No main key in workspace ${c.workspace}. Run agenticid login --workspace ${c.workspace} --main`,
            EXIT.signIn,
          );
        }
        delete p.default_agent;
      }
      config.default_workspace = c.workspace;
      await writeConfig(c.io, config);
      const using = p.default_agent
        ? `agent ${p.default_agent}`
        : p.main_key
          ? "main key"
          : "no key yet";
      show(
        c,
        { defaultWorkspace: c.workspace, defaultAgent: p.default_agent ?? null },
        () => `Default workspace ${c.workspace} (${using})\n`,
      );
    },
  },
  {
    path: ["config", "import"],
    summary:
      "Copy sign-ins saved by older versions (~/.config/agenticid/config.json) into config.yaml, under their agent IDs",
    example: "agenticid config import --workspace acme",
    positionals: [],
    flags: [],
    run: async (c) => {
      const from = c.io.legacyConfigFile;
      let legacy: Record<string, { key?: unknown; apiUrl?: unknown }> = {};
      try {
        const parsed = JSON.parse(new TextDecoder().decode(await c.io.readFile(from ?? "")));
        if (parsed?.profiles && typeof parsed.profiles === "object") legacy = parsed.profiles;
      } catch {
        // nothing to import
      }
      const config = await readConfig(c.io);
      const imported: { from: string; workspace: string; agent: string }[] = [];
      const skipped: { from: string; reason: string }[] = [];
      for (const [name, old] of Object.entries(legacy)) {
        const key = typeof old?.key === "string" ? old.key.trim() : "";
        if (!key) continue;
        const apiUrl =
          typeof old.apiUrl === "string" ? old.apiUrl.replace(/\/+$/, "") : DEFAULT_API_URL;
        // Same server as the chosen workspace: into it. Another server: a workspace of the old name.
        const target =
          apiUrl === (config.workspaces[c.workspace]?.api_url ?? c.apiUrl) ? c.workspace : name;
        let me: Json;
        try {
          const response = await c.io.fetch(`${apiUrl}/v1/me`, {
            headers: { authorization: `Bearer ${key}`, accept: "application/json" },
            signal: AbortSignal.timeout(30_000),
          });
          if (!response.ok) {
            skipped.push({
              from: name,
              reason:
                response.status === 401
                  ? "the key no longer works"
                  : `the API answered ${response.status}`,
            });
            continue;
          }
          me = await response.json();
        } catch {
          skipped.push({ from: name, reason: `cannot reach ${apiUrl}` });
          continue;
        }
        const p = workspaceOf(config, target);
        if (apiUrl !== DEFAULT_API_URL) p.api_url = apiUrl;
        const id: string = me.agent.id;
        if (!p.agents?.[id]) {
          p.agents = {
            ...p.agents,
            [id]: { api_key: key, ...(me.agent.displayName ? { name: me.agent.displayName } : {}) },
          };
        }
        if (name === "default" && !p.default_agent && !p.main_key) p.default_agent = id;
        imported.push({ from: name, workspace: target, agent: id });
      }
      if (imported.length > 0) {
        config.default_workspace ??= c.workspace;
        await writeConfig(c.io, config);
      }
      show(
        c,
        { imported, skipped, file: configPath(c.io) },
        () =>
          `${[
            ...imported.map(
              (i) => `Imported ${i.from} as workspace ${i.workspace}, agent ${i.agent}`,
            ),
            ...skipped.map((s) => `Skipped ${s.from}: ${s.reason}`),
            imported.length > 0 || skipped.length > 0
              ? `The old file is unchanged. Saved to ${configPath(c.io)}`
              : "No older sign-ins to import",
          ].join("\n")}\n`,
      );
    },
  },
];

/** `agenticid`: the command line for an agent's own mail. `run` is the whole program; bin.ts connects it to the real terminal. */
import { parseArgs, globalFlags } from "./args";
import { canTarget, commands, commandTree } from "./commands";
import { DEFAULT_API_URL, DEFAULT_WORKSPACE, folderSelection, readConfig } from "./config";
import { CliError, EXIT } from "./types";
import type { Command, Context, Io } from "./types";

export const VERSION = "1.0.1";

const FOOTER = `Output is JSON when piped or with --json. Errors are JSON on stderr: {"error":{"code","message"}}.
Exit codes: 0 ok, 1 usage, 2 sign-in needed, 3 the API refused, 4 network.
Sign in once with \`agenticid login --workspace <workspace> --agent <agent-id>\` (keys live in ~/.agenticid/config.yaml), or set AGENTICID_API_KEY. Machine-readable help: \`agenticid commands\`.`;

const groups = [
  "console",
  "config",
  "mail",
  "agents",
  "keys",
  "mcp",
  "teams",
  "drive",
  "databases",
  "repos",
];

function flagLine(name: string, type: string, description: string, short?: string) {
  const left = `${short ? `-${short}, ` : "    "}--${name}${type === "boolean" ? "" : type === "list" ? " <a,b>" : type === "repeat" ? " <text>…" : type === "number" ? " <n>" : " <text>"}`;
  return `  ${left.padEnd(30)}${description}`;
}

export function topHelp() {
  const width = Math.max(...commands.map((c) => c.path.join(" ").length));
  const lines = commands.map((c) => `  ${c.path.join(" ").padEnd(width + 2)}${c.summary}`);
  return `agenticid ${VERSION}: email for AI agents

Usage: agenticid <command> [arguments] [flags]

Commands:
${lines.join("\n")}

Run \`agenticid help <command>\` for the flags and an example.

${FOOTER}
`;
}

export function commandHelp(cmd: Command) {
  const args = cmd.positionals.map((p) => (p.required ? `<${p.name}>` : `[${p.name}]`)).join(" ");
  const flags = [...cmd.flags, ...globalFlags(cmd.flags)];
  const argLines = cmd.positionals.map((p) => `  ${`<${p.name}>`.padEnd(30)}${p.description}`);
  return `agenticid ${cmd.path.join(" ")}: ${cmd.summary}

Usage: agenticid ${cmd.path.join(" ")}${args ? ` ${args}` : ""} [flags]
${argLines.length > 0 ? `\nArguments:\n${argLines.join("\n")}\n` : ""}
Flags:
${flags.map((f) => flagLine(f.name, f.type, f.description, f.short)).join("\n")}

Example:
  ${cmd.example.split("\n").join("\n  ")}
`;
}

function groupHelp(group: string) {
  const members = commands.filter((c) => c.path[0] === group);
  const width = Math.max(...members.map((c) => c.path.join(" ").length));
  return `agenticid ${group}

${members.map((c) => `  ${c.path.join(" ").padEnd(width + 2)}${c.summary}`).join("\n")}

Run \`agenticid help ${group} <command>\` for details.
`;
}

const findCommand = (words: string[]): { cmd?: Command; rest: string[] } => {
  for (const len of [3, 2, 1]) {
    const cmd = commands.find(
      (c) => c.path.length === len && c.path.every((w, i) => w === words[i]),
    );
    if (cmd) return { cmd, rest: words.slice(len) };
  }
  return { rest: words };
};

function isLocal(url: URL) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

function stripSlash(url: string) {
  return url.replace(/\/+$/, "");
}

/** Runs one command line and returns the exit code. Never throws. */
export async function run(argv: string[], io: Io): Promise<number> {
  const emit = (error: { code: string; message: string }) =>
    io.err(`${JSON.stringify({ error })}\n`);
  try {
    const wantsHelp = argv.includes("--help") || argv.includes("-h");
    const words = (argv[0] === "help" ? argv.slice(1) : argv).filter(
      (w) => w !== "--help" && w !== "-h",
    );

    if (words.length === 0) {
      io.out(topHelp());
      return EXIT.ok;
    }
    const { cmd, rest } = findCommand(words);
    if (!cmd) {
      const group = words[0]!;
      if (groups.includes(group) && (words.length === 1 || wantsHelp)) {
        io.out(groupHelp(group));
        return EXIT.ok;
      }
      throw new CliError(
        "usage",
        `Unknown command "${words
          .filter((w) => !w.startsWith("-"))
          .slice(0, 2)
          .join(" ")}". Run \`agenticid help\``,
        EXIT.usage,
      );
    }
    if (argv[0] === "help" || wantsHelp) {
      io.out(commandHelp(cmd));
      return EXIT.ok;
    }

    const parsed = parseArgs(rest, [...cmd.flags, ...globalFlags(cmd.flags)]);
    const required = cmd.positionals.filter((p) => p.required).length;
    if (parsed.positionals.length < required) {
      const missing = cmd.positionals[parsed.positionals.length]!;
      throw new CliError(
        "usage",
        `Missing <${missing.name}>. Run \`agenticid help ${cmd.path.join(" ")}\``,
        EXIT.usage,
      );
    }
    if (parsed.positionals.length > cmd.positionals.length) {
      throw new CliError(
        "usage",
        `Unexpected argument "${parsed.positionals[cmd.positionals.length]}"`,
        EXIT.usage,
      );
    }

    const config = await readConfig(io);
    const envKey = io.env.AGENTICID_API_KEY?.trim();
    const blank = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
    // A command with its own --agent or --workspace (a read for another agent, sharing with the whole workspace) keeps that meaning.
    const own = (name: string) => cmd.flags.some((f) => f.name === name);
    const targetGiven = own("agent") && blank(parsed.flags.agent) !== undefined;
    const explicitWorkspace =
      (own("workspace") ? undefined : blank(parsed.flags.workspace)) ??
      blank(parsed.flags.profile) ??
      blank(io.env.AGENTICID_WORKSPACE) ??
      blank(io.env.AGENTICID_PROFILE);
    const explicitAgent =
      (own("agent") ? undefined : blank(parsed.flags.agent)) ?? blank(io.env.AGENTICID_AGENT);
    // login never takes its destination or server from an untrusted working directory. An explicit choice skips the folder.
    const select =
      !envKey &&
      (cmd.auth || cmd.path[0] === "mcp" || (cmd.path[0] === "logout" && !parsed.flags.all));
    const folder =
      select && !explicitWorkspace && !explicitAgent ? await folderSelection(io) : undefined;
    const workspace =
      explicitWorkspace ?? folder?.workspace ?? config.default_workspace ?? DEFAULT_WORKSPACE;
    const saved = config.workspaces[workspace];
    if (folder?.workspace && !saved) {
      throw new CliError(
        "missing_workspace",
        "No saved workspace for .agenticid. Run agenticid login --workspace <name>",
        EXIT.signIn,
      );
    }
    const pickedAgent = explicitAgent ?? folder?.agent;
    const agentKey = (id: string | undefined) => (id ? saved?.agents?.[id]?.api_key : undefined);

    let key: string | null = null;
    let keySource: Context["keySource"] = null;
    let agent: string | null = null;
    if (envKey) {
      [key, keySource] = [envKey, "env"];
    } else if (targetGiven && saved?.main_key) {
      [key, keySource] = [saved.main_key, "main"];
    } else if (pickedAgent) {
      // An agent picked on purpose never falls back to another key.
      if (!agentKey(pickedAgent) && cmd.auth) {
        throw new CliError(
          "missing_agent",
          `No saved key for agent ${pickedAgent} in workspace ${workspace}. Run agenticid login --workspace ${workspace} --agent ${pickedAgent}`,
          EXIT.signIn,
        );
      }
      [key, keySource, agent] = [
        agentKey(pickedAgent) ?? null,
        agentKey(pickedAgent) ? "agent" : null,
        pickedAgent,
      ];
    } else if (agentKey(saved?.default_agent)) {
      [key, keySource, agent] = [agentKey(saved?.default_agent)!, "agent", saved!.default_agent!];
    } else if (saved?.main_key) {
      [key, keySource] = [saved.main_key, "main"];
    }
    const apiUrl = stripSlash(
      (parsed.flags["api-url"] as string | undefined) ??
        io.env.AGENTICID_API_URL ??
        saved?.api_url ??
        DEFAULT_API_URL,
    );
    let url: URL;
    try {
      url = new URL(apiUrl);
    } catch {
      throw new CliError("usage", `"${apiUrl}" is not a web address`, EXIT.usage);
    }
    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLocal(url))) {
      throw new CliError(
        "usage",
        "The API address must start with https:// (a key is never sent unencrypted)",
        EXIT.usage,
      );
    }

    const fail = (code: string, message: string, exit: number): never => {
      throw new CliError(code, message, exit);
    };

    const call: Context["call"] = async (method, path, body, keyOverride, raw, extra) => {
      const useKey = extra?.anonymous ? null : (keyOverride ?? key);
      if (!useKey && !extra?.anonymous) {
        fail(
          "not_signed_in",
          "Not signed in. Run `agenticid login --workspace <workspace> --agent <agent-id>` (or `--main`), or set AGENTICID_API_KEY",
          EXIT.signIn,
        );
      }
      const target = parsed.flags.agent;
      if (
        canTarget(cmd.path) &&
        method === "GET" &&
        typeof target === "string" &&
        !path.startsWith("/v1/agents")
      ) {
        path += `${path.includes("?") ? "&" : "?"}agent=${encodeURIComponent(target)}`;
      }
      let response: Response;
      try {
        response = await io.fetch(`${apiUrl}${path}`, {
          method,
          headers: {
            ...(useKey ? { authorization: `Bearer ${useKey}` } : {}),
            "user-agent": `agenticid-cli/${VERSION}`,
            accept: raw ? "*/*" : "application/json",
            ...(body === undefined ? {} : { "content-type": "application/json" }),
            ...(extra?.bytes ? { "content-type": "application/octet-stream" } : {}),
            ...extra?.headers,
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          ...(extra?.bytes ? { body: extra.bytes as BodyInit } : {}),
          signal: AbortSignal.timeout(30_000),
        });
      } catch (error) {
        const timeout =
          error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
        throw new CliError(
          "network",
          timeout ? `No answer from ${apiUrl} within 30 seconds` : `Cannot reach ${apiUrl}`,
          EXIT.network,
        );
      }
      if (!response.ok) {
        let cooldown: CliError["cooldown"];
        let error = {
          code: `http_${response.status}`,
          message: `The API answered ${response.status}`,
        };
        try {
          const parsedBody = (await response.json()) as {
            error?: { code?: string; message?: string };
            nextAllowedAt?: string;
            serverTime?: string;
          };
          if (response.status === 429 && parsedBody.nextAllowedAt && parsedBody.serverTime) {
            cooldown = {
              nextAllowedAt: parsedBody.nextAllowedAt,
              serverTime: parsedBody.serverTime,
              retryAfter: Number(response.headers.get("retry-after")),
            };
          }
          if (parsedBody.error?.code && parsedBody.error.message) {
            error = { code: parsedBody.error.code, message: parsedBody.error.message };
          }
        } catch {
          // keep the generic error
        }
        throw new CliError(
          error.code,
          error.message,
          response.status === 401 ? EXIT.signIn : EXIT.refused,
          cooldown,
        );
      }
      if (raw) return new Uint8Array(await response.arrayBuffer());
      return response.json();
    };

    const ctx: Context = {
      io,
      parsed,
      json: parsed.flags.json === true || !io.tty,
      workspace,
      agent,
      chosenAgent: pickedAgent ?? null,
      apiUrl,
      key,
      keySource,
      version: VERSION,
      call,
      fail,
    };
    if (cmd.auth && !key) {
      fail(
        "not_signed_in",
        "Not signed in. Run `agenticid login --workspace <workspace> --agent <agent-id>` (or `--main`), or set AGENTICID_API_KEY",
        EXIT.signIn,
      );
    }
    await cmd.run(ctx);
    return EXIT.ok;
  } catch (error) {
    if (error instanceof CliError) {
      if (error.cooldown) {
        io.err(
          JSON.stringify({
            error: { code: error.code, message: error.message },
            ...error.cooldown,
          }) + "\n",
        );
      } else emit({ code: error.code, message: error.message });
      return error.exit;
    }
    emit({
      code: "internal",
      message: error instanceof Error ? error.message : "Something went wrong",
    });
    return EXIT.usage;
  }
}

export { commandTree };

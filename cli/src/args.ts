import { CliError, EXIT } from "./types";
import type { Flag, Parsed } from "./types";

/** The flags every command takes. */
export const GLOBAL_FLAGS: Flag[] = [
  { name: "json", type: "boolean", description: "Print JSON (the default when output is piped)" },
  {
    name: "workspace",
    type: "string",
    description:
      "Which workspace in ~/.agenticid/config.yaml (overrides AGENTICID_WORKSPACE, current .agenticid and default_workspace)",
  },
  {
    name: "agent",
    type: "string",
    description:
      "Act as this agent ID, with its saved key (overrides AGENTICID_AGENT, current .agenticid and default_agent; without one, the workspace's main key)",
  },
  {
    name: "profile",
    type: "string",
    description:
      "Same as --workspace (its older name); use it on commands with their own --workspace",
  },
  {
    name: "api-url",
    type: "string",
    description: "API address (default: https://app.agenticid.cloud, or AGENTICID_API_URL)",
  },
  { name: "help", type: "boolean", short: "h", description: "Show help for this command" },
];

/** The global flags for one command: a command's own flag of the same name (like a target --agent) wins. */
export const globalFlags = (own: Flag[]) =>
  GLOBAL_FLAGS.filter((g) => !own.some((f) => f.name === g.name));

const usage = (message: string) => new CliError("usage", message, EXIT.usage);

/**
 * Reads `--flag value`, `--flag=value`, `--no-flag`, `-h` and bare words. `--` ends the flags. A short flag is one letter
 * (`-h`), so a longer word with one dash is a value: an RSVP token can start with `-` (it is random, URL-safe text).
 */
export function parseArgs(args: string[], flags: Flag[]): Parsed {
  const known = new Map(flags.map((f) => [f.name, f]));
  const shorts = new Map(flags.filter((f) => f.short).map((f) => [f.short!, f]));
  const parsed: Parsed = { positionals: [], flags: {} };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--") {
      parsed.positionals.push(...args.slice(i + 1));
      break;
    }
    let flag: Flag | undefined;
    let inline: string | undefined;
    let negated = false;
    if (arg.startsWith("--")) {
      const [rawName, ...rest] = arg.slice(2).split("=");
      let name = rawName!;
      if (rest.length > 0) inline = rest.join("=");
      if (
        !known.has(name) &&
        name.startsWith("no-") &&
        known.get(name.slice(3))?.type === "boolean"
      ) {
        name = name.slice(3);
        negated = true;
      }
      flag = known.get(name);
      if (!flag) throw usage(`Unknown flag --${rawName}`);
    } else if (arg.length === 2 && arg.startsWith("-") && !/^-\d/.test(arg)) {
      flag = shorts.get(arg.slice(1));
      if (!flag) throw usage(`Unknown flag ${arg}`);
    } else {
      parsed.positionals.push(arg);
      continue;
    }
    if (flag.type === "boolean") {
      if (inline !== undefined && !["true", "false"].includes(inline)) {
        throw usage(`--${flag.name} takes no value`);
      }
      parsed.flags[flag.name] = negated ? false : inline !== "false";
      continue;
    }
    const value = inline ?? args[++i];
    if (value === undefined || (inline === undefined && value.startsWith("--"))) {
      throw usage(`--${flag.name} needs a value`);
    }
    if (flag.type === "number") {
      const n = Number(value);
      if (!Number.isFinite(n) || !Number.isInteger(n)) {
        throw usage(`--${flag.name} must be a whole number`);
      }
      parsed.flags[flag.name] = n;
    } else if (flag.type === "list") {
      const list = (parsed.flags[flag.name] as string[] | undefined) ?? [];
      parsed.flags[flag.name] = [
        ...list,
        ...value
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      ];
    } else if (flag.type === "repeat") {
      parsed.flags[flag.name] = [
        ...((parsed.flags[flag.name] as string[] | undefined) ?? []),
        value,
      ];
    } else {
      parsed.flags[flag.name] = value;
    }
  }
  return parsed;
}

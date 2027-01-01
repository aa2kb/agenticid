/** What the CLI needs from its surroundings. The real ones come from main.ts, tests pass stubs. */
export type Io = {
  env: Record<string, string | undefined>;
  /** True when standard output is a terminal: tables for people, JSON otherwise. */
  tty: boolean;
  stdin: () => Promise<string>;
  /** Reads one line without showing it (a key). Null when there is no terminal to ask. */
  secret: (label: string) => Promise<string | null>;
  out: (text: string) => void;
  bytes: (data: Uint8Array) => void;
  err: (text: string) => void;
  fetch: typeof fetch;
  /** The folder of config.yaml: ~/.agenticid (or AGENTICID_HOME). */
  configDir: string;
  /** Where older versions kept sign-ins (~/.config/agenticid/config.json), for `agenticid config import`. */
  legacyConfigFile?: string;
  folderFile?: () => Promise<Uint8Array | undefined>;
  readFile: (path: string) => Promise<Uint8Array>;
  writeFile: (path: string, data: Uint8Array) => Promise<void>;
};

/** `list` is repeatable and split at commas; `repeat` is repeatable and keeps commas (filters, `key=value` pairs). */
export type Flag = {
  name: string;
  type: "string" | "boolean" | "list" | "number" | "repeat";
  description: string;
  short?: string;
};
export type Positional = { name: string; description: string; required?: boolean };

export type Parsed = {
  positionals: string[];
  flags: Record<string, string | boolean | string[] | number | undefined>;
};

export type Command = {
  path: string[];
  summary: string;
  example: string;
  positionals: Positional[];
  flags: Flag[];
  /** Needs a signed-in key (everything but login, help, version, commands and mcp config). */
  auth?: boolean;
  run: (ctx: Context) => Promise<void>;
};

export type Context = {
  io: Io;
  parsed: Parsed;
  json: boolean;
  /** The workspace in ~/.agenticid/config.yaml. */
  workspace: string;
  /** The agent ID whose saved key is in use; null for the main key or AGENTICID_API_KEY. */
  agent: string | null;
  /** The agent named on purpose (--agent, AGENTICID_AGENT or the current .agenticid), never a default. */
  chosenAgent: string | null;
  apiUrl: string;
  /** The key in use and where it came from, for commands that need one. */
  key: string | null;
  keySource: "env" | "agent" | "main" | null;
  version: string;
  /**
   * One API request. `key` overrides the saved key (login); `raw` returns bytes instead of JSON. `extra.bytes` sends
   * a file as the body (octet-stream); `extra.headers` adds request headers (a file's `Range`). `extra.anonymous` sends no key at all (a guest's private link is its own authorization).
   */
  call: (
    method: string,
    path: string,
    body?: unknown,
    key?: string,
    raw?: boolean,
    extra?: { bytes?: Uint8Array; headers?: Record<string, string>; anonymous?: boolean },
  ) => Promise<unknown>;
  fail: (code: string, message: string, exit: number) => never;
};

export type Cooldown = { nextAllowedAt: string; serverTime: string; retryAfter: number };

/** Thrown to stop with an exit code; main.ts prints the error JSON on stderr. */
export class CliError extends Error {
  readonly code: string;
  readonly exit: number;
  readonly cooldown: Cooldown | undefined;

  constructor(code: string, message: string, exit: number, cooldown?: Cooldown) {
    super(message);
    this.code = code;
    this.exit = exit;
    this.cooldown = cooldown;
  }
}

export const EXIT = { ok: 0, usage: 1, signIn: 2, refused: 3, network: 4 } as const;

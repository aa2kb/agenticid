/** A fake terminal and a fake API for the CLI tests. */
import { parse } from "yaml";

import type { Config } from "../../src/config/config";
import { isConfig } from "../../src/config/is-config";
import { runCommandLine } from "../../src/main";
import type { Io } from "../../src/types";
import { createFakeApi } from "./create-fake-api";
import type { Answers, Seen } from "./create-fake-api";
import { createFakeIo } from "./create-fake-io";
import type { Output } from "./create-fake-io";
import { splitCommand } from "./split-command";

/** What a test sets up: the environment, files, typed input and the API's answers. */
export type Options = {
  env?: Record<string, string>;
  tty?: boolean;
  files?: Record<string, string>;
  answers?: Answers;
  stdin?: string;
  secret?: string | null;
};

type Terminal = Pick<Output, "files" | "bytes"> & {
  io: Io;
  /** Every request the API got. */
  seen: readonly Seen[];
  /** Runs one command line, as words or as text, and returns its exit code. */
  run: (command: string | readonly string[]) => Promise<number>;
  out: () => string;
  err: () => string;
  /** What was printed on standard output, as JSON. */
  json: () => unknown;
  /** The error that was printed on standard error. */
  error: () => unknown;
  /** The saved sign-ins. */
  config: () => Config;
  configText: () => string;
};

/** The place of the saved sign-ins in the fake terminal. */
export const CONFIG_FILE = "/cfg/config.yaml";

function readConfig(text: string): Config {
  const config: unknown = parse(text);
  if (!isConfig(config)) throw new Error(`Not a config file: ${text}`);
  return config;
}

/** Creates a terminal that keeps everything the CLI prints, saves and sends. */
export function createTerminal(options: Options = {}): Terminal {
  const files = new Map<string, Uint8Array>(
    Object.entries(options.files ?? {}).map(([path, text]) => [path, Buffer.from(text)]),
  );
  const output: Output = { files, out: [], err: [], bytes: [] };
  const { seen, fetch } = createFakeApi(options.answers ?? {});
  const io: Io = { ...createFakeIo(options, output), fetch };
  const out = (): string => output.out.join("");
  const err = (): string => output.err.join("");
  const configText = (): string => new TextDecoder().decode(files.get(CONFIG_FILE));
  return {
    io,
    seen,
    files,
    bytes: output.bytes,
    run: async (command) =>
      runCommandLine(typeof command === "string" ? splitCommand(command) : command, io),
    out,
    err,
    json: () => JSON.parse(out()) as unknown,
    error: () => (JSON.parse(err()) as { error?: unknown }).error,
    config: () => readConfig(configText()),
    configText,
  };
}

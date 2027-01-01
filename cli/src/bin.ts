/** The real terminal behind `run`: files, standard input, a hidden prompt. */
import { constants } from "node:fs";
import { open, chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";

import { run } from "./main";
import type { Io } from "./types";

async function readAll(stream: NodeJS.ReadableStream) {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Buffer));
  return Buffer.concat(chunks).toString("utf8");
}

/** Reads a line while hiding what is typed. Null when there is no terminal. */
function secret(label: string): Promise<string | null> {
  if (!process.stdin.isTTY) return Promise.resolve(null);
  return new Promise((resolve) => {
    process.stderr.write(label);
    const rl = createInterface({ input: process.stdin, terminal: true });
    // Hide the typed characters: readline echoes through output.write, so swallow it after the prompt.
    const out = rl as unknown as {
      output: { write: (s: string) => boolean };
      _writeToOutput: (s: string) => void;
    };
    out._writeToOutput = () => {};
    rl.question("", (answer) => {
      rl.close();
      process.stderr.write("\n");
      resolve(answer);
    });
  });
}

// One file for every workspace and agent, like ~/.aws. AGENTICID_HOME moves it (tests, CI).
const configDir = process.env.AGENTICID_HOME || join(homedir(), ".agenticid");
const legacyConfigFile = join(
  process.env.XDG_CONFIG_HOME || join(homedir(), ".config"),
  "agenticid",
  "config.json",
);

const io: Io = {
  env: process.env,
  tty: Boolean(process.stdout.isTTY),
  stdin: () => readAll(process.stdin),
  secret,
  out: (text) => void process.stdout.write(text),
  bytes: (data) => void process.stdout.write(data),
  err: (text) => void process.stderr.write(text),
  fetch,
  configDir,
  legacyConfigFile,
  async folderFile() {
    const handle = await open(
      ".agenticid",
      constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
    ).catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return undefined;
    });
    if (!handle) return;
    try {
      const stat = await handle.stat();
      // In the home folder, .agenticid is the config folder itself, not a folder selection.
      if (stat.isDirectory()) return;
      if (!stat.isFile() || stat.size > 4096) throw new Error();
      return await handle.readFile();
    } finally {
      await handle.close();
    }
  },
  readFile: async (path) => new Uint8Array(await readFile(path)),
  writeFile: async (path, data) => {
    // Sign-in files are for their owner only; anything else gets the default mode.
    const private_ = path.startsWith(configDir);
    await mkdir(dirname(path), { recursive: true, ...(private_ ? { mode: 0o700 } : {}) });
    await writeFile(path, data, private_ ? { mode: 0o600 } : {});
    if (private_) {
      await chmod(path, 0o600);
      await chmod(dirname(path), 0o700);
    }
  },
};

process.exitCode = await run(process.argv.slice(2), io);

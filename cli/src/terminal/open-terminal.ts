import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { text } from "node:stream/consumers";

import type { Io } from "../types";
import { askSecret } from "./ask-secret";
import { readFolderFile } from "./read-folder-file";
import { writePrivateFile } from "./write-private-file";

/** The folder a variable names, or a folder in the home folder when it is not set. */
function findFolder(given: string | undefined, name: string): string {
  return given === undefined || given === "" ? join(homedir(), name) : given;
}

async function writeUserFile(path: string, data: Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}

/** The real terminal behind the CLI: files, standard input and a hidden prompt. */
export function openTerminal({ env, stdin, stdout, stderr }: NodeJS.Process): Io {
  // One folder for every workspace and agent, like ~/.aws. AGENTICID_HOME moves it (tests, CI).
  const configDir = findFolder(env.AGENTICID_HOME, ".agenticid");
  return {
    env,
    tty: stdout.isTTY,
    stdin: async () => text(stdin),
    secret: askSecret,
    out: (line) => void stdout.write(line),
    bytes: (data) => void stdout.write(data),
    err: (line) => void stderr.write(line),
    fetch,
    configDir,
    legacyConfigFile: join(findFolder(env.XDG_CONFIG_HOME, ".config"), "agenticid", "config.json"),
    folderFile: readFolderFile,
    readFile: async (path) => new Uint8Array(await readFile(path)),
    writeFile: async (path, data) =>
      path.startsWith(configDir) ? writePrivateFile(path, data) : writeUserFile(path, data),
  };
}

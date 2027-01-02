import type { Io } from "../../src/types";
import type { Options } from "./create-terminal";

/** Everything a command printed or saved. */
export type Output = {
  files: Map<string, Uint8Array>;
  out: string[];
  err: string[];
  bytes: Uint8Array[];
};

/** The CLI's surroundings without a real terminal, disk or network. */
export function createFakeIo(options: Options, output: Output): Omit<Io, "fetch"> {
  const { env = {}, tty = false, stdin = "", secret = null } = options;
  return {
    env: { ...env },
    tty,
    stdin: async () => stdin,
    secret: async () => secret,
    out: (text) => void output.out.push(text),
    bytes: (data) => void output.bytes.push(data),
    err: (text) => void output.err.push(text),
    configDir: "/cfg",
    readFile: async (path) => {
      const file = output.files.get(path);
      if (!file) throw Object.assign(new Error("No such file"), { code: "ENOENT" });
      return file;
    },
    writeFile: async (path, data) => void output.files.set(path, data),
  };
}

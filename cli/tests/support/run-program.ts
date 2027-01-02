import { execFile } from "node:child_process";

type Options = { cwd: string; env: NodeJS.ProcessEnv };
type Result = { code: number; out: string; err: string };

/** Runs a Node program with these arguments and returns its exit code and everything it printed. */
export async function runProgram(words: readonly string[], options: Options): Promise<Result> {
  return new Promise((resolve, reject) => {
    const child = execFile(process.execPath, words, options, (_error, out, err) => {
      if (child.exitCode === null) reject(new Error(`The program was stopped: ${err}`));
      else resolve({ code: child.exitCode, out, err });
    });
  });
}

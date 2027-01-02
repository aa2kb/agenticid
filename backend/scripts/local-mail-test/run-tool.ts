import { execFile } from "node:child_process";

import { BACKEND_FOLDER } from "./backend-folder.ts";
import { findTool } from "./find-tool.ts";

const MAX_OUTPUT_BYTES = 67_108_864;

/** Runs a tool in the backend folder to its end, with everything it printed. */
export async function runTool(
  name: "vite" | "wrangler",
  args: readonly string[],
  env: NodeJS.ProcessEnv,
): Promise<{ isOk: boolean; output: string }> {
  const options = { cwd: BACKEND_FOLDER, env, maxBuffer: MAX_OUTPUT_BYTES };
  return new Promise((resolve) => {
    execFile(findTool(name), args, options, (error, stdout, stderr) => {
      resolve({ isOk: error === null, output: `${stdout}${stderr}` });
    });
  });
}

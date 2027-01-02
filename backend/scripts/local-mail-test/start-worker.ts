import { spawn } from "node:child_process";
import { once } from "node:events";

import { BACKEND_FOLDER } from "./backend-folder.ts";
import { findTool } from "./find-tool.ts";
import { WORKER_CONFIG } from "./worker-config.ts";

/** Runs the built Worker on this machine, with its storage in `state`. Returns how to stop it. */
export function startWorker(
  { state, port }: { state: string; port: string },
  env: NodeJS.ProcessEnv,
): () => Promise<void> {
  const args = ["dev", "-c", WORKER_CONFIG, "--local", "--persist-to", state];
  const address = ["--ip", "127.0.0.1", "--port", port];
  const server = spawn(findTool("wrangler"), [...args, ...address], {
    cwd: BACKEND_FOLDER,
    env,
    stdio: "ignore",
  });
  return async () => {
    if (server.exitCode !== null || server.signalCode !== null) return;
    const stopped = once(server, "exit");
    server.kill();
    await stopped;
  };
}

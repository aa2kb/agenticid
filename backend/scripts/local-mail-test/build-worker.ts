import { CheckFailureError } from "./check-failure-error.ts";
import { runTool } from "./run-tool.ts";

/** Builds the Worker. A failed build reports its log. */
export async function buildWorker(env: NodeJS.ProcessEnv): Promise<void> {
  const { isOk, output } = await runTool("vite", ["build"], env);
  if (!isOk) throw new CheckFailureError(output.trimEnd(), { isWorkerFailure: false });
}

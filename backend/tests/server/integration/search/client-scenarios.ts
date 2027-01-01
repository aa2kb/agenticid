import { request } from "../../../support/app";
import { searchOutput } from "../../../support/search-output";
import { api, seedWorld } from "../../../support/teams-world";
import type { Person } from "../../../support/teams-world";
import { upload } from "./upload";

async function mcp(who: Person, args: unknown): Promise<ReturnType<typeof searchOutput.mcpResult>> {
  const reply = await request("/mcp", {
    method: "POST",
    bearer: who.key,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "search", arguments: args },
    }),
    headers: { "content-type": "application/json" },
  });
  return searchOutput.mcpResult(await reply.json());
}
async function seeded(): Promise<{
  workspace: Awaited<ReturnType<typeof seedWorld>>;
  list: string;
  drive: string;
}> {
  const workspace = await seedWorld();
  const list = searchOutput.resourceId(
    await api(workspace.ann, "POST", "/v1/tasks/lists", { name: "Launch" }),
    "list",
  );
  for (let i = 0; i < 4; i++) {
    await api(workspace.ann, "POST", "/v1/tasks", { list, title: `Review budget ${i}` });
  }
  const drive = await searchOutput.privateDrive(workspace.ann);

  await upload(workspace.ann, drive, { name: "budget.txt", text: "The budget for the launch" });
  return { workspace, list, drive };
}
/** Compare client responses for the same agent, budget tasks and private text file. */
export const clientScenarios = { mcp, seeded } as const;

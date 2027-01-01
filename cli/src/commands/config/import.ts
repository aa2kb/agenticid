import { agentEntry } from "../../config/agent-entry";
import { DEFAULT_API_URL } from "../../config/config";
import type { Config, Workspace } from "../../config/config";
import { configPath } from "../../config/config-path";
import { openWorkspace } from "../../config/open-workspace";
import { readConfig } from "../../config/read-config";
import { readKeyOwner } from "../../config/read-key-owner";
import type { KeyOwner } from "../../config/read-key-owner";
import { writeConfig } from "../../config/write-config";
import { legacySignIns } from "../../legacy-sign-ins";
import { showAnswer } from "../../output/show-answer";
import type { Command, Context } from "../../types";

type Saved = { name: string; key: string; apiUrl: string };
type Imported = { from: string; workspace: string; agent: string };
type Skipped = { from: string; reason: string };

/** The workspace to save into: the chosen one when it is on the same server, else one with the old name. */
function chooseWorkspace(context: Context, config: Config, { name, apiUrl }: Saved): string {
  const { workspace } = context;
  return apiUrl === (config.workspaces[workspace]?.api_url ?? context.apiUrl) ? workspace : name;
}

function saveOld(
  workspace: Workspace,
  { name, key, apiUrl }: Saved,
  entry: [string, string],
): void {
  const [id, label] = entry;
  if (apiUrl !== DEFAULT_API_URL) workspace.api_url = apiUrl;
  const known = workspace.agents ?? {};
  workspace.agents = { ...known, [id]: known[id] ?? agentEntry(key, label) };
  const hasChoice = workspace.default_agent !== undefined || workspace.main_key !== undefined;
  if (name === "default" && !hasChoice) workspace.default_agent = id;
}

function importOne(
  context: Context,
  config: Config,
  [saved, owner]: readonly [Saved, KeyOwner],
): Imported | Skipped {
  const from = saved.name;
  if ("reason" in owner) return { from, reason: owner.reason };
  const workspace = chooseWorkspace(context, config, saved);
  saveOld(openWorkspace(config, workspace), saved, [owner.id, owner.name]);
  return { from, workspace, agent: owner.id };
}

function describeImport(file: string, imported: Imported[], skipped: Skipped[]): string {
  const lines = [
    ...imported.map(
      ({ from, workspace, agent }) => `Imported ${from} as workspace ${workspace}, agent ${agent}`,
    ),
    ...skipped.map(({ from, reason }) => `Skipped ${from}: ${reason}`),
  ];
  if (lines.length === 0) return "No older sign-ins to import\n";
  return `${lines.join("\n")}\nThe old file is unchanged. Saved to ${file}\n`;
}

/** `agenticid config import`. */
export const configImport: Command = {
  path: ["config", "import"],
  summary:
    "Copy sign-ins saved by older versions (~/.config/agenticid/config.json) into config.yaml, under their agent IDs",
  example: "agenticid config import --workspace acme",
  positionals: [],
  flags: [],
  run: async (context) => {
    const { io } = context;
    const config = await readConfig(io);
    const found = await legacySignIns(io);
    const owners = await Promise.all(
      found.map(async (saved) => [saved, await readKeyOwner(io, saved)] as const),
    );
    const results = owners.map((owner) => importOne(context, config, owner));
    const imported = results.flatMap((result) => ("agent" in result ? [result] : []));
    const skipped = results.flatMap((result) => ("reason" in result ? [result] : []));
    if (imported.length > 0) {
      config.default_workspace ??= context.workspace;
      await writeConfig(io, config);
    }
    const file = configPath(io);
    showAnswer(context, { imported, skipped, file }, () => describeImport(file, imported, skipped));
  },
};

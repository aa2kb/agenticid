/** Writes the pages into docs/content/docs/cli. Runs from the repo root, bundled by ../generate.ts. */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";

import { commands } from "../../../cli/src/commands";
import { describeGroup } from "./describe-group";
import { describeOverview } from "./describe-overview";
import { listGroups } from "./list-groups";

const folder = "docs/content/docs/cli";
const groups = listGroups();
const names = groups.map(({ name }) => name);
const meta = { title: "CLI reference", pages: ["index", ...names] };

rmSync(folder, { force: true, recursive: true });
mkdirSync(folder, { recursive: true });
writeFileSync(`${folder}/index.mdx`, describeOverview());
for (const { members, name } of groups) {
  writeFileSync(`${folder}/${name}.mdx`, describeGroup(name, members));
}
writeFileSync(`${folder}/meta.json`, `${JSON.stringify(meta, null, 2)}\n`);
console.log(
  `cli reference: ${commands.length} commands in ${names.length} pages (${names.join(", ")})`,
);

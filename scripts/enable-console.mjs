// Void discovers page loaders through a matching view. Self-hosted views are
// already compiled, so register an empty server shell for each data route.
import { globSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../backend", import.meta.url)));
const stub = "export default function ConsoleDataRoute() { return null; }\n";
for (const source of globSync([
  "pages/{agents,calendar,databases,drive,inbox,items,keys,org-chart,repositories,search,settings,tasks,webhooks}{.server.ts,/**/*.server.ts}",
  "pages/index.server.ts",
  "pages/demo/**/*.server.ts",
  "pages/rsvp/**/*.server.ts",
  "pages/sign-in.server.ts",
])) {
  const view = source.replace(/\.server\.ts$/, ".tsx");
  if (!existsSync(view)) writeFileSync(view, stub, { flag: "wx" });
  else if (readFileSync(view, "utf8") !== stub) throw new Error(`Existing page: ${view}`);
}

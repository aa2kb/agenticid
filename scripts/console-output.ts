/** Checks a compiled console before it is published: `node scripts/console-output.ts [folder]`. */
import { checkConsoleFolder } from "./console-files/check-console-folder.ts";

const count = checkConsoleFolder(process.argv[2] ?? "frontend");
console.log(
  `Verified ${count} compiled files. Zero maps, mapping directives or deployment settings.`,
);

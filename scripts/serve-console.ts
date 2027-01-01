/** Serves the compiled console on its own loopback address: `node scripts/serve-console.ts [folder]`. */
import { join, resolve } from "node:path";

import { createConsoleServer } from "./console-server/create-console-server.ts";
import { readSettings } from "./console-server/read-settings.ts";

const folder = process.argv[2] ?? join(import.meta.dirname, "../frontend");
const settings = readSettings(resolve(folder), process.env);
const mode = settings.isSample ? "sample mode" : "Clerk enabled";

createConsoleServer(settings).listen(settings.port, "127.0.0.1", () => {
  console.log("Console", settings.origin.origin, mode);
});

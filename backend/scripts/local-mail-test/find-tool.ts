import path from "node:path";

import { BACKEND_FOLDER } from "./backend-folder.ts";

/** The installed command-line tool with this name. */
export function findTool(name: "vite" | "wrangler"): string {
  return path.join(BACKEND_FOLDER, "node_modules/.bin", name);
}

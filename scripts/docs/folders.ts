import { join } from "node:path";

const root = join(import.meta.dirname, "../..");

/** The folders the docs build reads and writes. `output` is generated and ignored by Git. */
export const folders = {
  output: join(root, "backend/public/_sites"),
  root,
  site: join(root, "docs"),
} as const;

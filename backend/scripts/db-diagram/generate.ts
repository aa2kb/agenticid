/** Writes backend/db/database-schema.md (Mermaid ER diagram) from db/schema.ts. Run by `pnpm run db:generate`. */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

import * as schema from "../../db/schema.ts";
import { tablesOf, toMarkdown } from "./mermaid.ts";

const out = path.resolve(import.meta.dirname, "../../db/database-schema.md");
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, toMarkdown(tablesOf(schema)));
console.log(`Wrote ${path.relative(process.cwd(), out)}`);

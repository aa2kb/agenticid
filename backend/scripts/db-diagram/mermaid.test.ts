import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import * as schema from "../../db/schema.ts";
import { tablesOf, toMarkdown, toMermaid } from "./mermaid.ts";

describe("database diagram", () => {
  const tables = tablesOf(schema);

  it("includes every table and key", () => {
    const diagram = toMermaid(tables);
    expect(diagram).toContain("    users {");
    expect(diagram).toContain("text id PK");
    expect(diagram).toContain("text email UK");
  });

  it("backend/db/database-schema.md is up to date (run pnpm run db:diagram)", () => {
    const file = readFileSync(
      path.resolve(import.meta.dirname, "../../db/database-schema.md"),
      "utf8",
    );
    expect(file).toBe(toMarkdown(tables));
  });
});

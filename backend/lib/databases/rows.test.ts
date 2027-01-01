import { agents, workspaces } from "@schema";
import { expect, it, vi } from "vitest";
import { db } from "void/db";

import { createTable } from "@/server/databases/catalog";
import { createDatabase } from "@/server/databases/databases";
import { addRow, listRows } from "@/server/databases/rows";

import { memoryD1 } from "../../tests/support/memory-d1";
import { installDatabases } from "../../tests/support/stores";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const NAMES = ["Zoë", "تقرير", "東京", "🚀 Launch"];
const ann = { workspaceId: "ws_cursor", agentId: "ag_cursor_ann" };

async function seed(): Promise<string> {
  installDatabases(memoryD1());
  const createdAt = new Date();
  await db.insert(workspaces).values({
    id: ann.workspaceId,
    slug: "cursor-co",
    name: "Cursor",
    mailDomain: "mail.agenticid.cloud",
    teamUuid: crypto.randomUUID(),
    createdAt,
  });
  await db.insert(agents).values({
    id: ann.agentId,
    workspaceId: ann.workspaceId,
    slug: "ann",
    displayName: "Ann",
    createdAt,
  });
  const { id } = await createDatabase(ann, { name: "Orders" });
  await createTable(ann, id, { key: "orders", fields: [{ name: "customer", type: "short_text" }] });
  for (const name of NAMES) await addRow(ann, id, "orders", { data: { customer__text: name } });
  return id;
}

it("pages through rows sorted by names in any script", async () => {
  const id = await seed();
  const seen: unknown[] = [];
  let cursor: string | undefined;
  do {
    const page = await listRows(ann, id, "orders", { limit: 1, sort: "customer__text", cursor });
    seen.push(...page.rows.map((row) => row.data.customer__text));
    cursor = page.next ?? undefined;
  } while (cursor);
  expect(seen).toEqual(NAMES.toSorted());
});

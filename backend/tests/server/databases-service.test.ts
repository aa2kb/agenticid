/** The Databases service against an in-memory D1 per database: provisioning, schema, rows, sharing and the timeline. */
import { agents, databaseEvents, databaseInstances, workspaces } from "@schema";
import { describe, expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import {
  addField,
  archiveField,
  createTable,
  getTable,
  listTables,
  overview,
  updateField,
  updateTable,
} from "@/server/databases/catalog";
import {
  archiveDatabase,
  createDatabase,
  databaseInfo,
  listDatabases,
  retryProvision,
  usage,
} from "@/server/databases/databases";
import { putGrant, revokeGrant, updateGrant, listGrants } from "@/server/databases/grants";
import { addRow, archiveRow, getRow, listRows, updateRow } from "@/server/databases/rows";
import { addComment, editComment, removeComment, timeline } from "@/server/databases/timeline";

import { memoryD1 } from "../support/memory-d1";
import { installDatabases } from "../support/stores";
import { uniqueName } from "../support/unique-name";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

const now = new Date();

async function seed() {
  const name = uniqueName("w");
  const workspaceId = `ws_${name}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug: `${name}-co`,
    name,
    mailDomain: "mail.agenticid.cloud",
    teamUuid: crypto.randomUUID(),
    createdAt: now,
  });
  const person = async (slug: string): Promise<{ workspaceId: string; agentId: string }> => {
    const id = `ag_${name}_${slug}`;
    await db
      .insert(agents)
      .values({ id, workspaceId, slug, displayName: slug.toUpperCase(), createdAt: now });
    return { workspaceId, agentId: id };
  };
  return {
    workspaceId,
    ann: await person("ann"),
    bob: await person("bob"),
    cy: await person("cy"),
  };
}

const problem = async (pending: PromiseLike<unknown>) => {
  const error = await Promise.resolve(pending).then(
    () => null,
    (error_: unknown) => error_ as { status: number; code: string; message: string },
  );
  expect(error, "should have been refused").not.toBeNull();
  return error!;
};

const it = base.extend("store", { auto: true }, () => {
  const store = memoryD1();
  installDatabases(store);
  return store;
});

describe("provisioning", () => {
  it("creates one D1 per database, with the prefix and the catalog", async ({ store }) => {
    const w = await seed();
    const a = await createDatabase(w.ann, { name: "Orders" });
    const b = await createDatabase(w.ann, { name: "Orders 2" });
    expect(a.storage).toBe("ready");
    expect(store.creates).toHaveLength(2);
    expect(store.creates.every((c) => c.startsWith("agenticid-db-"))).toBe(true);
    const [one, two] = await Promise.all(
      [a.id, b.id].map(
        async (id) =>
          (
            await db.select().from(databaseInstances).where(eq(databaseInstances.databaseId, id))
          )[0]!,
      ),
    );
    expect(one!.d1Uuid).not.toBe(two!.d1Uuid);
    expect(b.id).not.toBe(a.id);
    const tables = store
      .sqlite(one!.d1Uuid!)
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((r) => r.name);
    expect(tables).toEqual(
      expect.arrayContaining([
        "_ag_meta",
        "_ag_tables",
        "_ag_fields",
        "record_refs",
        "record_timeline",
      ]),
    );
  });

  it("recovers after a failed provisioning without a duplicate D1", async ({ store }) => {
    const w = await seed();
    store.failCreate.times = 2;
    const failed = await createDatabase(w.ann, { name: "Orders" });
    expect(failed.storage).not.toBe("ready");
    expect((await problem(createTable(w.ann, failed.id, { key: "t" }))).status).toBe(503);
    const fixed = await retryProvision(w.ann, failed.id);
    expect(fixed.storage).toBe("ready");
    expect(store.databases.size).toBe(1);
    await retryProvision(w.ann, failed.id);
    expect(store.databases.size).toBe(1);
  });

  it("keeps display names unique per scope but not across scopes, and measures usage", async () => {
    const w = await seed();
    await createDatabase(w.ann, { name: "Orders" });
    expect((await problem(createDatabase(w.ann, { name: "orders" }))).status).toBe(409);
    await createDatabase(w.bob, { name: "Orders" });
    const info = (await listDatabases(w.ann))[0]!;
    const u = await usage(w.ann, info.id, { force: true });
    expect(u.usedBytes).toBeGreaterThan(0);
    expect(u.limitBytes).toBe(10 * 1024 ** 3);
  });
});

async function orders(w: Awaited<ReturnType<typeof seed>>): Promise<string> {
  const d = await createDatabase(w.ann, { name: "Orders" });
  await createTable(w.ann, d.id, {
    key: "orders",
    label: "Orders",
    fields: [
      { name: "customer", type: "short_text", required: true },
      { name: "units", type: "integer" },
      { name: "contact_email", type: "email" },
    ],
  });
  return d.id;
}

describe("schema and rows", () => {
  it("creates tables with <name>__<type> columns and rejects bare names", async ({ store }) => {
    const w = await seed();
    const id = await orders(w);
    const [instance] = await db
      .select()
      .from(databaseInstances)
      .where(eq(databaseInstances.databaseId, id));
    const cols = store
      .sqlite(instance!.d1Uuid!)
      .prepare(`PRAGMA table_info("orders")`)
      .all()
      .map((c) => c.name);
    expect(cols).toEqual(
      expect.arrayContaining(["id", "customer__text", "units__integer", "contact_email__email"]),
    );
    expect(
      (await problem(addField(w.ann, id, "orders", { name: "bad__email", type: "email" }))).message,
    ).toMatch(/__/);
    const field = await addField(w.ann, id, "orders", { name: "notes", type: "long_text" });
    expect(field.key).toBe("notes__longtext");
    expect(
      (await problem(addField(w.ann, id, "orders", { name: "notes", type: "short_text" }))).status,
    ).toBe(409);
    expect((await getTable(w.ann, id, "orders")).fields.map((f) => f.key)).toContain(
      "notes__longtext",
    );
    expect(await listTables(w.ann, id)).toHaveLength(1);
  });

  it("writes and reads rows with full keys and field-specific errors", async () => {
    const w = await seed();
    const id = await orders(w);
    const row = await addRow(w.ann, id, "orders", {
      data: {
        customer__text: "Acme",
        units__integer: 12,
        contact_email__email: "Orders@Example.com",
      },
    });
    expect(row.data).toMatchObject({
      customer__text: "Acme",
      units__integer: 12,
      contact_email__email: "orders@example.com",
    });
    expect(
      (await problem(addRow(w.ann, id, "orders", { data: { customer: "x" } }))).message,
    ).toMatch(/customer__text/);
    expect(
      (
        await problem(
          addRow(w.ann, id, "orders", { data: { customer__text: "x", units__text: 3 } }),
        )
      ).message,
    ).toMatch(/units__text/);
    expect(
      (
        await problem(
          addRow(w.ann, id, "orders", { data: { customer__text: "x", units__integer: "many" } }),
        )
      ).message,
    ).toMatch(/units__integer/);
    expect(
      (await problem(addRow(w.ann, id, "orders", { data: { units__integer: 1 } }))).message,
    ).toMatch(/customer__text: is required/);
    const updated = await updateRow(w.ann, id, "orders", row.id, {
      data: { units__integer: 20 },
      version: row.version,
    });
    expect(updated.version).toBe(row.version + 1);
    expect(
      (
        await problem(
          updateRow(w.ann, id, "orders", row.id, {
            data: { units__integer: 21 },
            version: row.version,
          }),
        )
      ).status,
    ).toBe(409);
    expect((await getRow(w.ann, id, "orders", row.id)).data.units__integer).toBe(20);
    await archiveRow(w.ann, id, "orders", row.id);
    expect((await listRows(w.ann, id, "orders", {})).rows).toHaveLength(0);
    expect((await listRows(w.ann, id, "orders", { archived: true })).rows).toHaveLength(1);
  });

  it("never lets an edit replace a newer one: a missing version is 428, a stale one is 409, and nothing is written", async () => {
    const w = await seed();
    const id = await orders(w);
    const row = await addRow(w.ann, id, "orders", {
      data: { customer__text: "Acme", units__integer: 1 },
    });
    // A row: no version.
    const noVersion = await problem(
      updateRow(w.ann, id, "orders", row.id, { data: { units__integer: 2 } }),
    );
    expect(noVersion).toMatchObject({ status: 428, code: "version_required" });
    expect((await getRow(w.ann, id, "orders", row.id)).data.units__integer).toBe(1);
    // A row: the first edit wins, the second one from the same version is refused and the first value stays.
    const first = await updateRow(w.ann, id, "orders", row.id, {
      data: { units__integer: 10 },
      version: row.version,
    });
    expect(
      await problem(
        updateRow(w.ann, id, "orders", row.id, {
          data: { units__integer: 20 },
          version: row.version,
        }),
      ),
    ).toMatchObject({ status: 409, code: "version_conflict" });
    expect((await getRow(w.ann, id, "orders", row.id)).data.units__integer).toBe(10);
    expect((await getRow(w.ann, id, "orders", row.id)).version).toBe(first.version);
    // A table label.
    const table = await getTable(w.ann, id, "orders");
    expect(table.updatedAt).toEqual(expect.any(Number));
    expect(await problem(updateTable(w.ann, id, "orders", { label: "Nope" }))).toMatchObject({
      status: 428,
      code: "version_required",
    });
    expect((await getTable(w.ann, id, "orders")).label).toBe(table.label);
    const renamed = await updateTable(w.ann, id, "orders", {
      label: "Customer orders",
      updatedAt: table.updatedAt,
    });
    expect(renamed.updatedAt).toBeGreaterThan(table.updatedAt);
    expect(
      await problem(
        updateTable(w.ann, id, "orders", { label: "Stale", updatedAt: table.updatedAt }),
      ),
    ).toMatchObject({ status: 409, code: "version_conflict" });
    expect((await getTable(w.ann, id, "orders")).label).toBe("Customer orders");
    // A field: preview needs no updatedAt, a change does.
    const field = renamed.fields.find((f) => f.key === "units__integer")!;
    expect(field.updatedAt).toEqual(expect.any(Number));
    expect(
      (await updateField(w.ann, id, "orders", "units__integer", { label: "Count", preview: true }))
        .applied,
    ).toBe(false);
    expect(
      await problem(updateField(w.ann, id, "orders", "units__integer", { label: "Count" })),
    ).toMatchObject({ status: 428, code: "version_required" });
    const changed = await updateField(w.ann, id, "orders", "units__integer", {
      label: "Count",
      updatedAt: field.updatedAt,
    });
    expect(changed.field.label).toBe("Count");
    expect(
      await problem(
        updateField(w.ann, id, "orders", "units__integer", {
          label: "Stale",
          updatedAt: field.updatedAt,
        }),
      ),
    ).toMatchObject({ status: 409, code: "version_conflict" });
    expect(
      (await getTable(w.ann, id, "orders")).fields.find((f) => f.key === "units__integer")!.label,
    ).toBe("Count");
  });

  it("lets only one of two edits made from the same version win", async () => {
    const w = await seed();
    const id = await orders(w);
    const row = await addRow(w.ann, id, "orders", {
      data: { customer__text: "Acme", units__integer: 1 },
    });
    const results = await Promise.allSettled([
      updateRow(w.ann, id, "orders", row.id, {
        data: { units__integer: 10 },
        version: row.version,
      }),
      updateRow(w.ann, id, "orders", row.id, {
        data: { units__integer: 20 },
        version: row.version,
      }),
    ]);
    const won = results.filter((r) => r.status === "fulfilled");
    const lost = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(won).toHaveLength(1);
    expect(lost).toHaveLength(1);
    expect(lost[0]!.reason).toMatchObject({ status: 409, code: "version_conflict" });
    const winner = (won[0] as PromiseFulfilledResult<{ data: Record<string, unknown> }>).value.data
      .units__integer;
    const current = await getRow(w.ann, id, "orders", row.id);
    expect(current.data.units__integer).toBe(winner);
    expect(current.version).toBe(row.version + 1);
    // The same for a table label and a field, from the same updatedAt.
    const table = await getTable(w.ann, id, "orders");
    const labels = await Promise.allSettled([
      updateTable(w.ann, id, "orders", { label: "One", updatedAt: table.updatedAt }),
      updateTable(w.ann, id, "orders", { label: "Two", updatedAt: table.updatedAt }),
    ]);
    expect(labels.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(labels.filter((r) => r.status === "rejected")).toHaveLength(1);
    const field = table.fields.find((f) => f.key === "units__integer")!;
    const fields = await Promise.allSettled([
      updateField(w.ann, id, "orders", "units__integer", {
        label: "One",
        updatedAt: field.updatedAt,
      }),
      updateField(w.ann, id, "orders", "units__integer", {
        label: "Two",
        updatedAt: field.updatedAt,
      }),
    ]);
    expect(fields.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(fields.filter((r) => r.status === "rejected")).toHaveLength(1);
  });

  it("pages, sorts, filters and searches on the server", async () => {
    const w = await seed();
    const id = await orders(w);
    for (let i = 0; i < 25; i++) {
      await addRow(w.ann, id, "orders", {
        data: {
          customer__text: `Customer ${String(i).padStart(2, "0")}`,
          ...(i % 5 === 0 ? {} : { units__integer: i }),
        },
      });
    }
    const first = await listRows(w.ann, id, "orders", { limit: 10, sort: "units__integer" });
    expect(first.rows).toHaveLength(10);
    expect(first.total).toBe(25);
    expect(first.next).toBeTruthy();
    const seen = new Set(first.rows.map((r) => r.id));
    let cursor = first.next;
    while (cursor) {
      const page = await listRows(w.ann, id, "orders", {
        limit: 10,
        sort: "units__integer",
        cursor,
      });
      expect(page.total).toBeNull();
      for (const r of page.rows) {
        expect(seen.has(r.id)).toBe(false);
        seen.add(r.id);
      }
      cursor = page.next;
    }
    expect(seen.size).toBe(25);
    expect(
      (await listRows(w.ann, id, "orders", { filter: ["units__integer:gte:20"] })).rows,
    ).toHaveLength(4);
    expect(
      (await listRows(w.ann, id, "orders", { filter: ["units__integer:empty"] })).rows,
    ).toHaveLength(5);
    expect((await listRows(w.ann, id, "orders", { q: "customer 07" })).rows).toHaveLength(1);
    const desc = await listRows(w.ann, id, "orders", { sort: "-customer__text", limit: 2 });
    expect(desc.rows[0]!.data.customer__text).toBe("Customer 24");
    expect(
      (await problem(listRows(w.ann, id, "orders", { filter: ["bogus__text:eq:1"] }))).status,
    ).toBe(422);
    expect((await overview(w.ann, id)).totals).toEqual({ tables: 1, rows: 25 });
  });

  it("changes a type with a preview and keeps data safe", async () => {
    const w = await seed();
    const id = await orders(w);
    await addRow(w.ann, id, "orders", { data: { customer__text: "A", units__integer: 5 } });
    const preview = await updateField(w.ann, id, "orders", "units__integer", {
      type: "short_text",
      preview: true,
    });
    expect(preview.applied).toBe(false);
    expect((await getTable(w.ann, id, "orders")).fields.map((f) => f.key)).toContain(
      "units__integer",
    );
    const seen = (await getTable(w.ann, id, "orders")).fields.find(
      (f) => f.key === "units__integer",
    )!.updatedAt;
    expect(preview.field.updatedAt).toBe(seen);
    const done = await updateField(w.ann, id, "orders", "units__integer", {
      type: "short_text",
      updatedAt: seen,
    });
    expect(done.applied).toBe(true);
    expect(done.field.key).toBe("units__text");
    const rows = await listRows(w.ann, id, "orders", {});
    expect(rows.rows[0]!.data.units__text).toBe("5");
    const renamed = await updateField(w.ann, id, "orders", "units__text", {
      name: "quantity",
      updatedAt: done.field.updatedAt,
    });
    expect(renamed.field.key).toBe("quantity__text");
    await archiveField(w.ann, id, "orders", "quantity__text");
    expect(
      (await getTable(w.ann, id, "orders")).fields.find((f) => f.key === "quantity__text")!
        .archived,
    ).toBe(true);
  });
});

describe("sharing and the timeline", () => {
  it("enforces roles, keeps one owner and records comments and activity", async () => {
    const w = await seed();
    const id = await orders(w);
    expect((await problem(listRows(w.bob, id, "orders", {}))).status).toBe(404);
    await putGrant(w.ann, id, { subjectType: "agent", subjectId: w.bob.agentId, role: "viewer" });
    expect((await listRows(w.bob, id, "orders", {})).rows).toHaveLength(0);
    expect(
      (await problem(addRow(w.bob, id, "orders", { data: { customer__text: "x" } }))).status,
    ).toBe(403);
    const grant = await putGrant(w.ann, id, {
      subjectType: "agent",
      subjectId: w.bob.agentId,
      role: "editor",
    });
    const row = await addRow(w.bob, id, "orders", { data: { customer__text: "Bob's" } });
    await updateRow(w.bob, id, "orders", row.id, {
      data: { units__integer: 1 },
      version: row.version,
    });
    const c = await addComment(w.bob, id, "orders", row.id, { body: "hello" });
    expect((await problem(editComment(w.ann, id, c.id, { body: "x" }))).status).toBe(403);
    await editComment(w.bob, id, c.id, { body: "hello again" });
    let tl = await timeline(w.ann, id, "orders", row.id);
    expect(tl.counts).toEqual({ all: 4, comments: 1, activity: 3 });
    expect(
      (await timeline(w.ann, id, "orders", row.id, { filter: "comments" })).entries,
    ).toHaveLength(1);
    await removeComment(w.ann, id, c.id);
    tl = await timeline(w.ann, id, "orders", row.id);
    expect(tl.counts.comments).toBe(0);
    expect(
      (
        await problem(
          updateGrant(
            w.ann,
            id,
            (await listGrants(w.ann, id)).find((g) => g.subject.id === w.ann.agentId)!.id,
            { role: "editor" },
          ),
        )
      ).code,
    ).toBe("last_owner");
    await updateGrant(w.ann, id, grant.id, { role: "owner" });
    await revokeGrant(
      w.bob,
      id,
      (await listGrants(w.bob, id)).find((g) => g.subject.id === w.ann.agentId)!.id,
    );
    expect((await problem(getTable(w.ann, id, "orders"))).status).toBe(404);
    expect(
      (
        await problem(
          putGrant(w.bob, id, { subjectType: "agent", subjectId: "ag_missing", role: "viewer" }),
        )
      ).status,
    ).toBe(422);
    const events = await db.select().from(databaseEvents).where(eq(databaseEvents.databaseId, id));
    expect(events.map((e) => e.action)).toEqual(
      expect.arrayContaining([
        "database.created",
        "database.shared",
        "row.created",
        "row.updated",
        "comment.added",
        "comment.removed",
      ]),
    );
  });

  it("archives a database and keeps its data", async () => {
    const w = await seed();
    const id = await orders(w);
    await archiveDatabase(w.ann, id);
    expect((await problem(getTable(w.ann, id, "orders"))).status).toBe(404);
    expect((await databaseInfo(w.ann, id, { allowArchived: true })).status).toBe("archived");
  });
});

describe("types, limits and safety", () => {
  it("stores decimals exactly and checks single-select, person and relation values", async () => {
    const w = await seed();
    const d = await createDatabase(w.ann, { name: "CRM" });
    await createTable(w.ann, d.id, {
      key: "accounts",
      fields: [{ name: "name", type: "short_text", required: true }],
    });
    await createTable(w.ann, d.id, {
      key: "deals",
      fields: [
        { name: "title", type: "short_text" },
        { name: "amount", type: "decimal", settings: { precision: 12, scale: 2 } },
        {
          name: "stage",
          type: "single_select",
          settings: {
            options: [
              { key: "open", label: "Open" },
              { key: "won", label: "Won" },
            ],
          },
        },
        { name: "owner", type: "person" },
        { name: "account", type: "relation", settings: { table: "accounts" } },
      ],
    });
    const account = await addRow(w.ann, d.id, "accounts", { data: { name__text: "Acme" } });
    const deal = await addRow(w.ann, d.id, "deals", {
      data: {
        title__text: "Big",
        amount__decimal: "1234.50",
        stage__select: "open",
        owner__person: w.ann.agentId,
        account__relation: account.id,
      },
    });
    expect(deal.data).toMatchObject({
      amount__decimal: "1234.50",
      stage__select: "open",
      owner__person: w.ann.agentId,
      account__relation: account.id,
    });
    expect(
      (await problem(addRow(w.ann, d.id, "deals", { data: { amount__decimal: 12.5 } }))).message,
    ).toMatch(/amount__decimal/);
    expect(
      (await problem(addRow(w.ann, d.id, "deals", { data: { stage__select: "lost" } }))).message,
    ).toMatch(/stage__select/);
    expect(
      (await problem(addRow(w.ann, d.id, "deals", { data: { account__relation: "missing" } })))
        .message,
    ).toMatch(/account__relation/);
    expect(
      (await problem(addRow(w.ann, d.id, "deals", { data: { owner__person: "ag_nobody" } })))
        .message,
    ).toMatch(/owner__person/);
    const page = await listRows(w.ann, d.id, "deals", {
      sort: "-amount__decimal",
      filter: ["amount__decimal:gte:1000.00"],
    });
    expect(page.rows).toHaveLength(1);
    expect(page.labels.account__relation?.[account.id]).toBe("Acme");
  });

  it("counts reserved and archived columns against the platform limit", async () => {
    const w = await seed();
    const d = await createDatabase(w.ann, { name: "Wide" });
    await createTable(w.ann, d.id, { key: "wide", fields: [{ name: "f0", type: "short_text" }] });
    for (let i = 1; i < 93; i++) {
      await addField(w.ann, d.id, "wide", { name: `f${i}`, type: "short_text" });
    }
    const error = await problem(
      addField(w.ann, d.id, "wide", { name: "one_more", type: "short_text" }),
    );
    expect(error).toMatchObject({ status: 409, code: "column_limit" });
    await archiveField(w.ann, d.id, "wide", "f0__text");
    expect(
      (await problem(addField(w.ann, d.id, "wide", { name: "still_too_many", type: "short_text" })))
        .code,
    ).toBe("column_limit");
  });

  it("refuses writes at the storage limit and keeps usage honest", async ({ store }) => {
    const w = await seed();
    const id = await orders(w);
    const [instance] = await db
      .select()
      .from(databaseInstances)
      .where(eq(databaseInstances.databaseId, id));
    store.setSize(instance!.d1Uuid!, 10 * 1024 ** 3);
    await db
      .update(databaseInstances)
      .set({ sizeBytes: 10 * 1024 ** 3 })
      .where(eq(databaseInstances.id, instance!.id));
    expect(
      await problem(addRow(w.ann, id, "orders", { data: { customer__text: "x" } })),
    ).toMatchObject({ status: 413, code: "database_full" });
    store.setSize(instance!.d1Uuid!, 1024);
    store.failSize = true;
    const stale = await usage(w.ann, id, { force: true });
    expect(stale.state).not.toBe("measured");
    expect(stale.usedBytes === null || stale.state === "stale").toBe(true);
  });

  it("rolls a failed write back completely (no row, no activity)", async ({ store }) => {
    const w = await seed();
    const id = await orders(w);
    const [instance] = await db
      .select()
      .from(databaseInstances)
      .where(eq(databaseInstances.databaseId, id));
    store.failBatch.times = 1;
    await problem(addRow(w.ann, id, "orders", { data: { customer__text: "ghost" } }));
    expect((await listRows(w.ann, id, "orders", {})).rows).toHaveLength(0);
    const sqlite = store.sqlite(instance!.d1Uuid!);
    expect(sqlite.prepare("SELECT count(*) AS n FROM record_timeline").get()!.n).toBe(0);
    expect(sqlite.prepare("SELECT count(*) AS n FROM record_refs").get()!.n).toBe(0);
  });

  it("refuses a user outside the workspace with the same answer as a missing database", async () => {
    const w = await seed();
    const other = await seed();
    const id = await orders(w);
    const denied = await problem(databaseInfo(other.ann, id));
    const missing = await problem(databaseInfo(other.ann, "dbs_does_not_exist"));
    expect(denied).toMatchObject({ status: 404 });
    expect(denied.code).toBe(missing.code);
    expect(denied.message).toBe(missing.message);
  });
});

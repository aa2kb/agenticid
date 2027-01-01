import { agentTeamMembers, users, workspaces } from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
/**
 * Databases parity (issue #110): every operation runs through the HTTP API and through the real CLI with identical
 * inputs, in its own fresh workspace and its own in-memory D1 store, and the two traces must be identical once ids,
 * times and cursors are normalized. Denied cases are part of the trace, so they must match too.
 * A second part runs every operation over HTTP with agent keys of each role (Viewer < Commenter < Editor < Owner) and
 * with agents that must not even learn the database exists (another workspace, no grant).
 */
import { db } from "void/db";
import { eq } from "void/db";

import { apiDocument } from "@/server/api/app";
import { consoleDatabases } from "@/server/databases/console";
import { navigationSchema } from "@/server/databases/schemas";

import {
  apiDatabases,
  cliDatabases,
  databasesSurfaces,
  SURFACE_METHODS,
} from "../support/databases-surfaces";
import type { DatabasesSurface, FieldIn } from "../support/databases-surfaces";
import { memoryD1 } from "../support/memory-d1";
import { installDatabases } from "../support/stores";
import { api, cli, seedWorld } from "../support/teams-world";
import type { Outcome, World } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
/** The members of each Clerk organization, by org id: what `memberClerkIds` answers (the real call goes to Clerk). */
const orgMembers = vi.hoisted(() => new Map<string, string[]>());
vi.mock("@/server/clerk-orgs", () => ({
  memberClerkIds: async (orgId: string) => orgMembers.get(orgId) ?? [],
}));

type Step = { step: string; ok: boolean; code: string | null; data: unknown };

beforeEach(() => {
  installDatabases(memoryD1());
});

/** Makes a trace comparable across workspaces: ids become the order they first appear; times, cursors and the workspace name vanish. */
function normalizer(w: World) {
  const seen = new Map<string, string>();
  const idLike = /^(dbs|rec|rr|cm|dg|tl|fld|ag|tm|ws|us|key|mb|di|de)_[A-Za-z0-9_-]{8,}$/;
  const name = (s: string) => {
    s = s.split(w.suffix).join("W");
    if (idLike.test(s) || /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(s)) {
      if (!seen.has(s)) seen.set(s, `<id${seen.size + 1}>`);
      return seen.get(s)!;
    }
    return s;
  };
  const entryKey = (e: Record<string, unknown>) =>
    `${e.kind}|${e.action ?? ""}|${e.actor ?? e.author ?? ""}|${e.body ?? ""}|${JSON.stringify(e.changes ?? [])}`.replaceAll(
      /\b(?:dbs|rec|rr|cm|dg|tl|fld|tm|ws|us|di|de)_[0-9a-f]{20,}/g,
      "<id>",
    );
  const grantKey = (g: unknown) => {
    const { subject } = g as { subject: { type: string; id: string; name: string } };
    return `${subject.type}|${subject.name}`;
  };
  const walk = (v: unknown, key = ""): unknown => {
    if (Array.isArray(v)) {
      // Entries written in the same millisecond have no fixed order: compare them by what they say.
      const items =
        key === "entries"
          ? [...v].sort((a, b) =>
              entryKey(a as Record<string, unknown>).localeCompare(
                entryKey(b as Record<string, unknown>),
              ),
            )
          : v;
      // Grants made in the same millisecond have no fixed order either: compare them by who they are for.
      const ordered =
        key === "grants"
          ? [...items].sort((a, b) => grantKey(a).localeCompare(grantKey(b)))
          : items;
      return ordered.map((x) => walk(x, key));
    }
    if (v && typeof v === "object") {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [name(k), walk(x, k)]));
    }
    if (typeof v === "number" && key.endsWith("At")) return "<time>";
    if (typeof v !== "string") return v;
    if (key === "next" || key === "cursor") return "<cursor>";
    // Ids inside a sentence (for example "First: rec_… must be …") come in no fixed order, so they stay unnumbered.
    // Times in a sentence (a 409 names the updatedAt it found and the one it was given) are milliseconds, 13 digits.
    return name(v)
      .replaceAll(/\b(?:dbs|rec|rr|cm|dg|tl|fld|ag|tm|ws|us|di|de)_[0-9a-f]{20,}/g, "<id>")
      .replaceAll(/\b\d{13}\b/g, "<time>");
  };
  return (o: Outcome): Pick<Step, "ok" | "code" | "data"> => ({
    ok: o.ok,
    code: o.code,
    data: walk(o.data),
  });
}

type Humans = { eve: string; fay: string; gus: string; hal: string; workspaceId: string };

/**
 * People for the sharing tests: Eve and Fay are members of the workspace's organization and have signed in (a `users` row),
 * Gus has signed in but is not a member, Hal is a member of another workspace. The Clerk member lookup is the mock above.
 */
async function seedHumans(w: World, other: World): Promise<Humans> {
  const make = async (world: World, who: string, first: string, last: string) => {
    const id = `us_${world.suffix}_${who}`;
    const now = new Date();
    await db.insert(users).values({
      id,
      clerkUserId: `user_${world.suffix}_${who}`,
      email: `${who}.${world.suffix}@example.com`,
      firstName: first,
      lastName: last,
      createdAt: now,
      updatedAt: now,
    });
    return id;
  };
  const org = (world: World) => `org_${world.suffix}`;
  for (const world of [w, other]) {
    await db
      .update(workspaces)
      .set({ clerkOrgId: org(world) })
      .where(eq(workspaces.id, world.workspaceId));
  }
  const eve = await make(w, "eve", "Eve", "Stone");
  const fay = await make(w, "fay", "Fay", "");
  const gus = await make(w, "gus", "Gus", "Outsider");
  const hal = await make(other, "hal", "Hal", "Elsewhere");
  orgMembers.set(org(w), [`user_${w.suffix}_eve`, `user_${w.suffix}_fay`]);
  orgMembers.set(org(other), [`user_${other.suffix}_hal`]);
  return { eve, fay, gus, hal, workspaceId: w.workspaceId };
}

const CUSTOMERS: FieldIn[] = [
  { name: "name", type: "short_text", required: true },
  { name: "email", type: "email" },
];
const ORDERS: FieldIn[] = [
  { name: "customer", type: "relation", settings: { table: "customers" } },
  { name: "units", type: "integer", required: true },
  {
    name: "status",
    type: "single_select",
    settings: {
      options: [
        { key: "new", label: "New" },
        { key: "shipped", label: "Shipped" },
      ],
    },
    default: "new",
  },
  { name: "total", type: "decimal", settings: { precision: 10, scale: 2 } },
  { name: "shipped", type: "checkbox" },
  { name: "note", type: "short_text" },
];

/** One long scenario, written once and driven by whichever surface is passed in. */
async function scenario(s: DatabasesSurface): Promise<Step[]> {
  installDatabases(memoryD1());
  const w = await seedWorld();
  const norm = normalizer(w);
  const trace: Step[] = [];
  /** Runs a step, records it, and checks the code it was written to produce (null: success). */
  const run = async (step: string, o: Promise<Outcome>, code?: string | null) => {
    const out = await o;
    trace.push({ step, ...norm(out) });
    if (code !== undefined) {
      expect({ step, code: out.code, data: out.ok ? undefined : out.data }).toEqual({
        step,
        code,
        data: out.ok ? undefined : out.data,
      });
    }
    return out;
  };
  /** What a client reads before it changes something: a table's and a field's `updatedAt`, a row's `version`. */
  const tableAt = async (id: string, table: string) =>
    (await s.table(w.ann, id, table)).data.table.updatedAt as number;
  const fieldAt = async (id: string, table: string, key: string) =>
    (await s.field(w.ann, id, table, key)).data.field.updatedAt as number;
  const versionOf = async (id: string, table: string, row: string) =>
    (await s.row(w.ann, id, table, row)).data.row.version as number;
  const crew = (await api(w.ann, "POST", "/v1/teams", { name: "Crew" })).data.team.id as string;
  await db.insert(agentTeamMembers).values({
    workspaceId: w.workspaceId,
    teamId: crew,
    agentId: w.bob.id,
    role: "member",
    createdAt: new Date(),
  });

  // ---- databases ----
  await run("denied: blank name", s.create(w.ann, { name: " " }), "invalid_input");
  await run(
    "denied: All Agents as the team",
    s.create(w.ann, { name: "Everyone", team: w.allAgents }),
    "invalid_team",
  );
  await run(
    "denied: a team you are not in",
    s.create(w.cy, { name: "Crew db", team: crew }),
    "invalid_team",
  );
  const made = await run(
    "create database",
    s.create(w.ann, { name: "Orders", description: "Customer orders" }),
    null,
  );
  const id = made.data.database.id as string;
  await run("denied: duplicate name", s.create(w.ann, { name: "orders" }), "name_taken");
  await run("create team database", s.create(w.ann, { name: "Crew orders", team: crew }), null);
  await run("list", s.list(w.ann), null);
  await run("get", s.get(w.ann, id), null);
  await run(
    "update",
    s.update(w.ann, id, { name: "Orders 2026", description: "All orders" }),
    null,
  );
  await run("denied: a stranger lists", s.list(w.cy), null);
  await run("denied: a stranger opens it", s.get(w.cy, id), "not_found");
  await run("denied: a stranger renames it", s.update(w.cy, id, { name: "Mine" }), "not_found");
  await run("denied: unknown database provision", s.provision(w.ann, "dbs_missing"), "not_found");
  await run("provision is safe to repeat", s.provision(w.ann, id), null);
  await run("denied: unknown database", s.get(w.ann, "dbs_missing"), "not_found");

  // ---- tables ----
  await run(
    "denied: table key with __",
    s.createTable(w.ann, id, { key: "orders__text" }),
    "invalid_table",
  );
  await run(
    "denied: table key in capitals",
    s.createTable(w.ann, id, { key: "Orders" }),
    "invalid_table",
  );
  await run(
    "denied: field with __ in a new table",
    s.createTable(w.ann, id, { key: "x", fields: [{ name: "email__email", type: "email" }] }),
    "invalid_field",
  );
  await run(
    "create table customers",
    s.createTable(w.ann, id, { key: "customers", label: "Customers", fields: CUSTOMERS }),
    null,
  );
  await run(
    "create table orders",
    s.createTable(w.ann, id, { key: "orders", fields: ORDERS }),
    null,
  );
  await run("denied: duplicate table", s.createTable(w.ann, id, { key: "orders" }), "name_taken");
  await run("tables", s.tables(w.ann, id), null);
  await run("table", s.table(w.ann, id, "orders"), null);
  await run("denied: unknown table", s.table(w.ann, id, "nope"), "not_found");
  const tableSeen = await tableAt(id, "orders");
  await run(
    "rename table label",
    s.updateTable(w.ann, id, "orders", "Customer orders", tableSeen),
    null,
  );
  await run(
    "denied: rename a table label from a stale updatedAt",
    s.updateTable(w.ann, id, "orders", "Stale label", tableSeen),
    "version_conflict",
  );
  const labelKept = await run("the first label remains", s.table(w.ann, id, "orders"), null);
  expect(labelKept.data.table.label).toBe("Customer orders");
  expect(labelKept.data.table.updatedAt).toBeGreaterThan(tableSeen);
  await run("navigate", s.navigation(w.ann, id), null);
  await run("denied: retry hidden database", s.navigation(w.cy, id), "not_found");
  await run("overview", s.overview(w.ann, id), null);

  // ---- fields ----
  await run("fields", s.fields(w.ann, id, "orders"), null);
  const added = await run(
    "add field",
    s.addField(w.ann, id, "orders", {
      name: "contact_email",
      type: "email",
      label: "Contact email",
    }),
    null,
  );
  expect(added.data.field.key).toBe("contact_email__email");
  await run(
    "denied: name with the suffix",
    s.addField(w.ann, id, "orders", { name: "contact_email__email", type: "email" }),
    "invalid_field",
  );
  await run(
    "denied: name with another suffix",
    s.addField(w.ann, id, "orders", { name: "phone__text", type: "phone" }),
    "invalid_field",
  );
  await run(
    "denied: name in capitals",
    s.addField(w.ann, id, "orders", { name: "Contact", type: "email" }),
    "invalid_field",
  );
  await run(
    "denied: unknown type",
    s.addField(w.ann, id, "orders", { name: "thing", type: "uuid" }),
    "invalid_request",
  );
  await run(
    "denied: duplicate field",
    s.addField(w.ann, id, "orders", { name: "contact_email", type: "email" }),
    "name_taken",
  );
  await run(
    "denied: select without options",
    s.addField(w.ann, id, "orders", { name: "tier", type: "single_select" }),
    "invalid_field",
  );
  await run(
    "add select field with options",
    s.addField(w.ann, id, "orders", {
      name: "tier",
      type: "single_select",
      settings: {
        options: [
          { key: "gold", label: "Gold" },
          { key: "basic", label: "Basic" },
        ],
      },
    }),
    null,
  );
  await run(
    "add relation field",
    s.addField(w.ann, id, "orders", {
      name: "referrer",
      type: "relation",
      settings: { table: "customers" },
    }),
    null,
  );
  await run(
    "add field with default",
    s.addField(w.ann, id, "orders", {
      name: "priority",
      type: "integer",
      default: 3,
      required: true,
    }),
    null,
  );
  await run("field", s.field(w.ann, id, "orders", "contact_email__email"), null);
  await run(
    "denied: bare key as field",
    s.field(w.ann, id, "orders", "contact_email"),
    "not_found",
  );
  const emailSeen = await fieldAt(id, "orders", "contact_email__email");
  await run(
    "update field label",
    s.updateField(w.ann, id, "orders", "contact_email__email", {
      label: "Email for orders",
      updatedAt: emailSeen,
    }),
    null,
  );
  await run(
    "denied: update a field from a stale updatedAt",
    s.updateField(w.ann, id, "orders", "contact_email__email", {
      label: "Stale label",
      updatedAt: emailSeen,
    }),
    "version_conflict",
  );
  const fieldKept = await run(
    "the first field label remains",
    s.field(w.ann, id, "orders", "contact_email__email"),
    null,
  );
  expect(fieldKept.data.field.label).toBe("Email for orders");
  await run(
    "denied: rename with __",
    s.updateField(w.ann, id, "orders", "contact_email__email", {
      name: "billing__email",
      updatedAt: await fieldAt(id, "orders", "contact_email__email"),
    }),
    "invalid_field",
  );

  // ---- rows ----
  const acme = (
    await run(
      "add customer",
      s.addRow(w.ann, id, "customers", { name__text: "Acme", email__email: "buyer@acme.test" }),
      null,
    )
  ).data.row.id as string;
  await run(
    "add second customer",
    s.addRow(w.ann, id, "customers", { name__text: "Globex" }),
    null,
  );
  const rowIds: string[] = [];
  const stock: [number, string, string, string, boolean][] = [
    [5, "new", "10.50", "first note", false],
    [12, "shipped", "99.00", "bulk acme order", true],
    [8, "new", "20.25", "", false],
    [20, "shipped", "5.00", "bulk globex order", true],
    [1, "new", "0.99", "tiny", false],
  ];
  for (const [units, status, total, note, shipped] of stock) {
    const out = await run(
      `add order ${units}`,
      s.addRow(w.ann, id, "orders", {
        units__integer: units,
        status__select: status,
        total__decimal: total,
        note__text: note,
        shipped__checkbox: shipped,
        customer__relation: acme,
        contact_email__email: "buyer@acme.test",
      }),
      null,
    );
    rowIds.push(out.data.row.id as string);
  }
  await run(
    "denied: bare key in a row",
    s.addRow(w.ann, id, "orders", { units: 3 }),
    "invalid_field_key",
  );
  await run(
    "denied: wrong suffix",
    s.addRow(w.ann, id, "orders", { units__text: "3" }),
    "invalid_field_key",
  );
  await run(
    "denied: wrong value",
    s.addRow(w.ann, id, "orders", { units__integer: "many" }),
    "invalid_value",
  );
  await run(
    "denied: missing required value",
    s.addRow(w.ann, id, "orders", { note__text: "no units" }),
    "invalid_value",
  );
  await run(
    "denied: unknown option",
    s.addRow(w.ann, id, "orders", { units__integer: 2, status__select: "lost" }),
    "invalid_value",
  );
  await run(
    "denied: relation to a missing row",
    s.addRow(w.ann, id, "orders", { units__integer: 2, customer__relation: "rec_missing" }),
    "invalid_value",
  );
  await run("rows sorted", s.rows(w.ann, id, "orders", { sort: "units__integer" }), null);
  await run(
    "rows sorted descending, selected fields",
    s.rows(w.ann, id, "orders", {
      sort: "-units__integer",
      fields: ["units__integer", "status__select"],
    }),
    null,
  );
  await run(
    "rows filtered",
    s.rows(w.ann, id, "orders", {
      sort: "units__integer",
      filter: ["units__integer:gte:8", "status__select:eq:new"],
    }),
    null,
  );
  await run(
    "rows filtered with in",
    s.rows(w.ann, id, "orders", {
      sort: "units__integer",
      filter: ["status__select:in:shipped,new", "units__integer:gt:10"],
    }),
    null,
  );
  await run(
    "rows filtered with contains and notempty",
    s.rows(w.ann, id, "orders", {
      sort: "units__integer",
      filter: ["note__text:contains:bulk", "note__text:notempty"],
    }),
    null,
  );
  await run(
    "rows filtered on empty",
    s.rows(w.ann, id, "orders", { sort: "units__integer", filter: ["note__text:empty"] }),
    null,
  );
  await run(
    "rows filtered on a checkbox",
    s.rows(w.ann, id, "orders", { sort: "units__integer", filter: ["shipped__checkbox:eq:true"] }),
    null,
  );
  await run("rows searched", s.rows(w.ann, id, "orders", { q: "globex" }), null);
  const page1 = await run(
    "rows page 1",
    s.rows(w.ann, id, "orders", { sort: "units__integer", limit: 2 }),
    null,
  );
  expect(page1.data.next).toEqual(expect.any(String));
  expect(page1.data.total).toBe(5);
  const page2 = await run(
    "rows page 2",
    s.rows(w.ann, id, "orders", { sort: "units__integer", limit: 2, cursor: page1.data.next }),
    null,
  );
  await run(
    "rows page 3",
    s.rows(w.ann, id, "orders", { sort: "units__integer", limit: 2, cursor: page2.data.next }),
    null,
  );
  await run(
    "denied: bad cursor",
    s.rows(w.ann, id, "orders", { cursor: "garbage" }),
    "invalid_cursor",
  );
  await run(
    "denied: bad filter operator",
    s.rows(w.ann, id, "orders", { filter: ["units__integer:near:3"] }),
    "invalid_filter",
  );
  await run(
    "denied: filter on a bare key",
    s.rows(w.ann, id, "orders", { filter: ["units:eq:3"] }),
    "invalid_field_key",
  );
  await run(
    "denied: sort on an unknown field",
    s.rows(w.ann, id, "orders", { sort: "nothing__text" }),
    "invalid_field_key",
  );
  await run(
    "denied: unknown field in fields",
    s.rows(w.ann, id, "orders", { fields: ["nothing__text"] }),
    "invalid_field_key",
  );
  await run(
    "denied: limit too large",
    s.rows(w.ann, id, "orders", { limit: 500 }),
    "invalid_request",
  );
  const first = rowIds[0]!;
  const got = await run("row", s.row(w.ann, id, "orders", first), null);
  expect(got.data.row.version).toBe(1);
  await run(
    "update row",
    s.updateRow(w.ann, id, "orders", first, { units__integer: 6, note__text: "revised" }, 1),
    null,
  );
  await run(
    "denied: stale version",
    s.updateRow(w.ann, id, "orders", first, { units__integer: 7 }, 1),
    "version_conflict",
  );
  await run(
    "update row from the version just read",
    s.updateRow(
      w.ann,
      id,
      "orders",
      first,
      { units__integer: 7, note__text: null },
      await versionOf(id, "orders", first),
    ),
    null,
  );
  await run(
    "update row empties a value",
    s.updateRow(
      w.ann,
      id,
      "orders",
      first,
      { shipped__checkbox: null },
      await versionOf(id, "orders", first),
    ),
    null,
  );
  await run(
    "denied: update with a wrong value",
    s.updateRow(
      w.ann,
      id,
      "orders",
      first,
      { total__decimal: "12,5" },
      await versionOf(id, "orders", first),
    ),
    "invalid_value",
  );
  // Two clients read the same version: the first update wins, the second is refused and the first value remains.
  const readByBoth = await versionOf(id, "orders", first);
  await run(
    "first client updates",
    s.updateRow(w.ann, id, "orders", first, { units__integer: 30 }, readByBoth),
    null,
  );
  await run(
    "denied: second client updates from the same stale version",
    s.updateRow(w.ann, id, "orders", first, { units__integer: 31 }, readByBoth),
    "version_conflict",
  );
  const kept = await run("the first value remains", s.row(w.ann, id, "orders", first), null);
  expect(kept.data.row.data.units__integer).toBe(30);
  expect(kept.data.row.version).toBe(readByBoth + 1);
  await run("denied: unknown row", s.row(w.ann, id, "orders", "rec_missing"), "not_found");
  await run("archive row", s.archiveRow(w.ann, id, "orders", rowIds[4]!), null);
  await run("rows after archive", s.rows(w.ann, id, "orders", { sort: "units__integer" }), null);
  await run("archived rows", s.rows(w.ann, id, "orders", { archived: true }), null);
  await run(
    "denied: update an archived row",
    s.updateRow(
      w.ann,
      id,
      "orders",
      rowIds[4]!,
      { units__integer: 2 },
      await versionOf(id, "orders", rowIds[4]!),
    ),
    "row_archived",
  );
  await run(
    "denied: required field without default on a table with rows",
    s.addField(w.ann, id, "orders", { name: "region", type: "short_text", required: true }),
    "field_needs_default",
  );
  await run(
    "update field: preview a type change",
    s.updateField(w.ann, id, "orders", "units__integer", {
      type: "decimal",
      settings: { precision: 10, scale: 2 },
      preview: true,
    }),
    null,
  );
  await run(
    "update field: preview that cannot convert",
    s.updateField(w.ann, id, "orders", "note__text", { type: "integer", preview: true }),
    null,
  );
  await run(
    "denied: type change that cannot convert",
    s.updateField(w.ann, id, "orders", "note__text", {
      type: "integer",
      updatedAt: await fieldAt(id, "orders", "note__text"),
    }),
    "incompatible_values",
  );
  await run(
    "update field: rename",
    s.updateField(w.ann, id, "orders", "contact_email__email", {
      name: "billing_email",
      updatedAt: await fieldAt(id, "orders", "contact_email__email"),
    }),
    null,
  );
  await run(
    "rows after rename",
    s.rows(w.ann, id, "orders", { sort: "units__integer", fields: ["billing_email__email"] }),
    null,
  );
  await run("archive field", s.archiveField(w.ann, id, "orders", "billing_email__email"), null);
  await run("fields without archived", s.fields(w.ann, id, "orders"), null);
  await run("fields with archived", s.fields(w.ann, id, "orders", true), null);
  await run(
    "denied: archive a table another table points at",
    s.archiveTable(w.ann, id, "customers"),
    "table_in_use",
  );

  // ---- timeline and comments ----
  await run("timeline", s.timeline(w.ann, id, "orders", first), null);
  await run(
    "timeline activity",
    s.timeline(w.ann, id, "orders", first, { filter: "activity" }),
    null,
  );
  await run("timeline of an archived row", s.timeline(w.ann, id, "orders", rowIds[4]!), null);
  const note = await run(
    "comment",
    s.addComment(w.ann, id, "orders", first, "Please ship on Monday"),
    null,
  );
  const commentId = note.data.comment.id as string;
  await run(
    "denied: blank comment",
    s.addComment(w.ann, id, "orders", first, "  "),
    "invalid_value",
  );
  await run("comment get", s.comment(w.ann, id, commentId), null);
  await run("comment edit", s.editComment(w.ann, id, commentId, "Please ship on Tuesday"), null);
  await run(
    "timeline comments",
    s.timeline(w.ann, id, "orders", first, { filter: "comments" }),
    null,
  );
  await run("timeline counts", s.timeline(w.ann, id, "orders", first, { limit: 1 }), null);
  await run(
    "denied: unknown filter",
    s.timeline(w.ann, id, "orders", first, { filter: "everything" }),
    "invalid_request",
  );
  await run(
    "denied: comment on an unknown row",
    s.addComment(w.ann, id, "orders", "rec_missing", "Hello"),
    "not_found",
  );

  // ---- sharing ----
  const grants = await run("grants", s.grants(w.ann, id), null);
  const annGrant = grants.data.grants.find(
    (g: { subject: { id: string } }) => g.subject.id === w.ann.id,
  ).id as string;
  await run("candidates", s.candidates(w.ann, id), null);
  await run(
    "denied: grant to an unknown agent",
    s.grant(w.ann, id, { agent: "ag_missing_agent_x", role: "viewer" }),
    "invalid_subject",
  );
  await run(
    "denied: unknown role",
    s.grant(w.ann, id, { agent: w.bob.id, role: "admin" }),
    "invalid_request",
  );
  await run(
    "denied: a stranger shares",
    s.grant(w.bob, id, { agent: w.bob.id, role: "owner" }),
    "not_found",
  );
  const viewer = await run(
    "grant viewer",
    s.grant(w.ann, id, { agent: w.bob.id, role: "viewer" }),
    null,
  );
  const bobGrant = viewer.data.grant.id as string;
  await run(
    "viewer reads",
    s.rows(w.bob, id, "orders", { sort: "units__integer", limit: 2 }),
    null,
  );
  await run("viewer reads the timeline", s.timeline(w.bob, id, "orders", first), null);
  await run(
    "denied: viewer adds a row",
    s.addRow(w.bob, id, "orders", { units__integer: 9 }),
    "forbidden",
  );
  await run(
    "denied: viewer updates a row",
    s.updateRow(
      w.bob,
      id,
      "orders",
      first,
      { units__integer: 9 },
      await versionOf(id, "orders", first),
    ),
    "forbidden",
  );
  await run("denied: viewer archives a row", s.archiveRow(w.bob, id, "orders", first), "forbidden");
  await run("denied: viewer comments", s.addComment(w.bob, id, "orders", first, "Hi"), "forbidden");
  await run("denied: viewer adds a table", s.createTable(w.bob, id, { key: "extra" }), "forbidden");
  await run(
    "denied: viewer adds a field",
    s.addField(w.bob, id, "orders", { name: "extra", type: "short_text" }),
    "forbidden",
  );
  await run("denied: viewer renames", s.update(w.bob, id, { name: "Mine" }), "forbidden");
  await run("denied: viewer lists grants", s.grants(w.bob, id), "forbidden");
  await run("denied: viewer opens candidates", s.candidates(w.bob, id), "forbidden");
  await run("denied: viewer archives the database", s.archive(w.bob, id), "forbidden");
  await run("denied: viewer removes a comment", s.removeComment(w.bob, id, commentId), "forbidden");
  await run("grant commenter", s.updateGrant(w.ann, id, bobGrant, "commenter"), null);
  const bobNote = await run(
    "commenter comments",
    s.addComment(w.bob, id, "orders", first, "Noted"),
    null,
  );
  const bobNoteId = bobNote.data.comment.id as string;
  await run(
    "denied: commenter edits another's comment",
    s.editComment(w.bob, id, commentId, "Hijack"),
    "forbidden",
  );
  await run(
    "denied: commenter removes another's comment",
    s.removeComment(w.bob, id, commentId),
    "forbidden",
  );
  await run(
    "denied: commenter adds a row",
    s.addRow(w.bob, id, "orders", { units__integer: 9 }),
    "forbidden",
  );
  await run(
    "commenter edits own comment",
    s.editComment(w.bob, id, bobNoteId, "Noted twice"),
    null,
  );
  await run("commenter removes own comment", s.removeComment(w.bob, id, bobNoteId), null);
  await run("removed comment is gone", s.comment(w.bob, id, bobNoteId), "not_found");
  await run("grant editor", s.updateGrant(w.ann, id, bobGrant, "editor"), null);
  const bobRow = await run(
    "editor adds a row",
    s.addRow(w.bob, id, "orders", { units__integer: 9, note__text: "by bob" }),
    null,
  );
  await run(
    "editor updates a row",
    s.updateRow(
      w.bob,
      id,
      "orders",
      bobRow.data.row.id,
      { units__integer: 10 },
      bobRow.data.row.version,
    ),
    null,
  );
  await run("editor archives a row", s.archiveRow(w.bob, id, "orders", bobRow.data.row.id), null);
  await run(
    "denied: editor adds a field",
    s.addField(w.bob, id, "orders", { name: "extra", type: "short_text" }),
    "forbidden",
  );
  await run("denied: editor archives a table", s.archiveTable(w.bob, id, "orders"), "forbidden");
  await run(
    "denied: editor changes the grants",
    s.updateGrant(w.bob, id, bobGrant, "owner"),
    "forbidden",
  );
  await run("owner removes another's comment", s.removeComment(w.ann, id, commentId), null);
  await run("timeline after removal", s.timeline(w.ann, id, "orders", first), null);
  await run(
    "denied: last owner demoted",
    s.updateGrant(w.ann, id, annGrant, "viewer"),
    "last_owner",
  );
  await run("denied: last owner removed", s.revoke(w.ann, id, annGrant), "last_owner");
  await run("grant owner to another", s.updateGrant(w.ann, id, bobGrant, "owner"), null);
  await run("an owner steps down", s.updateGrant(w.bob, id, annGrant, "viewer"), null);
  await run("grants after", s.grants(w.bob, id), null);
  await run(
    "denied: demoted owner changes tables",
    s.updateTable(w.ann, id, "orders", "Mine", await tableAt(id, "orders")),
    "forbidden",
  );
  await run("restore the owner", s.updateGrant(w.bob, id, annGrant, "owner"), null);
  await run(
    "grant commenter to a team",
    s.grant(w.ann, id, { team: crew, role: "commenter" }),
    null,
  );
  await run("revoke", s.revoke(w.ann, id, bobGrant), null);
  await run("revoke twice", s.revoke(w.ann, id, bobGrant), "not_found");
  await run("access through the team remains", s.timeline(w.bob, id, "orders", first), null);

  // ---- sharing with people and the whole workspace ----
  const other = await seedWorld();
  const h = await seedHumans(w, other);
  const picked = await run(
    "candidates with people and the workspace",
    s.candidates(w.ann, id),
    null,
  );
  expect(picked.data.people.map((p: { id: string }) => p.id)).toEqual([h.eve, h.fay]);
  expect(picked.data.workspace).toMatchObject({ id: w.workspaceId });
  await run(
    "denied: a person who is not a member",
    s.grant(w.ann, id, { user: h.gus, role: "viewer" }),
    "invalid_subject",
  );
  await run(
    "denied: a member of another workspace",
    s.grant(w.ann, id, { user: h.hal, role: "viewer" }),
    "invalid_subject",
  );
  await run(
    "denied: an unknown person",
    s.grant(w.ann, id, { user: "us_missing_person", role: "viewer" }),
    "invalid_subject",
  );
  await run(
    "denied: a stranger shares with a person",
    s.grant(w.cy, id, { user: h.eve, role: "viewer" }),
    "not_found",
  );
  await run(
    "denied: unknown role for a person",
    s.grant(w.ann, id, { user: h.eve, role: "admin" }),
    "invalid_request",
  );
  const eve = await run(
    "grant a person",
    s.grant(w.ann, id, { user: h.eve, role: "viewer" }),
    null,
  );
  expect(eve.data.grant.subject).toMatchObject({
    type: "user",
    id: h.eve,
    name: "Eve Stone",
    email: `eve.${w.suffix}@example.com`,
  });
  await run(
    "grant a person without a last name",
    s.grant(w.ann, id, { user: h.fay, role: "commenter" }),
    null,
  );
  const eveAgain = await run(
    "change a person's role by granting again",
    s.grant(w.ann, id, { user: h.eve, role: "editor" }),
    null,
  );
  expect(eveAgain.data.grant.id).toBe(eve.data.grant.id);
  await run("denied: a team commenter lists grants", s.grants(w.bob, id), "forbidden");
  await run("a stranger cannot open it yet", s.get(w.cy, id), "not_found");
  const everyone = await run(
    "grant the whole workspace",
    s.grant(w.ann, id, { workspace: w.workspaceId, role: "viewer" }),
    null,
  );
  expect(everyone.data.grant.subject).toMatchObject({ type: "workspace", id: w.workspaceId });
  await run("every agent now opens it", s.get(w.cy, id), null);
  await run(
    "denied: the workspace grant is only a viewer",
    s.updateTable(w.cy, id, "orders", "Mine", await tableAt(id, "orders")),
    "forbidden",
  );
  const listed = await run("grants with people and the workspace", s.grants(w.ann, id), null);
  expect(
    listed.data.grants.map((g: { subject: { type: string } }) => g.subject.type).sort(),
  ).toEqual(["agent", "team", "user", "user", "workspace"]);
  await run(
    "change the workspace role",
    s.updateGrant(w.ann, id, everyone.data.grant.id, "commenter"),
    null,
  );
  await run("revoke a person", s.revoke(w.ann, id, eve.data.grant.id), null);
  await run("revoke the workspace", s.revoke(w.ann, id, everyone.data.grant.id), null);
  await run("a stranger loses it again", s.get(w.cy, id), "not_found");
  await run("grants after revoking", s.grants(w.ann, id), null);

  // ---- storage and the end of life ----
  await run("usage", s.usage(w.ann, id), null);
  await run("usage measured again", s.usage(w.ann, id, true), null);
  await run("archive table", s.archiveTable(w.ann, id, "orders"), null);
  await run("overview after", s.overview(w.ann, id), null);
  await run("archive database", s.archive(w.ann, id), null);
  await run("denied: open an archived database", s.get(w.ann, id), "not_found");
  await run(
    "denied: write to an archived database",
    s.addRow(w.ann, id, "customers", { name__text: "Late" }),
    "not_found",
  );
  await run("list archived", s.list(w.ann, true), null);
  await run("list after archive", s.list(w.ann), null);
  return trace;
}

describe("Databases: the API and the CLI give the same answers", () => {
  it("runs the whole scenario through both and compares every step", async () => {
    const byApi = await scenario(apiDatabases);
    const byCli = await scenario(cliDatabases);
    expect(byCli.map((x) => x.step)).toEqual(byApi.map((x) => x.step));
    for (const [i, row] of byApi.entries()) expect(byCli[i], row.step).toEqual(row);
    expect(byApi.filter((x) => x.ok).length).toBeGreaterThan(60);
    const codes = new Set(byApi.filter((x) => !x.ok).map((x) => x.code));
    for (const code of [
      "forbidden",
      "not_found",
      "invalid_request",
      "invalid_field",
      "invalid_field_key",
      "invalid_value",
      "invalid_filter",
      "invalid_cursor",
      "version_conflict",
      "row_archived",
      "last_owner",
      "name_taken",
      "field_needs_default",
    ]) {
      expect(codes.has(code), code).toBe(true);
    }
  });
});

describe("the CLI on its own", () => {
  it("refuses a name with __ before it sends anything, in the server's words", async () => {
    const w = await seedWorld();
    const database = (await api(w.ann, "POST", "/v1/databases", { name: "Local" })).data.database
      .id as string;
    await api(w.ann, "POST", `/v1/databases/${database}/tables`, { key: "orders" });
    const sent = await cli(
      w.ann,
      "databases",
      "fields",
      "add",
      database,
      "orders",
      "--name",
      "contact_email__email",
      "--type",
      "email",
    );
    const served = await api(w.ann, "POST", `/v1/databases/${database}/tables/orders/fields`, {
      name: "contact_email__email",
      type: "email",
    });
    expect(sent).toMatchObject({ ok: false, code: "invalid_field", exit: 3 });
    expect(sent.data.error.message).toBe(served.data.error.message);
    expect(sent.data.error.message).toMatch(/give the bare name and the type separately/i);
    // Nothing was created.
    expect(
      (await api(w.ann, "GET", `/v1/databases/${database}/tables/orders/fields`)).data.fields,
    ).toEqual([]);
    // The bare name and the type, given separately, work.
    expect(
      (
        await cli(
          w.ann,
          "databases",
          "fields",
          "add",
          database,
          "orders",
          "--name",
          "contact_email",
          "--type",
          "email",
        )
      ).data.field.key,
    ).toBe("contact_email__email");
  });

  it("never replaces a newer edit: no version is 428 on the API and a usage error on the CLI, and nothing changes either way", async () => {
    const w = await seedWorld();
    const database = (await api(w.ann, "POST", "/v1/databases", { name: "Versions" })).data.database
      .id as string;
    await api(w.ann, "POST", `/v1/databases/${database}/tables`, {
      key: "items",
      fields: [{ name: "n", type: "integer" }],
    });
    const row = (
      await api(w.ann, "POST", `/v1/databases/${database}/tables/items/rows`, {
        data: { n__integer: 1 },
      })
    ).data.row as { id: string; version: number };
    const rowUrl = `/v1/databases/${database}/tables/items/rows/${row.id}`;
    const read = async () =>
      (await api(w.ann, "GET", rowUrl)).data.row as {
        version: number;
        data: Record<string, number>;
      };

    // A row without a version.
    const viaApi = await api(w.ann, "PATCH", rowUrl, { data: { n__integer: 2 } });
    expect(viaApi).toMatchObject({ ok: false, status: 428, code: "version_required" });
    const viaCli = await cli(
      w.ann,
      "databases",
      "rows",
      "update",
      database,
      "items",
      row.id,
      "--set",
      "n__integer=2",
    );
    expect(viaCli).toMatchObject({ ok: false, code: "usage", exit: 1 });
    expect(viaCli.data.error.message).toMatch(/--version is required/);
    expect(viaCli.data.error.message).toMatch(/rows get/);
    expect(viaCli.data.error.message).toMatch(/never replaces a newer edit/);
    expect(await read()).toMatchObject({ version: 1, data: { n__integer: 1 } });

    // A table label and a field without updatedAt.
    const table = (await api(w.ann, "GET", `/v1/databases/${database}/tables/items`)).data
      .table as { label: string; updatedAt: number; fields: { key: string; updatedAt: number }[] };
    expect(
      await api(w.ann, "PATCH", `/v1/databases/${database}/tables/items`, { label: "Things" }),
    ).toMatchObject({ status: 428, code: "version_required" });
    const tableCli = await cli(
      w.ann,
      "databases",
      "tables",
      "update",
      database,
      "items",
      "--label",
      "Things",
    );
    expect(tableCli).toMatchObject({ ok: false, code: "usage", exit: 1 });
    expect(tableCli.data.error.message).toMatch(/--updated-at is required.*tables get/);
    const fieldUrl = `/v1/databases/${database}/tables/items/fields/n__integer`;
    expect(await api(w.ann, "PATCH", fieldUrl, { label: "Count" })).toMatchObject({
      status: 428,
      code: "version_required",
    });
    const fieldCli = await cli(
      w.ann,
      "databases",
      "fields",
      "update",
      database,
      "items",
      "n__integer",
      "--label",
      "Count",
    );
    expect(fieldCli).toMatchObject({ ok: false, code: "usage", exit: 1 });
    expect(fieldCli.data.error.message).toMatch(/--updated-at is required.*fields get/);
    // A preview needs none, on either interface.
    expect(await api(w.ann, "PATCH", fieldUrl, { label: "Count", preview: true })).toMatchObject({
      ok: true,
    });
    expect(
      await cli(
        w.ann,
        "databases",
        "fields",
        "update",
        database,
        "items",
        "n__integer",
        "--label",
        "Count",
        "--preview",
      ),
    ).toMatchObject({ ok: true });
    const unchanged = (await api(w.ann, "GET", `/v1/databases/${database}/tables/items`)).data
      .table as typeof table;
    expect(unchanged.label).toBe(table.label);
    expect(unchanged.updatedAt).toBe(table.updatedAt);
    expect(unchanged.fields.find((f) => f.key === "n__integer")).toEqual(
      table.fields.find((f) => f.key === "n__integer"),
    );

    // The numbers as read go through, and a second client holding the old numbers gets 409 on both interfaces.
    const stale = {
      version: row.version,
      table: table.updatedAt,
      field: table.fields.find((f) => f.key === "n__integer")!.updatedAt,
    };
    expect(
      (
        await cli(
          w.ann,
          "databases",
          "rows",
          "update",
          database,
          "items",
          row.id,
          "--set",
          "n__integer=5",
          "--version",
          String(stale.version),
        )
      ).ok,
    ).toBe(true);
    expect(
      (
        await cli(
          w.ann,
          "databases",
          "tables",
          "update",
          database,
          "items",
          "--label",
          "Things",
          "--updated-at",
          String(stale.table),
        )
      ).ok,
    ).toBe(true);
    expect(
      (
        await cli(
          w.ann,
          "databases",
          "fields",
          "update",
          database,
          "items",
          "n__integer",
          "--label",
          "Count",
          "--updated-at",
          String(stale.field),
        )
      ).ok,
    ).toBe(true);
    const lateRow = await cli(
      w.ann,
      "databases",
      "rows",
      "update",
      database,
      "items",
      row.id,
      "--set",
      "n__integer=6",
      "--version",
      String(stale.version),
    );
    expect(lateRow).toMatchObject({ ok: false, code: "version_conflict", exit: 3 });
    expect(lateRow.data.error.message).toBe(
      (await api(w.ann, "PATCH", rowUrl, { data: { n__integer: 6 }, version: stale.version })).data
        .error.message,
    );
    expect(
      await cli(
        w.ann,
        "databases",
        "tables",
        "update",
        database,
        "items",
        "--label",
        "Late",
        "--updated-at",
        String(stale.table),
      ),
    ).toMatchObject({ ok: false, code: "version_conflict", exit: 3 });
    expect(
      await cli(
        w.ann,
        "databases",
        "fields",
        "update",
        database,
        "items",
        "n__integer",
        "--label",
        "Late",
        "--updated-at",
        String(stale.field),
      ),
    ).toMatchObject({ ok: false, code: "version_conflict", exit: 3 });
    expect(await read()).toMatchObject({ version: 2, data: { n__integer: 5 } });
    const after = (await api(w.ann, "GET", `/v1/databases/${database}/tables/items`)).data
      .table as typeof table;
    expect(after.label).toBe("Things");
    expect(after.fields.find((f) => f.key === "n__integer")).toMatchObject({ label: "Count" });
  });

  it("shows the version and updatedAt a person needs to copy", async () => {
    const w = await seedWorld();
    const database = (await api(w.ann, "POST", "/v1/databases", { name: "Copyable" })).data.database
      .id as string;
    await api(w.ann, "POST", `/v1/databases/${database}/tables`, {
      key: "items",
      fields: [{ name: "n", type: "integer" }],
    });
    const row = (
      await api(w.ann, "POST", `/v1/databases/${database}/tables/items/rows`, {
        data: { n__integer: 1 },
      })
    ).data.row.id as string;
    const table = (await api(w.ann, "GET", `/v1/databases/${database}/tables/items`)).data
      .table as { updatedAt: number; fields: { updatedAt: number }[] };
    // The JSON output carries what the API sends.
    expect(
      (await cli(w.ann, "databases", "tables", "get", database, "items")).data.table.updatedAt,
    ).toBe(table.updatedAt);
    expect(
      (await cli(w.ann, "databases", "fields", "get", database, "items", "n__integer")).data.field
        .updatedAt,
    ).toBe(table.fields[0]!.updatedAt);
    const { runCommandLine: run } = await import("../../../cli/src/main");
    const { TEST_ORIGIN, request } = await import("../support/app");
    const text = async (...argv: string[]) => {
      const out: string[] = [];
      await run(argv, {
        env: { AGENTICID_API_KEY: w.ann.key, AGENTICID_API_URL: TEST_ORIGIN },
        tty: true,
        stdin: async () => "",
        secret: async () => null,
        out: (t) => void out.push(t),
        bytes: () => {},
        err: () => {},
        configDir: "/cfg",
        readFile: async () => {
          throw Object.assign(new Error("No such file"), { code: "ENOENT" });
        },
        writeFile: async () => {},
        fetch: async (input: string | URL | Request, init?: RequestInit) => {
          const url = new URL(String(input));
          const headers = Object.fromEntries(
            Object.entries((init?.headers ?? {}) as Record<string, string>),
          );
          const method = init?.method ?? "GET";
          return request(url.pathname + url.search, {
            bearer: headers.authorization?.replace("Bearer ", ""),
            method: method === "GET" ? undefined : (method as "POST"),
            body: init?.body as string | undefined,
            headers: init?.body ? { "content-type": "application/json" } : undefined,
          });
        },
      });
      return out.join("");
    };
    const stamp = String(table.updatedAt);
    const fieldStamp = String(table.fields[0]!.updatedAt);
    expect(await text("databases", "tables", "get", database, "items")).toContain(
      `Updated-at ${stamp}`,
    );
    expect(await text("databases", "tables", "list", database)).toMatch(
      new RegExp(`UPDATED-AT[\\s\\S]*${stamp}`),
    );
    expect(await text("databases", "tables", "get", database, "items")).toContain(fieldStamp);
    expect(await text("databases", "fields", "get", database, "items", "n__integer")).toContain(
      `Updated-at ${fieldStamp}`,
    );
    expect(await text("databases", "fields", "list", database, "items")).toMatch(
      new RegExp(`UPDATED-AT[\\s\\S]*${fieldStamp}`),
    );
    expect(await text("databases", "rows", "get", database, "items", row)).toContain("(version 1");
    expect(await text("databases", "rows", "list", database, "items")).toMatch(/VER/);
  });

  it("follows the cursors with --all and keeps commas inside a filter", async () => {
    const w = await seedWorld();
    const database = (await api(w.ann, "POST", "/v1/databases", { name: "Paged" })).data.database
      .id as string;
    await api(w.ann, "POST", `/v1/databases/${database}/tables`, {
      key: "items",
      fields: [
        { name: "n", type: "integer" },
        { name: "kind", type: "short_text" },
      ],
    });
    for (let n = 1; n <= 7; n++) {
      await api(w.ann, "POST", `/v1/databases/${database}/tables/items/rows`, {
        data: { n__integer: n, kind__text: n % 2 ? "odd, big" : "even" },
      });
    }
    const all = await cli(
      w.ann,
      "databases",
      "rows",
      "list",
      database,
      "items",
      "--sort",
      "n__integer",
      "--limit",
      "3",
      "--all",
    );
    expect(all.data.rows.map((r: { data: Record<string, number> }) => r.data.n__integer)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(all.data).toMatchObject({ next: null, total: 7 });
    const odd = await cli(
      w.ann,
      "databases",
      "rows",
      "list",
      database,
      "items",
      "--sort",
      "n__integer",
      "--filter",
      "kind__text:eq:odd, big",
    );
    expect(odd.data.rows).toHaveLength(4);
    const some = await cli(
      w.ann,
      "databases",
      "rows",
      "list",
      database,
      "items",
      "--sort",
      "n__integer",
      "--filter",
      "n__integer:in:2,4,9",
      "-q",
      "even",
    );
    expect(some.data.rows.map((r: { data: Record<string, number> }) => r.data.n__integer)).toEqual([
      2, 4,
    ]);
  });

  it("coerces --set by the key's type and rejects malformed input as a usage error", async () => {
    const w = await seedWorld();
    const database = (await api(w.ann, "POST", "/v1/databases", { name: "Typed" })).data.database
      .id as string;
    await api(w.ann, "POST", `/v1/databases/${database}/tables`, {
      key: "items",
      fields: [
        { name: "n", type: "integer" },
        { name: "done", type: "checkbox" },
        { name: "label", type: "short_text" },
      ],
    });
    const added = await cli(
      w.ann,
      "databases",
      "rows",
      "add",
      database,
      "items",
      "--set",
      "n__integer=12",
      "--set",
      "done__checkbox=true",
      "--set",
      "label__text=007",
      "--data",
      '{"label__text":"overridden"}',
    );
    expect(added.data.row.data).toMatchObject({
      n__integer: 12,
      done__checkbox: true,
      label__text: "007",
    });
    const emptied = await cli(
      w.ann,
      "databases",
      "rows",
      "update",
      database,
      "items",
      added.data.row.id,
      "--set",
      "n__integer=null",
      "--version",
      String(added.data.row.version),
    );
    expect(emptied.data.row.data.n__integer).toBeNull();
    expect(
      await cli(w.ann, "databases", "rows", "add", database, "items", "--data", "[1]"),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(w.ann, "databases", "rows", "add", database, "items", "--data", "{not json"),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(w.ann, "databases", "rows", "add", database, "items", "--set", "justakey"),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(w.ann, "databases", "grants", "grant", database, "--role", "viewer"),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(
        w.ann,
        "databases",
        "grants",
        "grant",
        database,
        "--agent",
        w.bob.id,
        "--team",
        w.allAgents,
        "--role",
        "viewer",
      ),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(
        w.ann,
        "databases",
        "tables",
        "create",
        database,
        "--key",
        "t",
        "--field",
        "just_a_name",
      ),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(
        w.ann,
        "databases",
        "tables",
        "create",
        database,
        "--key",
        "t",
        "--field",
        "a:integer",
        "--fields-json",
        "[]",
      ),
    ).toMatchObject({ ok: false, exit: 1 });
  });

  it("shares with a person by id or email and with the workspace, with clear errors", async () => {
    const w = await seedWorld();
    const other = await seedWorld();
    const h = await seedHumans(w, other);
    const database = (await api(w.ann, "POST", "/v1/databases", { name: "People" })).data.database
      .id as string;
    const byEmail = await cli(
      w.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--user",
      `EVE.${w.suffix}@Example.com`,
      "--role",
      "viewer",
    );
    expect(byEmail.data.grant).toMatchObject({
      role: "viewer",
      subject: { type: "user", id: h.eve, name: "Eve Stone" },
    });
    const byId = await cli(
      w.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--user",
      h.fay,
      "--role",
      "commenter",
    );
    expect(byId.data.grant.subject).toMatchObject({
      type: "user",
      id: h.fay,
      email: `fay.${w.suffix}@example.com`,
    });
    const whole = await cli(
      w.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--workspace",
      "--role",
      "viewer",
    );
    expect(whole.data.grant.subject).toMatchObject({ type: "workspace", id: w.workspaceId });
    // A person who has signed in but is not a member, a member of another workspace and an unknown email are refused.
    const stranger = await cli(
      w.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--user",
      `gus.${w.suffix}@example.com`,
      "--role",
      "viewer",
    );
    expect(stranger).toMatchObject({ ok: false, code: "not_found", exit: 3 });
    expect(stranger.data.error.message).toMatch(/members of this workspace who have signed in/i);
    expect(
      await cli(
        w.ann,
        "databases",
        "grants",
        "grant",
        database,
        "--user",
        "nobody@example.com",
        "--role",
        "viewer",
      ),
    ).toMatchObject({ ok: false, code: "not_found", exit: 3 });
    const sentId = await cli(
      w.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--user",
      h.gus,
      "--role",
      "viewer",
    );
    const servedId = await api(w.ann, "POST", `/v1/databases/${database}/grants`, {
      subjectType: "user",
      subjectId: h.gus,
      role: "viewer",
    });
    expect(sentId).toMatchObject({ ok: false, code: "invalid_subject", exit: 3 });
    expect(sentId.data.error.message).toBe(servedId.data.error.message);
    // The API refuses a workspace id that is not this one; the CLI always sends this workspace's own id.
    expect(
      (
        await api(w.ann, "POST", `/v1/databases/${database}/grants`, {
          subjectType: "workspace",
          subjectId: other.workspaceId,
          role: "viewer",
        })
      ).code,
    ).toBe("invalid_subject");
    expect(
      (
        await api(w.ann, "POST", `/v1/databases/${database}/grants`, {
          subjectType: "user",
          subjectId: h.hal,
          role: "viewer",
        })
      ).code,
    ).toBe("invalid_subject");
    // Exactly one subject flag.
    expect(
      await cli(
        w.ann,
        "databases",
        "grants",
        "grant",
        database,
        "--user",
        h.eve,
        "--workspace",
        "--role",
        "viewer",
      ),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(
        w.ann,
        "databases",
        "grants",
        "grant",
        database,
        "--user",
        h.eve,
        "--agent",
        "bob",
        "--role",
        "viewer",
      ),
    ).toMatchObject({ ok: false, exit: 1 });
    // The candidates list people and the workspace, and the plain text output shows them.
    const candidates = await cli(w.ann, "databases", "candidates", database);
    expect(candidates.data.people).toEqual([
      { id: h.eve, name: "Eve Stone", email: `eve.${w.suffix}@example.com` },
      { id: h.fay, name: "Fay", email: `fay.${w.suffix}@example.com` },
    ]);
    expect(candidates.data.workspace).toMatchObject({ id: w.workspaceId });
    // Human output.
    const text = async (...argv: string[]) => {
      const out: string[] = [];
      const { runCommandLine: run } = await import("../../../cli/src/main");
      const { TEST_ORIGIN, request } = await import("../support/app");
      await run(argv, {
        env: { AGENTICID_API_KEY: w.ann.key, AGENTICID_API_URL: TEST_ORIGIN },
        tty: true,
        stdin: async () => "",
        secret: async () => null,
        out: (t) => void out.push(t),
        bytes: () => {},
        err: () => {},
        configDir: "/cfg",
        readFile: async () => {
          throw Object.assign(new Error("No such file"), { code: "ENOENT" });
        },
        writeFile: async () => {},
        fetch: async (input: string | URL | Request, init?: RequestInit) => {
          const url = new URL(String(input));
          const headers = Object.fromEntries(
            Object.entries((init?.headers ?? {}) as Record<string, string>),
          );
          const method = init?.method ?? "GET";
          return request(url.pathname + url.search, {
            bearer: headers.authorization?.replace("Bearer ", ""),
            method: method === "GET" ? undefined : (method as "POST"),
            body: init?.body as string | undefined,
            headers: init?.body ? { "content-type": "application/json" } : undefined,
          });
        },
      });
      return out.join("");
    };
    const grantsText = await text("databases", "grants", "list", database);
    expect(grantsText).toContain(`Eve Stone <eve.${w.suffix}@example.com>`);
    expect(grantsText).toMatch(/workspace\s.*every agent and every member/);
    const candidatesText = await text("databases", "candidates", database);
    expect(candidatesText).toContain(`eve.${w.suffix}@example.com`);
    expect(candidatesText).toMatch(/workspace/);
  });

  it("shares by agent slug and by team name, and shows databases in the agent's activity feed", async () => {
    const w = await seedWorld();
    const database = (await api(w.ann, "POST", "/v1/databases", { name: "Shared" })).data.database
      .id as string;
    const bySlug = await cli(
      w.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--agent",
      "bob",
      "--role",
      "viewer",
    );
    expect(bySlug.data.grant).toMatchObject({ role: "viewer", subject: { id: w.bob.id } });
    const crew = (await api(w.ann, "POST", "/v1/teams", { name: "Crew" })).data.team.id as string;
    const byName = await cli(
      w.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--team",
      "Crew",
      "--role",
      "commenter",
    );
    expect(byName.data.grant).toMatchObject({ role: "commenter", subject: { id: crew } });
    const feed = await cli(w.ann, "agents", "activity", "ann", "--type", "database");
    expect(feed.ok).toBe(true);
    expect(feed.data.events.length).toBeGreaterThan(0);
    expect(feed.data.events.every((e: { type: string }) => e.type === "database")).toBe(true);
    const profile = await cli(w.ann, "agents", "profile", "ann");
    expect(profile.data.counts.databases).toBeGreaterThan(0);
  });
});

// ---- the role matrix, over HTTP with agent keys ----

const ROLES = ["viewer", "commenter", "editor", "owner"] as const;
type Role = (typeof ROLES)[number];
const rank = (r: Role) => ROLES.indexOf(r);

type Ctx = {
  id: string;
  owner: World["ann"];
  row: string;
  comment: string;
  sequence: () => number;
};
type Op = {
  name: string;
  min: Role;
  run: (who: { key: string; id: string }, c: Ctx) => Promise<Outcome & { status: number }>;
};

const d = (c: Ctx) => `/v1/databases/${c.id}`;

/** Every operation with the lowest role that may use it. Operations that destroy something make their own target first. */
const OPERATIONS: Op[] = [
  { name: "GET database", min: "viewer", run: (w, c) => api(w, "GET", d(c)) },
  {
    name: "GET navigation",
    min: "viewer",
    run: (w, c) => api(w, "GET", `/v1/databases/navigation?databaseId=${c.id}`),
  },
  { name: "GET overview", min: "viewer", run: (w, c) => api(w, "GET", `${d(c)}/overview`) },
  { name: "GET usage", min: "viewer", run: (w, c) => api(w, "GET", `${d(c)}/usage`) },
  { name: "GET tables", min: "viewer", run: (w, c) => api(w, "GET", `${d(c)}/tables`) },
  { name: "GET table", min: "viewer", run: (w, c) => api(w, "GET", `${d(c)}/tables/orders`) },
  {
    name: "GET fields",
    min: "viewer",
    run: (w, c) => api(w, "GET", `${d(c)}/tables/orders/fields`),
  },
  {
    name: "GET field",
    min: "viewer",
    run: (w, c) => api(w, "GET", `${d(c)}/tables/orders/fields/units__integer`),
  },
  {
    name: "GET rows",
    min: "viewer",
    run: (w, c) => api(w, "GET", `${d(c)}/tables/orders/rows?sort=units__integer&limit=1`),
  },
  {
    name: "GET row",
    min: "viewer",
    run: (w, c) => api(w, "GET", `${d(c)}/tables/orders/rows/${c.row}`),
  },
  {
    name: "GET timeline with counts",
    min: "viewer",
    run: (w, c) => api(w, "GET", `${d(c)}/tables/orders/rows/${c.row}/timeline`),
  },
  {
    name: "GET comment",
    min: "viewer",
    run: (w, c) => api(w, "GET", `${d(c)}/comments/${c.comment}`),
  },
  {
    name: "POST comment",
    min: "commenter",
    run: (w, c) =>
      api(w, "POST", `${d(c)}/tables/orders/rows/${c.row}/comments`, { body: "Looks good" }),
  },
  {
    name: "PATCH own comment",
    min: "commenter",
    run: async (w, c) => {
      const made = await api(w, "POST", `${d(c)}/tables/orders/rows/${c.row}/comments`, {
        body: "Mine",
      });
      return made.ok
        ? api(w, "PATCH", `${d(c)}/comments/${made.data.comment.id}`, { body: "Mine, edited" })
        : made;
    },
  },
  {
    name: "DELETE own comment",
    min: "commenter",
    run: async (w, c) => {
      const made = await api(w, "POST", `${d(c)}/tables/orders/rows/${c.row}/comments`, {
        body: "Mine",
      });
      return made.ok ? api(w, "DELETE", `${d(c)}/comments/${made.data.comment.id}`) : made;
    },
  },
  {
    name: "POST row",
    min: "editor",
    run: (w, c) =>
      api(w, "POST", `${d(c)}/tables/orders/rows`, { data: { units__integer: 40 + c.sequence() } }),
  },
  {
    name: "PATCH row",
    min: "editor",
    run: async (w, c) => {
      const version = (await api(c.owner, "GET", `${d(c)}/tables/orders/rows/${c.row}`)).data.row
        .version as number;
      return api(w, "PATCH", `${d(c)}/tables/orders/rows/${c.row}`, {
        data: { note__text: `by ${w.id}` },
        version,
      });
    },
  },
  {
    name: "POST row archive",
    min: "editor",
    run: async (w, c) =>
      api(
        w,
        "POST",
        `${d(c)}/tables/orders/rows/${(await api(c.owner, "POST", `${d(c)}/tables/orders/rows`, { data: { units__integer: 60 + c.sequence() } })).data.row.id}/archive`,
      ),
  },
  {
    name: "PATCH database",
    min: "owner",
    run: (w, c) => api(w, "PATCH", d(c), { description: `Set by ${w.id}` }),
  },
  { name: "POST provision", min: "editor", run: (w, c) => api(w, "POST", `${d(c)}/provision`) },
  {
    name: "POST table",
    min: "owner",
    run: (w, c) => api(w, "POST", `${d(c)}/tables`, { key: `t${c.sequence()}` }),
  },
  {
    name: "PATCH table",
    min: "owner",
    run: async (w, c) => {
      const updatedAt = (await api(c.owner, "GET", `${d(c)}/tables/orders`)).data.table
        .updatedAt as number;
      return api(w, "PATCH", `${d(c)}/tables/orders`, { label: "Orders", updatedAt });
    },
  },
  {
    name: "POST table archive",
    min: "owner",
    run: async (w, c) =>
      api(
        w,
        "POST",
        `${d(c)}/tables/${(await api(c.owner, "POST", `${d(c)}/tables`, { key: `a${c.sequence()}` })).data.table.key}/archive`,
      ),
  },
  {
    name: "POST field",
    min: "owner",
    run: (w, c) =>
      api(w, "POST", `${d(c)}/tables/orders/fields`, {
        name: `f${c.sequence()}`,
        type: "short_text",
      }),
  },
  {
    name: "PATCH field",
    min: "owner",
    run: async (w, c) => {
      const updatedAt = (await api(c.owner, "GET", `${d(c)}/tables/orders/fields/note__text`)).data
        .field.updatedAt as number;
      return api(w, "PATCH", `${d(c)}/tables/orders/fields/note__text`, {
        label: "Note",
        updatedAt,
      });
    },
  },
  {
    name: "POST field archive",
    min: "owner",
    run: async (w, c) =>
      api(
        w,
        "POST",
        `${d(c)}/tables/orders/fields/${(await api(c.owner, "POST", `${d(c)}/tables/orders/fields`, { name: `g${c.sequence()}`, type: "short_text" })).data.field.key}/archive`,
      ),
  },
  { name: "GET grants", min: "owner", run: (w, c) => api(w, "GET", `${d(c)}/grants`) },
  { name: "GET candidates", min: "owner", run: (w, c) => api(w, "GET", `${d(c)}/candidates`) },
  {
    name: "POST grant",
    min: "owner",
    run: (w, c) =>
      api(w, "POST", `${d(c)}/grants`, { subjectType: "agent", subjectId: w.id, role: "owner" }),
  },
  {
    name: "PATCH grant",
    min: "owner",
    run: async (w, c) =>
      api(w, "PATCH", `${d(c)}/grants/${(await listGrant(c, "dee")) ?? "dg_none"}`, {
        role: "editor",
      }),
  },
  {
    name: "DELETE grant",
    min: "owner",
    run: async (w, c) => {
      const other = await api(c.owner, "POST", `${d(c)}/grants`, {
        subjectType: "team",
        subjectId: ALL_AGENTS.id,
        role: "viewer",
      });
      return api(w, "DELETE", `${d(c)}/grants/${other.data.grant.id}`);
    },
  },
];
const ALL_AGENTS = { id: "" };
const listGrant = async (c: Ctx, slug: string) =>
  (
    (await api(c.owner, "GET", `${d(c)}/grants`)).data.grants as {
      id: string;
      subject: { name: string };
    }[]
  ).find((g) => g.subject.name.toLowerCase() === slug)?.id;

async function fixture() {
  const w = await seedWorld();
  ALL_AGENTS.id = w.allAgents;
  const id = (await api(w.ann, "POST", "/v1/databases", { name: "Matrix" })).data.database
    .id as string;
  const people: Record<Role, World["ann"]> = {
    viewer: w.bob,
    commenter: w.cy,
    editor: w.dee,
    owner: w.ann,
  };
  await api(w.ann, "POST", `/v1/databases/${id}/tables`, {
    key: "customers",
    fields: [{ name: "name", type: "short_text" }],
  });
  await api(w.ann, "POST", `/v1/databases/${id}/tables`, {
    key: "orders",
    fields: [
      { name: "customer", type: "relation", settings: { table: "customers" } },
      { name: "units", type: "integer" },
      { name: "note", type: "short_text" },
    ],
  });
  const customer = (
    await api(w.ann, "POST", `/v1/databases/${id}/tables/customers/rows`, {
      data: { name__text: "Acme" },
    })
  ).data.row.id as string;
  const row = (
    await api(w.ann, "POST", `/v1/databases/${id}/tables/orders/rows`, {
      data: { units__integer: 1, customer__relation: customer },
    })
  ).data.row.id as string;
  const comment = (
    await api(w.ann, "POST", `/v1/databases/${id}/tables/orders/rows/${row}/comments`, {
      body: "First",
    })
  ).data.comment.id as string;
  for (const role of ["viewer", "commenter", "editor"] as const) {
    await api(w.ann, "POST", `/v1/databases/${id}/grants`, {
      subjectType: "agent",
      subjectId: people[role].id,
      role,
    });
  }
  let n = 0;
  return {
    w,
    id,
    people,
    row,
    customer,
    comment,
    ctx: { id, owner: w.ann, row, comment, sequence: () => ++n },
  };
}

describe("Databases: what each role may do (HTTP, agent keys)", () => {
  it("allows an operation from its lowest role up and answers 403 below it", async () => {
    const f = await fixture();
    const seen = new Set<string>();
    for (const op of OPERATIONS) {
      for (const role of ROLES) {
        const out = await op.run(f.people[role], f.ctx);
        const allowed = rank(role) >= rank(op.min);
        if (allowed) {
          expect(
            { op: op.name, role, ok: out.ok, code: out.code },
            JSON.stringify(out.data),
          ).toEqual({ op: op.name, role, ok: true, code: null });
        } else {
          expect({ op: op.name, role, code: out.code, status: out.status }).toEqual({
            op: op.name,
            role,
            code: "forbidden",
            status: 403,
          });
        }
        seen.add(`${op.name}:${role}`);
      }
    }
    expect(seen.size).toBe(OPERATIONS.length * ROLES.length);
  });

  it("keeps archive and the database operations behind the right role", async () => {
    const f = await fixture();
    for (const role of ["viewer", "commenter", "editor"] as const) {
      expect(await api(f.people[role], "POST", `/v1/databases/${f.id}/archive`)).toMatchObject({
        status: 403,
        code: "forbidden",
      });
    }
    expect((await api(f.people.owner, "POST", `/v1/databases/${f.id}/archive`)).ok).toBe(true);
    for (const role of ROLES) {
      expect((await api(f.people[role], "GET", `/v1/databases/${f.id}`)).ok, role).toBe(false);
    }
    for (const role of ROLES) {
      expect(
        (await api(f.people[role], "GET", "/v1/databases?archived=true")).data.databases.map(
          (x: { id: string }) => x.id,
        ),
        role,
      ).toContain(f.id);
    }
  });

  it("lets an Owner remove another's comment while a Commenter cannot", async () => {
    const f = await fixture();
    expect(
      await api(f.people.commenter, "DELETE", `/v1/databases/${f.id}/comments/${f.comment}`),
    ).toMatchObject({ status: 403, code: "forbidden" });
    expect(
      await api(f.people.commenter, "PATCH", `/v1/databases/${f.id}/comments/${f.comment}`, {
        body: "x",
      }),
    ).toMatchObject({ status: 403, code: "forbidden" });
    expect(
      (await api(f.people.owner, "DELETE", `/v1/databases/${f.id}/comments/${f.comment}`)).data,
    ).toEqual({ id: f.comment, removed: true });
  });

  it("shows a Viewer the counts and the relation labels", async () => {
    const f = await fixture();
    const timeline = await api(
      f.people.viewer,
      "GET",
      `/v1/databases/${f.id}/tables/orders/rows/${f.row}/timeline`,
    );
    expect(timeline.data.counts).toMatchObject({ comments: 1 });
    expect(timeline.data.counts.all).toBe(
      timeline.data.counts.comments + timeline.data.counts.activity,
    );
    const rows = await api(f.people.viewer, "GET", `/v1/databases/${f.id}/tables/orders/rows`);
    expect(rows.data.labels.customer__relation[f.customer]).toBe("Acme");
    const overview = await api(f.people.viewer, "GET", `/v1/databases/${f.id}/overview`);
    expect(overview.data.totals).toEqual({ tables: 2, rows: 2 });
  });

  it("applies the highest role when an agent has several grants", async () => {
    const f = await fixture();
    expect(
      await api(f.people.viewer, "POST", `/v1/databases/${f.id}/tables/orders/rows`, {
        data: { units__integer: 3 },
      }),
    ).toMatchObject({ status: 403 });
    await api(f.people.owner, "POST", `/v1/databases/${f.id}/grants`, {
      subjectType: "team",
      subjectId: f.w.allAgents,
      role: "editor",
    });
    expect(
      (
        await api(f.people.viewer, "POST", `/v1/databases/${f.id}/tables/orders/rows`, {
          data: { units__integer: 3 },
        })
      ).ok,
    ).toBe(true);
  });
});

describe("Databases: what a stranger learns", () => {
  it("answers the same safe not-found for another workspace, for an agent without a grant and for a database that does not exist", async () => {
    const f = await fixture();
    const outsider = await seedWorld();
    const strangers: [string, { key: string; id: string }][] = [
      ["another workspace", outsider.ann],
      ["no grant", f.w.boss],
    ];
    const targets = (id: string) =>
      [
        ["GET", `/v1/databases/${id}`],
        ["PATCH", `/v1/databases/${id}`, { name: "Mine" }],
        ["POST", `/v1/databases/${id}/archive`],
        ["POST", `/v1/databases/${id}/provision`],
        ["GET", `/v1/databases/navigation?databaseId=${id}`],
        ["GET", `/v1/databases/${id}/overview`],
        ["GET", `/v1/databases/${id}/usage`],
        ["GET", `/v1/databases/${id}/tables`],
        ["POST", `/v1/databases/${id}/tables`, { key: "x" }],
        ["GET", `/v1/databases/${id}/tables/orders`],
        ["PATCH", `/v1/databases/${id}/tables/orders`, { label: "X" }],
        ["POST", `/v1/databases/${id}/tables/orders/archive`],
        ["GET", `/v1/databases/${id}/tables/orders/fields`],
        ["POST", `/v1/databases/${id}/tables/orders/fields`, { name: "x", type: "short_text" }],
        ["GET", `/v1/databases/${id}/tables/orders/fields/units__integer`],
        ["PATCH", `/v1/databases/${id}/tables/orders/fields/units__integer`, { label: "X" }],
        ["POST", `/v1/databases/${id}/tables/orders/fields/units__integer/archive`],
        ["GET", `/v1/databases/${id}/tables/orders/rows`],
        ["POST", `/v1/databases/${id}/tables/orders/rows`, { data: {} }],
        ["GET", `/v1/databases/${id}/tables/orders/rows/${f.row}`],
        ["PATCH", `/v1/databases/${id}/tables/orders/rows/${f.row}`, { data: {} }],
        ["POST", `/v1/databases/${id}/tables/orders/rows/${f.row}/archive`],
        ["GET", `/v1/databases/${id}/tables/orders/rows/${f.row}/timeline`],
        ["POST", `/v1/databases/${id}/tables/orders/rows/${f.row}/comments`, { body: "x" }],
        ["GET", `/v1/databases/${id}/comments/${f.comment}`],
        ["PATCH", `/v1/databases/${id}/comments/${f.comment}`, { body: "x" }],
        ["DELETE", `/v1/databases/${id}/comments/${f.comment}`],
        ["GET", `/v1/databases/${id}/grants`],
        [
          "POST",
          `/v1/databases/${id}/grants`,
          { subjectType: "agent", subjectId: f.w.boss.id, role: "owner" },
        ],
        ["PATCH", `/v1/databases/${id}/grants/dg_x`, { role: "viewer" }],
        ["DELETE", `/v1/databases/${id}/grants/dg_x`],
        ["GET", `/v1/databases/${id}/candidates`],
      ] as [string, string, unknown?][];
    expect(targets(f.id)).toHaveLength(32);
    for (const [label, who] of strangers) {
      for (const [method, path, body] of targets(f.id)) {
        const out = await api(who, method, path, body);
        const missing = await api(who, method, path.replace(f.id, "dbs_doesnotexist"), body);
        expect({ label, method, path, status: out.status, code: out.code }).toEqual({
          label,
          method,
          path,
          status: 404,
          code: "not_found",
        });
        expect(out.data, `${label}: ${method} ${path}`).toEqual(missing.data);
      }
    }
    // Nothing changed for the owner.
    expect((await api(f.w.ann, "GET", `/v1/databases/${f.id}`)).data.database.name).toBe("Matrix");
    expect((await api(outsider.ann, "GET", "/v1/databases")).data.databases).toEqual([]);
  });

  it("does not list or share across workspaces", async () => {
    const f = await fixture();
    const outsider = await seedWorld();
    expect(
      (
        await api(f.w.ann, "POST", `/v1/databases/${f.id}/grants`, {
          subjectType: "agent",
          subjectId: outsider.ann.id,
          role: "viewer",
        })
      ).code,
    ).toBe("invalid_subject");
    expect(
      (
        await api(f.w.ann, "POST", `/v1/databases/${f.id}/grants`, {
          subjectType: "team",
          subjectId: outsider.allAgents,
          role: "viewer",
        })
      ).code,
    ).toBe("invalid_subject");
    expect(
      (await api(f.w.ann, "GET", `/v1/databases/${f.id}/candidates`)).data.agents.map(
        (a: { id: string }) => a.id,
      ),
    ).not.toContain(outsider.ann.id);
  });
});

// ---- coverage ----

/** Every public operation of Databases and the surface method that drives it (both interfaces implement each one). */
const COVERED: Record<string, keyof DatabasesSurface> = {
  "GET /v1/databases/navigation": "navigation",
  "GET /v1/databases": "list",
  "POST /v1/databases": "create",
  "GET /v1/databases/{id}": "get",
  "PATCH /v1/databases/{id}": "update",
  "POST /v1/databases/{id}/archive": "archive",
  "POST /v1/databases/{id}/provision": "provision",
  "GET /v1/databases/{id}/overview": "overview",
  "GET /v1/databases/{id}/usage": "usage",
  "GET /v1/databases/{id}/tables": "tables",
  "POST /v1/databases/{id}/tables": "createTable",
  "GET /v1/databases/{id}/tables/{table}": "table",
  "PATCH /v1/databases/{id}/tables/{table}": "updateTable",
  "POST /v1/databases/{id}/tables/{table}/archive": "archiveTable",
  "GET /v1/databases/{id}/tables/{table}/fields": "fields",
  "POST /v1/databases/{id}/tables/{table}/fields": "addField",
  "GET /v1/databases/{id}/tables/{table}/fields/{field}": "field",
  "PATCH /v1/databases/{id}/tables/{table}/fields/{field}": "updateField",
  "POST /v1/databases/{id}/tables/{table}/fields/{field}/archive": "archiveField",
  "GET /v1/databases/{id}/tables/{table}/rows": "rows",
  "POST /v1/databases/{id}/tables/{table}/rows": "addRow",
  "GET /v1/databases/{id}/tables/{table}/rows/{row}": "row",
  "PATCH /v1/databases/{id}/tables/{table}/rows/{row}": "updateRow",
  "POST /v1/databases/{id}/tables/{table}/rows/{row}/archive": "archiveRow",
  "GET /v1/databases/{id}/tables/{table}/rows/{row}/timeline": "timeline",
  "POST /v1/databases/{id}/tables/{table}/rows/{row}/comments": "addComment",
  "GET /v1/databases/{id}/comments/{commentId}": "comment",
  "PATCH /v1/databases/{id}/comments/{commentId}": "editComment",
  "DELETE /v1/databases/{id}/comments/{commentId}": "removeComment",
  "GET /v1/databases/{id}/grants": "grants",
  "POST /v1/databases/{id}/grants": "grant",
  "PATCH /v1/databases/{id}/grants/{grantId}": "updateGrant",
  "DELETE /v1/databases/{id}/grants/{grantId}": "revoke",
  "GET /v1/databases/{id}/candidates": "candidates",
};

describe("coverage", () => {
  it("every Databases operation of the API has a surface in both interfaces", () => {
    const doc = apiDocument() as unknown as { paths: Record<string, Record<string, unknown>> };
    const served = Object.entries(doc.paths)
      .filter(([path]) => /^\/v1\/databases(\/|$)/.test(path))
      .flatMap(([path, methods]) =>
        Object.keys(methods)
          .filter((m) => ["get", "post", "put", "patch", "delete"].includes(m))
          .map((m) => `${m.toUpperCase()} ${path}`),
      );
    expect(served.sort()).toEqual(Object.keys(COVERED).sort());
    expect(Object.keys(COVERED)).toHaveLength(34);
    expect([...new Set(Object.values(COVERED))].sort()).toEqual([...SURFACE_METHODS].sort());
    for (const surface of databasesSurfaces) {
      for (const method of Object.values(COVERED)) {
        expect(typeof surface[method], `${surface.name}.${String(method)}`).toBe("function");
      }
    }
  });

  it("the role matrix drives every operation of the API", () => {
    const names = OPERATIONS.map((o) => o.name);
    expect(new Set(names).size).toBe(names.length);
    // 34 operations: list and create have no database yet, and archive of the database has its own test.
    expect(names).toHaveLength(31);
  });
});

describe("database navigation", () => {
  it("pages visible databases on both interfaces and isolates a failed catalog without loading fields", async () => {
    const store = memoryD1();
    installDatabases(store);
    const w = await seedWorld();
    const make = async (name: string) =>
      (await apiDatabases.create(w.ann, { name })).data.database.id as string;
    const id = await make("Orders");
    const empty = await make("Empty");
    const archived = await make("Archived");
    await apiDatabases.archive(w.ann, archived);
    await apiDatabases.createTable(w.ann, id, {
      key: "orders",
      label: "My orders",
      fields: CUSTOMERS,
    });
    await apiDatabases.createTable(w.ann, id, { key: "old" });
    expect((await apiDatabases.archiveTable(w.ann, id, "old")).ok).toBe(true);
    const batch = vi.spyOn(store, "batch");
    for (const surface of databasesSurfaces) {
      batch.mockClear();
      const page = await surface.navigation(w.ann, undefined, 1);
      expect(batch).toHaveBeenCalledTimes(1);
      expect(batch.mock.calls[0]![1]).toEqual([
        { sql: expect.stringMatching(/^SELECT "key", "label" FROM "_ag_tables"/) },
      ]);
      expect(page.data.next).toBe(page.data.databases[0].id);
      const last = await surface.navigation(w.ann, undefined, 1, page.data.next);
      expect(last.data.next).toBeNull();
      expect([...page.data.databases, ...last.data.databases]).toEqual(
        [
          {
            id,
            state: "ready",
            tables: [{ key: "orders", label: "My orders" }],
            can: { open: true, retry: false },
          },
          { id: empty, state: "ready", tables: [], can: { open: true, retry: false } },
        ].sort((a, b) => a.id.localeCompare(b.id)),
      );
      expect((await surface.navigation(w.ann, archived)).code).toBe("not_found");
      expect((await surface.navigation(w.ann, undefined, 101)).code).toBe("invalid_request");
      expect((await surface.navigation(w.ann, id, undefined, page.data.next)).code).toBe(
        "invalid_request",
      );
      store.failBatch.times = 1;
      const partial = navigationSchema.parse((await surface.navigation(w.ann)).data);
      const first = partial.databases[0]!;
      expect(first).toEqual({
        id: page.data.next,
        state: "unavailable",
        tables: [],
        can: { open: false, retry: true },
      });
      expect(partial.databases[1]).toEqual(last.data.databases[0]);
      batch.mockClear();
      expect((await surface.navigation(w.ann, first.id)).data).toEqual({
        databases: page.data.databases,
        next: null,
      });
      expect(batch).toHaveBeenCalledTimes(1);
      expect((await surface.navigation(w.cy)).data).toEqual({ databases: [], next: null });
      expect(batch).toHaveBeenCalledTimes(1);
    }
  });

  it("never provisions storage on a navigation read and starts independent catalogs together", async () => {
    const store = memoryD1();
    installDatabases(store);
    const w = await seedWorld();
    await apiDatabases.create(w.ann, { name: "First" });
    await apiDatabases.create(w.ann, { name: "Second" });
    store.failCreate.times = 1;
    const failed = (await apiDatabases.create(w.ann, { name: "Offline" })).data.database.id;
    let release!: () => void;
    const wait = new Promise<void>((resolve) => {
      release = resolve;
    });
    const batch = vi
      .spyOn(store, "batch")
      .mockImplementationOnce(async () => {
        await wait;
        return [[]];
      })
      .mockImplementationOnce(async () => {
        release();
        return [[]];
      });
    const page = await apiDatabases.navigation(w.ann);
    expect(page.data.databases).toContainEqual({
      id: failed,
      state: "unavailable",
      tables: [],
      can: { open: false, retry: true },
    });
    expect(batch).toHaveBeenCalledTimes(2);
    expect(store.creates).toHaveLength(3);
  });

  it("honors the acting agent and console person grant, and checks access again on retry", async () => {
    const w = await seedWorld();
    const h = await seedHumans(w, await seedWorld());
    const id = (await apiDatabases.create(w.ann, { name: "Personal" })).data.database.id;
    const g = await apiDatabases.grant(w.ann, id, { user: h.eve, role: "viewer" });
    const read = () =>
      consoleDatabases(
        new Request(`https://example.com/api/databases/navigation?agent=bob&databaseId=${id}`),
        {
          agentId: w.bob.id,
          userId: h.eve,
          workspaceId: w.workspaceId,
          workspaceSlug: w.suffix,
          mailDomain: "example.com",
          keyId: "",
          scopes: [],
        },
      );
    const res = await read();
    expect(res.headers.get("server-timing")).toMatch(/^navigation;dur=/);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(navigationSchema.parse(await res.json()).databases[0]?.id).toBe(id);
    expect((await apiDatabases.navigation(w.bob, id)).code).toBe("not_found");
    expect(
      (await api(w.boss, "GET", "/v1/databases/navigation?agent=ann")).data.databases[0].id,
    ).toBe(id);
    await apiDatabases.revoke(w.ann, id, g.data.grant.id);
    expect((await read()).status).toBe(404);
  });
});

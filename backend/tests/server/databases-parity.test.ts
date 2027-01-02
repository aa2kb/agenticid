import { z } from "@hono/zod-openapi";
import { agentTeamMembers, users, workspaces } from "@schema";
import { assert, beforeEach, describe, expect, it, vi } from "vitest";
/**
 * Databases parity (issue #110): every operation runs through the HTTP API and through the real CLI with identical
 * inputs, in its own fresh workspace and its own in-memory D1 store, and the two traces must be identical once ids,
 * times and cursors are normalized. Denied cases are part of the trace, so they must match too.
 * A second part runs every operation over HTTP with agent keys of each role (Viewer < Commenter < Editor < Owner) and
 * with agents that must not even learn the database exists (another workspace, no grant).
 */
import { db, eq } from "void/db";

import { apiDocument } from "@/server/api/api-document";
import { consoleDatabases } from "@/server/databases/console";
import { navigationSchema } from "@/server/databases/navigation-schemas";

import { databaseOutput as output } from "../support/database-output";
import { ROLES, fixture } from "../support/database-role-fixture";
import type { Ctx, Role } from "../support/database-role-fixture";
import { CUSTOMERS, createTables } from "../support/database-table-steps";
import type { RecordStep } from "../support/database-table-steps";
import {
  apiDatabases,
  cliDatabases,
  databasesSurfaces,
  SURFACE_METHODS,
} from "../support/databases-surfaces";
import type { DatabaseOutcome as Outcome, DatabasesSurface } from "../support/databases-surfaces";
import { memoryD1 } from "../support/memory-d1";
import { normalizeDatabaseTrace } from "../support/normalize-database-trace";
import { installDatabases } from "../support/stores";
import { api, cli, seedWorld } from "../support/teams-world";
import type { World } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/storage", async () => (await import("../support/storage")).voidStorageMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
/** The members of each Clerk organization, by org id: what `memberClerkIds` answers (the real call goes to Clerk). */
const orgMembers = vi.hoisted(() => new Map<string, string[]>());
vi.mock("@/server/clerk-orgs", () => ({
  memberClerkIds: async (orgId: string) => orgMembers.get(orgId) ?? [],
}));

type Step = Outcome & { step: string };

beforeEach(() => {
  orgMembers.clear();
  installDatabases(memoryD1());
});

type Humans = { eve: string; fay: string; gus: string; hal: string; workspaceId: string };

/**
 * People for the sharing tests: Eve and Fay are members of the workspace's organization and have signed in (a `users` row),
 * Gus has signed in but is not a member, Hal is a member of another workspace. The Clerk member lookup is the mock above.
 */
async function seedHumans(world: World, other: World): Promise<Humans> {
  const createUser = async (
    workspace: World,
    who: string,
    first: string,
    last: string,
  ): Promise<string> => {
    const id = `us_${workspace.suffix}_${who}`;
    const now = new Date();
    await db.insert(users).values({
      id,
      clerkUserId: `user_${workspace.suffix}_${who}`,
      email: `${who}.${workspace.suffix}@example.com`,
      firstName: first,
      lastName: last,
      createdAt: now,
      updatedAt: now,
    });
    return id;
  };
  const org = (workspace: World): string => `org_${workspace.suffix}`;
  for (const workspace of [world, other]) {
    await db
      .update(workspaces)
      .set({ clerkOrgId: org(workspace) })
      .where(eq(workspaces.id, workspace.workspaceId));
  }
  const eve = await createUser(world, "eve", "Eve", "Stone");
  const fay = await createUser(world, "fay", "Fay", "");
  const gus = await createUser(world, "gus", "Gus", "Outsider");
  const hal = await createUser(other, "hal", "Hal", "Elsewhere");
  orgMembers.set(org(world), [`user_${world.suffix}_eve`, `user_${world.suffix}_fay`]);
  orgMembers.set(org(other), [`user_${other.suffix}_hal`]);
  return { eve, fay, gus, hal, workspaceId: world.workspaceId };
}

function recordSteps(world: World, trace: Step[]): RecordStep {
  const norm = normalizeDatabaseTrace(world.suffix);

  /** Runs a step, records it, and checks the code it was written to produce (null: success). */
  const runStep = async (
    step: string,
    pending: Promise<Outcome>,
    code?: string | null,
  ): Promise<Outcome> => {
    const out = await pending;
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
  return runStep;
}

async function createCrew(world: World): Promise<string> {
  const crew = output.team(await api(world.ann, "POST", "/v1/teams", { name: "Crew" })).id;
  await db.insert(agentTeamMembers).values({
    workspaceId: world.workspaceId,
    teamId: crew,
    agentId: world.bob.id,
    role: "member",
    createdAt: new Date(),
  });

  return crew;
}

async function setupDatabases(
  s: DatabasesSurface,
  world: World,
  run: RecordStep,
): Promise<{ crew: string; id: string }> {
  const crew = await createCrew(world);
  // ---- databases ----
  await run("denied: blank name", s.create(world.ann, { name: " " }), "invalid_input");
  await run(
    "denied: All Agents as the team",
    s.create(world.ann, { name: "Everyone", team: world.allAgents }),
    "invalid_team",
  );
  await run(
    "denied: a team you are not in",
    s.create(world.cy, { name: "Crew db", team: crew }),
    "invalid_team",
  );
  const made = await run(
    "create database",
    s.create(world.ann, { name: "Orders", description: "Customer orders" }),
    null,
  );
  const id = output.database(made).id;
  await run("denied: duplicate name", s.create(world.ann, { name: "orders" }), "name_taken");
  await run("create team database", s.create(world.ann, { name: "Crew orders", team: crew }), null);
  await run("list", s.list(world.ann), null);
  await run("get", s.get(world.ann, id), null);
  await run(
    "update",
    s.update(world.ann, id, { name: "Orders 2026", description: "All orders" }),
    null,
  );
  await run("denied: a stranger lists", s.list(world.cy), null);
  await run("denied: a stranger opens it", s.get(world.cy, id), "not_found");
  await run("denied: a stranger renames it", s.update(world.cy, id, { name: "Mine" }), "not_found");
  await run(
    "denied: unknown database provision",
    s.provision(world.ann, "dbs_missing"),
    "not_found",
  );
  await run("provision is safe to repeat", s.provision(world.ann, id), null);
  await run("denied: unknown database", s.get(world.ann, "dbs_missing"), "not_found");

  return { crew, id };
}

/** One long scenario, written once and driven by whichever surface is passed in. */
async function scenario(s: DatabasesSurface): Promise<Step[]> {
  installDatabases(memoryD1());
  const world = await seedWorld();
  const trace: Step[] = [];
  const run = recordSteps(world, trace);
  /** What a client reads before it changes something: a table's and a field's `updatedAt`, a row's `version`. */
  const tableAt = async (id: string, table: string): Promise<number> =>
    output.table(await s.table(world.ann, id, table)).updatedAt;
  const fieldAt = async (id: string, table: string, key: string): Promise<number> =>
    output.field(await s.field(world.ann, id, table, key)).updatedAt;
  const versionOf = async (id: string, table: string, row: string): Promise<number> =>
    output.row(await s.row(world.ann, id, table, row)).version;
  const { crew, id } = await setupDatabases(s, world, run);
  await createTables(s, { world, id }, run);
  const tableSeen = await tableAt(id, "orders");
  await run(
    "rename table label",
    s.updateTable(world.ann, id, "orders", "Customer orders", tableSeen),
    null,
  );
  await run(
    "denied: rename a table label from a stale updatedAt",
    s.updateTable(world.ann, id, "orders", "Stale label", tableSeen),
    "version_conflict",
  );
  const labelKept = await run("the first label remains", s.table(world.ann, id, "orders"), null);
  expect(output.table(labelKept).label).toBe("Customer orders");
  expect(output.table(labelKept).updatedAt).toBeGreaterThan(tableSeen);
  await run("navigate", s.navigation(world.ann, id), null);
  await run("denied: retry hidden database", s.navigation(world.cy, id), "not_found");
  await run("overview", s.overview(world.ann, id), null);

  // ---- fields ----
  await run("fields", s.fields(world.ann, id, "orders"), null);
  const added = await run(
    "add field",
    s.addField(world.ann, id, "orders", {
      name: "contact_email",
      type: "email",
      label: "Contact email",
    }),
    null,
  );
  expect(output.field(added).key).toBe("contact_email__email");
  await run(
    "denied: name with the suffix",
    s.addField(world.ann, id, "orders", { name: "contact_email__email", type: "email" }),
    "invalid_field",
  );
  await run(
    "denied: name with another suffix",
    s.addField(world.ann, id, "orders", { name: "phone__text", type: "phone" }),
    "invalid_field",
  );
  await run(
    "denied: name in capitals",
    s.addField(world.ann, id, "orders", { name: "Contact", type: "email" }),
    "invalid_field",
  );
  await run(
    "denied: unknown type",
    s.addField(world.ann, id, "orders", { name: "thing", type: "uuid" }),
    "invalid_request",
  );
  await run(
    "denied: duplicate field",
    s.addField(world.ann, id, "orders", { name: "contact_email", type: "email" }),
    "name_taken",
  );
  await run(
    "denied: select without options",
    s.addField(world.ann, id, "orders", { name: "tier", type: "single_select" }),
    "invalid_field",
  );
  await run(
    "add select field with options",
    s.addField(world.ann, id, "orders", {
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
    s.addField(world.ann, id, "orders", {
      name: "referrer",
      type: "relation",
      settings: { table: "customers" },
    }),
    null,
  );
  await run(
    "add field with default",
    s.addField(world.ann, id, "orders", {
      name: "priority",
      type: "integer",
      default: 3,
      required: true,
    }),
    null,
  );
  await run("field", s.field(world.ann, id, "orders", "contact_email__email"), null);
  await run(
    "denied: bare key as field",
    s.field(world.ann, id, "orders", "contact_email"),
    "not_found",
  );
  const emailSeen = await fieldAt(id, "orders", "contact_email__email");
  await run(
    "update field label",
    s.updateField(world.ann, id, "orders", "contact_email__email", {
      label: "Email for orders",
      updatedAt: emailSeen,
    }),
    null,
  );
  await run(
    "denied: update a field from a stale updatedAt",
    s.updateField(world.ann, id, "orders", "contact_email__email", {
      label: "Stale label",
      updatedAt: emailSeen,
    }),
    "version_conflict",
  );
  const fieldKept = await run(
    "the first field label remains",
    s.field(world.ann, id, "orders", "contact_email__email"),
    null,
  );
  expect(output.field(fieldKept).label).toBe("Email for orders");
  await run(
    "denied: rename with __",
    s.updateField(world.ann, id, "orders", "contact_email__email", {
      name: "billing__email",
      updatedAt: await fieldAt(id, "orders", "contact_email__email"),
    }),
    "invalid_field",
  );

  // ---- rows ----
  const acme = output.row(
    await run(
      "add customer",
      s.addRow(world.ann, id, "customers", { name__text: "Acme", email__email: "buyer@acme.test" }),
      null,
    ),
  ).id;
  await run(
    "add second customer",
    s.addRow(world.ann, id, "customers", { name__text: "Globex" }),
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
      s.addRow(world.ann, id, "orders", {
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
    rowIds.push(output.row(out).id);
  }
  await run(
    "denied: bare key in a row",
    s.addRow(world.ann, id, "orders", { units: 3 }),
    "invalid_field_key",
  );
  await run(
    "denied: wrong suffix",
    s.addRow(world.ann, id, "orders", { units__text: "3" }),
    "invalid_field_key",
  );
  await run(
    "denied: wrong value",
    s.addRow(world.ann, id, "orders", { units__integer: "many" }),
    "invalid_value",
  );
  await run(
    "denied: missing required value",
    s.addRow(world.ann, id, "orders", { note__text: "no units" }),
    "invalid_value",
  );
  await run(
    "denied: unknown option",
    s.addRow(world.ann, id, "orders", { units__integer: 2, status__select: "lost" }),
    "invalid_value",
  );
  await run(
    "denied: relation to a missing row",
    s.addRow(world.ann, id, "orders", { units__integer: 2, customer__relation: "rec_missing" }),
    "invalid_value",
  );
  await run("rows sorted", s.rows(world.ann, id, "orders", { sort: "units__integer" }), null);
  await run(
    "rows sorted descending, selected fields",
    s.rows(world.ann, id, "orders", {
      sort: "-units__integer",
      fields: ["units__integer", "status__select"],
    }),
    null,
  );
  await run(
    "rows filtered",
    s.rows(world.ann, id, "orders", {
      sort: "units__integer",
      filter: ["units__integer:gte:8", "status__select:eq:new"],
    }),
    null,
  );
  await run(
    "rows filtered with in",
    s.rows(world.ann, id, "orders", {
      sort: "units__integer",
      filter: ["status__select:in:shipped,new", "units__integer:gt:10"],
    }),
    null,
  );
  await run(
    "rows filtered with contains and notempty",
    s.rows(world.ann, id, "orders", {
      sort: "units__integer",
      filter: ["note__text:contains:bulk", "note__text:notempty"],
    }),
    null,
  );
  await run(
    "rows filtered on empty",
    s.rows(world.ann, id, "orders", { sort: "units__integer", filter: ["note__text:empty"] }),
    null,
  );
  await run(
    "rows filtered on a checkbox",
    s.rows(world.ann, id, "orders", {
      sort: "units__integer",
      filter: ["shipped__checkbox:eq:true"],
    }),
    null,
  );
  await run("rows searched", s.rows(world.ann, id, "orders", { q: "globex" }), null);
  const page1 = await run(
    "rows page 1",
    s.rows(world.ann, id, "orders", { sort: "units__integer", limit: 2 }),
    null,
  );
  const firstPage = output.rows(page1);
  expect(firstPage.next).toEqual(expect.any(String));
  expect(firstPage.total).toBe(5);
  const page2 = await run(
    "rows page 2",
    s.rows(world.ann, id, "orders", {
      sort: "units__integer",
      limit: 2,
      cursor: z.string().parse(firstPage.next),
    }),
    null,
  );
  await run(
    "rows page 3",
    s.rows(world.ann, id, "orders", {
      sort: "units__integer",
      limit: 2,
      cursor: z.string().parse(output.rows(page2).next),
    }),
    null,
  );
  await run(
    "denied: bad cursor",
    s.rows(world.ann, id, "orders", { cursor: "garbage" }),
    "invalid_cursor",
  );
  await run(
    "denied: bad filter operator",
    s.rows(world.ann, id, "orders", { filter: ["units__integer:near:3"] }),
    "invalid_filter",
  );
  await run(
    "denied: filter on a bare key",
    s.rows(world.ann, id, "orders", { filter: ["units:eq:3"] }),
    "invalid_field_key",
  );
  await run(
    "denied: sort on an unknown field",
    s.rows(world.ann, id, "orders", { sort: "nothing__text" }),
    "invalid_field_key",
  );
  await run(
    "denied: unknown field in fields",
    s.rows(world.ann, id, "orders", { fields: ["nothing__text"] }),
    "invalid_field_key",
  );
  await run(
    "denied: limit too large",
    s.rows(world.ann, id, "orders", { limit: 500 }),
    "invalid_request",
  );
  const first = z.string().parse(rowIds[0]);
  const archivedRow = z.string().parse(rowIds[4]);
  const got = await run("row", s.row(world.ann, id, "orders", first), null);
  expect(output.row(got).version).toBe(1);
  await run(
    "update row",
    s.updateRow(world.ann, id, "orders", first, { units__integer: 6, note__text: "revised" }, 1),
    null,
  );
  await run(
    "denied: stale version",
    s.updateRow(world.ann, id, "orders", first, { units__integer: 7 }, 1),
    "version_conflict",
  );
  await run(
    "update row from the version just read",
    s.updateRow(
      world.ann,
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
      world.ann,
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
      world.ann,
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
    s.updateRow(world.ann, id, "orders", first, { units__integer: 30 }, readByBoth),
    null,
  );
  await run(
    "denied: second client updates from the same stale version",
    s.updateRow(world.ann, id, "orders", first, { units__integer: 31 }, readByBoth),
    "version_conflict",
  );
  const kept = await run("the first value remains", s.row(world.ann, id, "orders", first), null);
  expect(output.row(kept).data.units__integer).toBe(30);
  expect(output.row(kept).version).toBe(readByBoth + 1);
  await run("denied: unknown row", s.row(world.ann, id, "orders", "rec_missing"), "not_found");
  await run("archive row", s.archiveRow(world.ann, id, "orders", archivedRow), null);
  await run(
    "rows after archive",
    s.rows(world.ann, id, "orders", { sort: "units__integer" }),
    null,
  );
  await run("archived rows", s.rows(world.ann, id, "orders", { archived: true }), null);
  await run(
    "denied: update an archived row",
    s.updateRow(
      world.ann,
      id,
      "orders",
      archivedRow,
      { units__integer: 2 },
      await versionOf(id, "orders", archivedRow),
    ),
    "row_archived",
  );
  await run(
    "denied: required field without default on a table with rows",
    s.addField(world.ann, id, "orders", { name: "region", type: "short_text", required: true }),
    "field_needs_default",
  );
  await run(
    "update field: preview a type change",
    s.updateField(world.ann, id, "orders", "units__integer", {
      type: "decimal",
      settings: { precision: 10, scale: 2 },
      preview: true,
    }),
    null,
  );
  await run(
    "update field: preview that cannot convert",
    s.updateField(world.ann, id, "orders", "note__text", { type: "integer", preview: true }),
    null,
  );
  await run(
    "denied: type change that cannot convert",
    s.updateField(world.ann, id, "orders", "note__text", {
      type: "integer",
      updatedAt: await fieldAt(id, "orders", "note__text"),
    }),
    "incompatible_values",
  );
  await run(
    "update field: rename",
    s.updateField(world.ann, id, "orders", "contact_email__email", {
      name: "billing_email",
      updatedAt: await fieldAt(id, "orders", "contact_email__email"),
    }),
    null,
  );
  await run(
    "rows after rename",
    s.rows(world.ann, id, "orders", { sort: "units__integer", fields: ["billing_email__email"] }),
    null,
  );
  await run("archive field", s.archiveField(world.ann, id, "orders", "billing_email__email"), null);
  await run("fields without archived", s.fields(world.ann, id, "orders"), null);
  await run("fields with archived", s.fields(world.ann, id, "orders", true), null);
  await run(
    "denied: archive a table another table points at",
    s.archiveTable(world.ann, id, "customers"),
    "table_in_use",
  );

  // ---- timeline and comments ----
  await run("timeline", s.timeline(world.ann, id, "orders", first), null);
  await run(
    "timeline activity",
    s.timeline(world.ann, id, "orders", first, { filter: "activity" }),
    null,
  );
  await run("timeline of an archived row", s.timeline(world.ann, id, "orders", archivedRow), null);
  const note = await run(
    "comment",
    s.addComment(world.ann, id, "orders", first, "Please ship on Monday"),
    null,
  );
  const commentId = output.comment(note).id;
  await run(
    "denied: blank comment",
    s.addComment(world.ann, id, "orders", first, "  "),
    "invalid_value",
  );
  await run("comment get", s.comment(world.ann, id, commentId), null);
  await run(
    "comment edit",
    s.editComment(world.ann, id, commentId, "Please ship on Tuesday"),
    null,
  );
  await run(
    "timeline comments",
    s.timeline(world.ann, id, "orders", first, { filter: "comments" }),
    null,
  );
  await run("timeline counts", s.timeline(world.ann, id, "orders", first, { limit: 1 }), null);
  await run(
    "denied: unknown filter",
    s.timeline(world.ann, id, "orders", first, { filter: "everything" }),
    "invalid_request",
  );
  await run(
    "denied: comment on an unknown row",
    s.addComment(world.ann, id, "orders", "rec_missing", "Hello"),
    "not_found",
  );

  // ---- sharing ----
  const grants = await run("grants", s.grants(world.ann, id), null);
  const annGrant = z
    .string()
    .parse(output.grants(grants).find((grant) => grant.subject.id === world.ann.id)?.id);
  await run("candidates", s.candidates(world.ann, id), null);
  await run(
    "denied: grant to an unknown agent",
    s.grant(world.ann, id, { agent: "ag_missing_agent_x", role: "viewer" }),
    "invalid_subject",
  );
  await run(
    "denied: unknown role",
    s.grant(world.ann, id, { agent: world.bob.id, role: "admin" }),
    "invalid_request",
  );
  await run(
    "denied: a stranger shares",
    s.grant(world.bob, id, { agent: world.bob.id, role: "owner" }),
    "not_found",
  );
  const viewer = await run(
    "grant viewer",
    s.grant(world.ann, id, { agent: world.bob.id, role: "viewer" }),
    null,
  );
  const bobGrant = output.grant(viewer).id;
  await run(
    "viewer reads",
    s.rows(world.bob, id, "orders", { sort: "units__integer", limit: 2 }),
    null,
  );
  await run("viewer reads the timeline", s.timeline(world.bob, id, "orders", first), null);
  await run(
    "denied: viewer adds a row",
    s.addRow(world.bob, id, "orders", { units__integer: 9 }),
    "forbidden",
  );
  await run(
    "denied: viewer updates a row",
    s.updateRow(
      world.bob,
      id,
      "orders",
      first,
      { units__integer: 9 },
      await versionOf(id, "orders", first),
    ),
    "forbidden",
  );
  await run(
    "denied: viewer archives a row",
    s.archiveRow(world.bob, id, "orders", first),
    "forbidden",
  );
  await run(
    "denied: viewer comments",
    s.addComment(world.bob, id, "orders", first, "Hi"),
    "forbidden",
  );
  await run(
    "denied: viewer adds a table",
    s.createTable(world.bob, id, { key: "extra" }),
    "forbidden",
  );
  await run(
    "denied: viewer adds a field",
    s.addField(world.bob, id, "orders", { name: "extra", type: "short_text" }),
    "forbidden",
  );
  await run("denied: viewer renames", s.update(world.bob, id, { name: "Mine" }), "forbidden");
  await run("denied: viewer lists grants", s.grants(world.bob, id), "forbidden");
  await run("denied: viewer opens candidates", s.candidates(world.bob, id), "forbidden");
  await run("denied: viewer archives the database", s.archive(world.bob, id), "forbidden");
  await run(
    "denied: viewer removes a comment",
    s.removeComment(world.bob, id, commentId),
    "forbidden",
  );
  await run("grant commenter", s.updateGrant(world.ann, id, bobGrant, "commenter"), null);
  const bobNote = await run(
    "commenter comments",
    s.addComment(world.bob, id, "orders", first, "Noted"),
    null,
  );
  const bobNoteId = output.comment(bobNote).id;
  await run(
    "denied: commenter edits another's comment",
    s.editComment(world.bob, id, commentId, "Hijack"),
    "forbidden",
  );
  await run(
    "denied: commenter removes another's comment",
    s.removeComment(world.bob, id, commentId),
    "forbidden",
  );
  await run(
    "denied: commenter adds a row",
    s.addRow(world.bob, id, "orders", { units__integer: 9 }),
    "forbidden",
  );
  await run(
    "commenter edits own comment",
    s.editComment(world.bob, id, bobNoteId, "Noted twice"),
    null,
  );
  await run("commenter removes own comment", s.removeComment(world.bob, id, bobNoteId), null);
  await run("removed comment is gone", s.comment(world.bob, id, bobNoteId), "not_found");
  await run("grant editor", s.updateGrant(world.ann, id, bobGrant, "editor"), null);
  const bobRow = await run(
    "editor adds a row",
    s.addRow(world.bob, id, "orders", { units__integer: 9, note__text: "by bob" }),
    null,
  );
  await run(
    "editor updates a row",
    s.updateRow(
      world.bob,
      id,
      "orders",
      output.row(bobRow).id,
      { units__integer: 10 },
      output.row(bobRow).version,
    ),
    null,
  );
  await run(
    "editor archives a row",
    s.archiveRow(world.bob, id, "orders", output.row(bobRow).id),
    null,
  );
  await run(
    "denied: editor adds a field",
    s.addField(world.bob, id, "orders", { name: "extra", type: "short_text" }),
    "forbidden",
  );
  await run(
    "denied: editor archives a table",
    s.archiveTable(world.bob, id, "orders"),
    "forbidden",
  );
  await run(
    "denied: editor changes the grants",
    s.updateGrant(world.bob, id, bobGrant, "owner"),
    "forbidden",
  );
  await run("owner removes another's comment", s.removeComment(world.ann, id, commentId), null);
  await run("timeline after removal", s.timeline(world.ann, id, "orders", first), null);
  await run(
    "denied: last owner demoted",
    s.updateGrant(world.ann, id, annGrant, "viewer"),
    "last_owner",
  );
  await run("denied: last owner removed", s.revoke(world.ann, id, annGrant), "last_owner");
  await run("grant owner to another", s.updateGrant(world.ann, id, bobGrant, "owner"), null);
  await run("an owner steps down", s.updateGrant(world.bob, id, annGrant, "viewer"), null);
  await run("grants after", s.grants(world.bob, id), null);
  await run(
    "denied: demoted owner changes tables",
    s.updateTable(world.ann, id, "orders", "Mine", await tableAt(id, "orders")),
    "forbidden",
  );
  await run("restore the owner", s.updateGrant(world.bob, id, annGrant, "owner"), null);
  await run(
    "grant commenter to a team",
    s.grant(world.ann, id, { team: crew, role: "commenter" }),
    null,
  );
  await run("revoke", s.revoke(world.ann, id, bobGrant), null);
  await run("revoke twice", s.revoke(world.ann, id, bobGrant), "not_found");
  await run("access through the team remains", s.timeline(world.bob, id, "orders", first), null);

  // ---- sharing with people and the whole workspace ----
  const other = await seedWorld();
  const humans = await seedHumans(world, other);
  const picked = await run(
    "candidates with people and the workspace",
    s.candidates(world.ann, id),
    null,
  );
  expect(output.candidates(picked).people.map((entry) => entry.id)).toEqual([
    humans.eve,
    humans.fay,
  ]);
  expect(output.candidates(picked).workspace).toMatchObject({ id: world.workspaceId });
  await run(
    "denied: a person who is not a member",
    s.grant(world.ann, id, { user: humans.gus, role: "viewer" }),
    "invalid_subject",
  );
  await run(
    "denied: a member of another workspace",
    s.grant(world.ann, id, { user: humans.hal, role: "viewer" }),
    "invalid_subject",
  );
  await run(
    "denied: an unknown person",
    s.grant(world.ann, id, { user: "us_missing_person", role: "viewer" }),
    "invalid_subject",
  );
  await run(
    "denied: a stranger shares with a person",
    s.grant(world.cy, id, { user: humans.eve, role: "viewer" }),
    "not_found",
  );
  await run(
    "denied: unknown role for a person",
    s.grant(world.ann, id, { user: humans.eve, role: "admin" }),
    "invalid_request",
  );
  const eve = await run(
    "grant a person",
    s.grant(world.ann, id, { user: humans.eve, role: "viewer" }),
    null,
  );
  expect(output.grant(eve).subject).toMatchObject({
    type: "user",
    id: humans.eve,
    name: "Eve Stone",
    email: `eve.${world.suffix}@example.com`,
  });
  await run(
    "grant a person without a last name",
    s.grant(world.ann, id, { user: humans.fay, role: "commenter" }),
    null,
  );
  const eveAgain = await run(
    "change a person's role by granting again",
    s.grant(world.ann, id, { user: humans.eve, role: "editor" }),
    null,
  );
  expect(output.grant(eveAgain).id).toBe(output.grant(eve).id);
  await run("denied: a team commenter lists grants", s.grants(world.bob, id), "forbidden");
  await run("a stranger cannot open it yet", s.get(world.cy, id), "not_found");
  const everyone = await run(
    "grant the whole workspace",
    s.grant(world.ann, id, { workspace: world.workspaceId, role: "viewer" }),
    null,
  );
  expect(output.grant(everyone).subject).toMatchObject({
    type: "workspace",
    id: world.workspaceId,
  });
  await run("every agent now opens it", s.get(world.cy, id), null);
  await run(
    "denied: the workspace grant is only a viewer",
    s.updateTable(world.cy, id, "orders", "Mine", await tableAt(id, "orders")),
    "forbidden",
  );
  const listed = await run("grants with people and the workspace", s.grants(world.ann, id), null);
  expect(
    output
      .grants(listed)
      .map((grant) => grant.subject.type)
      .toSorted(),
  ).toEqual(["agent", "team", "user", "user", "workspace"]);
  await run(
    "change the workspace role",
    s.updateGrant(world.ann, id, output.grant(everyone).id, "commenter"),
    null,
  );
  await run("revoke a person", s.revoke(world.ann, id, output.grant(eve).id), null);
  await run("revoke the workspace", s.revoke(world.ann, id, output.grant(everyone).id), null);
  await run("a stranger loses it again", s.get(world.cy, id), "not_found");
  await run("grants after revoking", s.grants(world.ann, id), null);

  // ---- storage and the end of life ----
  await run("usage", s.usage(world.ann, id), null);
  await run("usage measured again", s.usage(world.ann, id, true), null);
  await run("archive table", s.archiveTable(world.ann, id, "orders"), null);
  await run("overview after", s.overview(world.ann, id), null);
  await run("archive database", s.archive(world.ann, id), null);
  await run("denied: open an archived database", s.get(world.ann, id), "not_found");
  await run(
    "denied: write to an archived database",
    s.addRow(world.ann, id, "customers", { name__text: "Late" }),
    "not_found",
  );
  await run("list archived", s.list(world.ann, true), null);
  await run("list after archive", s.list(world.ann), null);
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

/** Run the CLI with an interactive terminal connected to the test server. */
async function databaseText(key: string, ...argv: string[]): Promise<string> {
  const { runCommandLine: run } = await import("../../../cli/src/main");
  const { TEST_ORIGIN, request } = await import("../support/app");

  const out: string[] = [];
  await run(argv, {
    env: { AGENTICID_API_KEY: key, AGENTICID_API_URL: TEST_ORIGIN },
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
      const url = new URL(input instanceof Request ? input.url : input);
      const headers = new Headers(init?.headers);
      const method = z.enum(["GET", "POST", "PATCH", "PUT", "DELETE"]).parse(init?.method ?? "GET");
      const body = z.string().optional().parse(init?.body);
      return request(url.pathname + url.search, {
        bearer: headers.get("authorization")?.replace("Bearer ", ""),
        method: method === "GET" ? undefined : method,
        body,
        headers:
          body !== undefined && body !== "" ? { "content-type": "application/json" } : undefined,
      });
    },
  });
  return out.join("");
}

describe("the CLI on its own", () => {
  it("refuses a name with __ before it sends anything, in the server's words", async () => {
    const world = await seedWorld();
    const database = output.database(
      await api(world.ann, "POST", "/v1/databases", { name: "Local" }),
    ).id;
    await api(world.ann, "POST", `/v1/databases/${database}/tables`, { key: "orders" });
    const sent = await cli(
      world.ann,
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
    const served = await api(world.ann, "POST", `/v1/databases/${database}/tables/orders/fields`, {
      name: "contact_email__email",
      type: "email",
    });
    expect(sent).toMatchObject({ ok: false, code: "invalid_field", exit: 3 });
    expect(output.message(sent)).toBe(output.message(served));
    expect(output.message(sent)).toMatch(/give the bare name and the type separately/i);
    // Nothing was created.
    expect(
      output.fields(await api(world.ann, "GET", `/v1/databases/${database}/tables/orders/fields`)),
    ).toEqual([]);
    // The bare name and the type, given separately, work.
    expect(
      output.field(
        await cli(
          world.ann,
          "databases",
          "fields",
          "add",
          database,
          "orders",
          "--name",
          "contact_email",
          "--type",
          "email",
        ),
      ).key,
    ).toBe("contact_email__email");
  });

  it("never replaces a newer edit: no version is 428 on the API and a usage error on the CLI, and nothing changes either way", async () => {
    const world = await seedWorld();
    const database = output.database(
      await api(world.ann, "POST", "/v1/databases", { name: "Versions" }),
    ).id;
    await api(world.ann, "POST", `/v1/databases/${database}/tables`, {
      key: "items",
      fields: [{ name: "n", type: "integer" }],
    });
    const row = output.row(
      await api(world.ann, "POST", `/v1/databases/${database}/tables/items/rows`, {
        data: { n__integer: 1 },
      }),
    );
    const rowUrl = `/v1/databases/${database}/tables/items/rows/${row.id}`;
    const readRow = async (): Promise<typeof row> =>
      output.row(await api(world.ann, "GET", rowUrl));

    // A row without a version.
    const viaApi = await api(world.ann, "PATCH", rowUrl, { data: { n__integer: 2 } });
    expect(viaApi).toMatchObject({ ok: false, status: 428, code: "version_required" });
    const viaCli = await cli(
      world.ann,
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
    const missingVersion = output.message(viaCli);
    expect(missingVersion).toMatch(/--version is required/);
    expect(missingVersion).toMatch(/rows get/);
    expect(missingVersion).toMatch(/never replaces a newer edit/);
    expect(await readRow()).toMatchObject({ version: 1, data: { n__integer: 1 } });

    // A table label and a field without updatedAt.
    const table = output.table(
      await api(world.ann, "GET", `/v1/databases/${database}/tables/items`),
    );
    expect(
      await api(world.ann, "PATCH", `/v1/databases/${database}/tables/items`, { label: "Things" }),
    ).toMatchObject({ status: 428, code: "version_required" });
    const tableCli = await cli(
      world.ann,
      "databases",
      "tables",
      "update",
      database,
      "items",
      "--label",
      "Things",
    );
    expect(tableCli).toMatchObject({ ok: false, code: "usage", exit: 1 });
    expect(output.message(tableCli)).toMatch(/--updated-at is required.*tables get/);
    const fieldUrl = `/v1/databases/${database}/tables/items/fields/n__integer`;
    expect(await api(world.ann, "PATCH", fieldUrl, { label: "Count" })).toMatchObject({
      status: 428,
      code: "version_required",
    });
    const fieldCli = await cli(
      world.ann,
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
    expect(output.message(fieldCli)).toMatch(/--updated-at is required.*fields get/);
    // A preview needs none, on either interface.
    expect(
      await api(world.ann, "PATCH", fieldUrl, { label: "Count", preview: true }),
    ).toMatchObject({
      ok: true,
    });
    expect(
      await cli(
        world.ann,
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
    const unchanged = output.table(
      await api(world.ann, "GET", `/v1/databases/${database}/tables/items`),
    );
    expect(unchanged.label).toBe(table.label);
    expect(unchanged.updatedAt).toBe(table.updatedAt);
    expect(unchanged.fields.find((f) => f.key === "n__integer")).toEqual(
      table.fields.find((f) => f.key === "n__integer"),
    );

    // The numbers as read go through, and a second client holding the old numbers gets 409 on both interfaces.
    const stale = {
      version: row.version,
      table: table.updatedAt,
      field: z.number().parse(table.fields.find((field) => field.key === "n__integer")?.updatedAt),
    };
    expect(
      (
        await cli(
          world.ann,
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
          world.ann,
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
          world.ann,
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
      world.ann,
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
    expect(output.message(lateRow)).toBe(
      output.message(
        await api(world.ann, "PATCH", rowUrl, { data: { n__integer: 6 }, version: stale.version }),
      ),
    );
    expect(
      await cli(
        world.ann,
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
        world.ann,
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
    expect(await readRow()).toMatchObject({ version: 2, data: { n__integer: 5 } });
    const after = output.table(
      await api(world.ann, "GET", `/v1/databases/${database}/tables/items`),
    );
    expect(after.label).toBe("Things");
    expect(after.fields.find((f) => f.key === "n__integer")).toMatchObject({ label: "Count" });
  });

  it("shows the version and updatedAt a person needs to copy", async () => {
    const world = await seedWorld();
    const database = output.database(
      await api(world.ann, "POST", "/v1/databases", { name: "Copyable" }),
    ).id;
    await api(world.ann, "POST", `/v1/databases/${database}/tables`, {
      key: "items",
      fields: [{ name: "n", type: "integer" }],
    });
    const row = output.row(
      await api(world.ann, "POST", `/v1/databases/${database}/tables/items/rows`, {
        data: { n__integer: 1 },
      }),
    ).id;
    const table = output.table(
      await api(world.ann, "GET", `/v1/databases/${database}/tables/items`),
    );
    // The JSON output carries what the API sends.
    expect(
      output.table(await cli(world.ann, "databases", "tables", "get", database, "items")).updatedAt,
    ).toBe(table.updatedAt);
    expect(
      output.field(
        await cli(world.ann, "databases", "fields", "get", database, "items", "n__integer"),
      ).updatedAt,
    ).toBe(table.fields[0]?.updatedAt);
    const text = databaseText.bind(null, world.ann.key);
    const stamp = String(table.updatedAt);
    const fieldStamp = String(z.number().parse(table.fields[0]?.updatedAt));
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
    const world = await seedWorld();
    const database = output.database(
      await api(world.ann, "POST", "/v1/databases", { name: "Paged" }),
    ).id;
    await api(world.ann, "POST", `/v1/databases/${database}/tables`, {
      key: "items",
      fields: [
        { name: "n", type: "integer" },
        { name: "kind", type: "short_text" },
      ],
    });
    for (let number = 1; number <= 7; number++) {
      await api(world.ann, "POST", `/v1/databases/${database}/tables/items/rows`, {
        data: { n__integer: number, kind__text: number % 2 ? "odd, big" : "even" },
      });
    }
    const all = await cli(
      world.ann,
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
    expect(output.rows(all).rows.map((row) => row.data.n__integer)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(all.data).toMatchObject({ next: null, total: 7 });
    const odd = await cli(
      world.ann,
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
    expect(output.rows(odd).rows).toHaveLength(4);
    const some = await cli(
      world.ann,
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
    expect(output.rows(some).rows.map((row) => row.data.n__integer)).toEqual([2, 4]);
  });

  it("coerces --set by the key's type and rejects malformed input as a usage error", async () => {
    const world = await seedWorld();
    const database = output.database(
      await api(world.ann, "POST", "/v1/databases", { name: "Typed" }),
    ).id;
    await api(world.ann, "POST", `/v1/databases/${database}/tables`, {
      key: "items",
      fields: [
        { name: "n", type: "integer" },
        { name: "done", type: "checkbox" },
        { name: "label", type: "short_text" },
      ],
    });
    const added = await cli(
      world.ann,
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
    expect(output.row(added).data).toMatchObject({
      n__integer: 12,
      done__checkbox: true,
      label__text: "007",
    });
    const emptied = await cli(
      world.ann,
      "databases",
      "rows",
      "update",
      database,
      "items",
      output.row(added).id,
      "--set",
      "n__integer=null",
      "--version",
      String(output.row(added).version),
    );
    expect(output.row(emptied).data.n__integer).toBeNull();
    expect(
      await cli(world.ann, "databases", "rows", "add", database, "items", "--data", "[1]"),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(world.ann, "databases", "rows", "add", database, "items", "--data", "{not json"),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(world.ann, "databases", "rows", "add", database, "items", "--set", "justakey"),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(world.ann, "databases", "grants", "grant", database, "--role", "viewer"),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(
        world.ann,
        "databases",
        "grants",
        "grant",
        database,
        "--agent",
        world.bob.id,
        "--team",
        world.allAgents,
        "--role",
        "viewer",
      ),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(
        world.ann,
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
        world.ann,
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
    const world = await seedWorld();
    const other = await seedWorld();
    const humans = await seedHumans(world, other);
    const database = output.database(
      await api(world.ann, "POST", "/v1/databases", { name: "People" }),
    ).id;
    const byEmail = await cli(
      world.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--user",
      `EVE.${world.suffix}@Example.com`,
      "--role",
      "viewer",
    );
    expect(output.grant(byEmail)).toMatchObject({
      role: "viewer",
      subject: { type: "user", id: humans.eve, name: "Eve Stone" },
    });
    const byId = await cli(
      world.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--user",
      humans.fay,
      "--role",
      "commenter",
    );
    expect(output.grant(byId).subject).toMatchObject({
      type: "user",
      id: humans.fay,
      email: `fay.${world.suffix}@example.com`,
    });
    const whole = await cli(
      world.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--workspace",
      "--role",
      "viewer",
    );
    expect(output.grant(whole).subject).toMatchObject({ type: "workspace", id: world.workspaceId });
    // A person who has signed in but is not a member, a member of another workspace and an unknown email are refused.
    const stranger = await cli(
      world.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--user",
      `gus.${world.suffix}@example.com`,
      "--role",
      "viewer",
    );
    expect(stranger).toMatchObject({ ok: false, code: "not_found", exit: 3 });
    expect(output.message(stranger)).toMatch(/members of this workspace who have signed in/i);
    expect(
      await cli(
        world.ann,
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
      world.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--user",
      humans.gus,
      "--role",
      "viewer",
    );
    const servedId = await api(world.ann, "POST", `/v1/databases/${database}/grants`, {
      subjectType: "user",
      subjectId: humans.gus,
      role: "viewer",
    });
    expect(sentId).toMatchObject({ ok: false, code: "invalid_subject", exit: 3 });
    expect(output.message(sentId)).toBe(output.message(servedId));
    // The API refuses a workspace id that is not this one; the CLI always sends this workspace's own id.
    expect(
      (
        await api(world.ann, "POST", `/v1/databases/${database}/grants`, {
          subjectType: "workspace",
          subjectId: other.workspaceId,
          role: "viewer",
        })
      ).code,
    ).toBe("invalid_subject");
    expect(
      (
        await api(world.ann, "POST", `/v1/databases/${database}/grants`, {
          subjectType: "user",
          subjectId: humans.hal,
          role: "viewer",
        })
      ).code,
    ).toBe("invalid_subject");
    // Exactly one subject flag.
    expect(
      await cli(
        world.ann,
        "databases",
        "grants",
        "grant",
        database,
        "--user",
        humans.eve,
        "--workspace",
        "--role",
        "viewer",
      ),
    ).toMatchObject({ ok: false, exit: 1 });
    expect(
      await cli(
        world.ann,
        "databases",
        "grants",
        "grant",
        database,
        "--user",
        humans.eve,
        "--agent",
        "bob",
        "--role",
        "viewer",
      ),
    ).toMatchObject({ ok: false, exit: 1 });
    // The candidates list people and the workspace, and the plain text output shows them.
    const candidates = await cli(world.ann, "databases", "candidates", database);
    expect(output.candidates(candidates).people).toEqual([
      { id: humans.eve, name: "Eve Stone", email: `eve.${world.suffix}@example.com` },
      { id: humans.fay, name: "Fay", email: `fay.${world.suffix}@example.com` },
    ]);
    expect(output.candidates(candidates).workspace).toMatchObject({ id: world.workspaceId });
    // Human output.
    const text = databaseText.bind(null, world.ann.key);
    const grantsText = await text("databases", "grants", "list", database);
    expect(grantsText).toContain(`Eve Stone <eve.${world.suffix}@example.com>`);
    expect(grantsText).toMatch(/workspace\s.*every agent and every member/);
    const candidatesText = await text("databases", "candidates", database);
    expect(candidatesText).toContain(`eve.${world.suffix}@example.com`);
    expect(candidatesText).toMatch(/workspace/);
  });

  it("shares by agent slug and by team name, and shows databases in the agent's activity feed", async () => {
    const world = await seedWorld();
    const database = output.database(
      await api(world.ann, "POST", "/v1/databases", { name: "Shared" }),
    ).id;
    const bySlug = await cli(
      world.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--agent",
      "bob",
      "--role",
      "viewer",
    );
    expect(output.grant(bySlug)).toMatchObject({ role: "viewer", subject: { id: world.bob.id } });
    const crew = output.team(await api(world.ann, "POST", "/v1/teams", { name: "Crew" })).id;
    const byName = await cli(
      world.ann,
      "databases",
      "grants",
      "grant",
      database,
      "--team",
      "Crew",
      "--role",
      "commenter",
    );
    expect(output.grant(byName)).toMatchObject({ role: "commenter", subject: { id: crew } });
    const feed = await cli(world.ann, "agents", "activity", "ann", "--type", "database");
    expect(feed.ok).toBe(true);
    expect(output.feed(feed).events.length).toBeGreaterThan(0);
    expect(output.feed(feed).events.every((event) => event.type === "database")).toBe(true);
    const profile = await cli(world.ann, "agents", "profile", "ann");
    expect(output.profile(profile).counts.databases).toBeGreaterThan(0);
  });
});

// ---- the role matrix, over HTTP with agent keys ----

const rank = (role: Role): number => ROLES.indexOf(role);
type Op = {
  name: string;
  min: Role;
  run: (who: { key: string; id: string }, c: Ctx) => Promise<Outcome & { status: number }>;
};

const d = (c: Ctx): string => `/v1/databases/${c.id}`;

/** Every operation with the lowest role that may use it. Operations that destroy something make their own target first. */
const OPERATIONS: Op[] = [
  { name: "GET database", min: "viewer", run: (actor, c) => api(actor, "GET", d(c)) },
  {
    name: "GET navigation",
    min: "viewer",
    run: (actor, c) => api(actor, "GET", `/v1/databases/navigation?databaseId=${c.id}`),
  },
  { name: "GET overview", min: "viewer", run: (actor, c) => api(actor, "GET", `${d(c)}/overview`) },
  { name: "GET usage", min: "viewer", run: (actor, c) => api(actor, "GET", `${d(c)}/usage`) },
  { name: "GET tables", min: "viewer", run: (actor, c) => api(actor, "GET", `${d(c)}/tables`) },
  {
    name: "GET table",
    min: "viewer",
    run: (actor, c) => api(actor, "GET", `${d(c)}/tables/orders`),
  },
  {
    name: "GET fields",
    min: "viewer",
    run: (actor, c) => api(actor, "GET", `${d(c)}/tables/orders/fields`),
  },
  {
    name: "GET field",
    min: "viewer",
    run: (actor, c) => api(actor, "GET", `${d(c)}/tables/orders/fields/units__integer`),
  },
  {
    name: "GET rows",
    min: "viewer",
    run: (actor, c) => api(actor, "GET", `${d(c)}/tables/orders/rows?sort=units__integer&limit=1`),
  },
  {
    name: "GET row",
    min: "viewer",
    run: (actor, c) => api(actor, "GET", `${d(c)}/tables/orders/rows/${c.row}`),
  },
  {
    name: "GET timeline with counts",
    min: "viewer",
    run: (actor, c) => api(actor, "GET", `${d(c)}/tables/orders/rows/${c.row}/timeline`),
  },
  {
    name: "GET comment",
    min: "viewer",
    run: (actor, c) => api(actor, "GET", `${d(c)}/comments/${c.comment}`),
  },
  {
    name: "POST comment",
    min: "commenter",
    run: (actor, c) =>
      api(actor, "POST", `${d(c)}/tables/orders/rows/${c.row}/comments`, { body: "Looks good" }),
  },
  {
    name: "PATCH own comment",
    min: "commenter",
    run: async (actor, c) => {
      const made = await api(actor, "POST", `${d(c)}/tables/orders/rows/${c.row}/comments`, {
        body: "Mine",
      });
      return made.ok
        ? api(actor, "PATCH", `${d(c)}/comments/${output.comment(made).id}`, {
            body: "Mine, edited",
          })
        : made;
    },
  },
  {
    name: "DELETE own comment",
    min: "commenter",
    run: async (actor, c) => {
      const made = await api(actor, "POST", `${d(c)}/tables/orders/rows/${c.row}/comments`, {
        body: "Mine",
      });
      return made.ok ? api(actor, "DELETE", `${d(c)}/comments/${output.comment(made).id}`) : made;
    },
  },
  {
    name: "POST row",
    min: "editor",
    run: (actor, c) =>
      api(actor, "POST", `${d(c)}/tables/orders/rows`, {
        data: { units__integer: 40 + c.sequence() },
      }),
  },
  {
    name: "PATCH row",
    min: "editor",
    run: async (actor, c) => {
      const version = output.row(
        await api(c.owner, "GET", `${d(c)}/tables/orders/rows/${c.row}`),
      ).version;
      return api(actor, "PATCH", `${d(c)}/tables/orders/rows/${c.row}`, {
        data: { note__text: `by ${actor.id}` },
        version,
      });
    },
  },
  {
    name: "POST row archive",
    min: "editor",
    run: async (actor, c) =>
      api(
        actor,
        "POST",
        `${d(c)}/tables/orders/rows/${output.row(await api(c.owner, "POST", `${d(c)}/tables/orders/rows`, { data: { units__integer: 60 + c.sequence() } })).id}/archive`,
      ),
  },
  {
    name: "PATCH database",
    min: "owner",
    run: (actor, c) => api(actor, "PATCH", d(c), { description: `Set by ${actor.id}` }),
  },
  {
    name: "POST provision",
    min: "editor",
    run: (actor, c) => api(actor, "POST", `${d(c)}/provision`),
  },
  {
    name: "POST table",
    min: "owner",
    run: (actor, c) => api(actor, "POST", `${d(c)}/tables`, { key: `t${c.sequence()}` }),
  },
  {
    name: "PATCH table",
    min: "owner",
    run: async (actor, c) => {
      const updatedAt = output.table(await api(c.owner, "GET", `${d(c)}/tables/orders`)).updatedAt;
      return api(actor, "PATCH", `${d(c)}/tables/orders`, { label: "Orders", updatedAt });
    },
  },
  {
    name: "POST table archive",
    min: "owner",
    run: async (actor, c) =>
      api(
        actor,
        "POST",
        `${d(c)}/tables/${output.table(await api(c.owner, "POST", `${d(c)}/tables`, { key: `a${c.sequence()}` })).key}/archive`,
      ),
  },
  {
    name: "POST field",
    min: "owner",
    run: (actor, c) =>
      api(actor, "POST", `${d(c)}/tables/orders/fields`, {
        name: `f${c.sequence()}`,
        type: "short_text",
      }),
  },
  {
    name: "PATCH field",
    min: "owner",
    run: async (actor, c) => {
      const updatedAt = output.field(
        await api(c.owner, "GET", `${d(c)}/tables/orders/fields/note__text`),
      ).updatedAt;
      return api(actor, "PATCH", `${d(c)}/tables/orders/fields/note__text`, {
        label: "Note",
        updatedAt,
      });
    },
  },
  {
    name: "POST field archive",
    min: "owner",
    run: async (actor, c) =>
      api(
        actor,
        "POST",
        `${d(c)}/tables/orders/fields/${output.field(await api(c.owner, "POST", `${d(c)}/tables/orders/fields`, { name: `g${c.sequence()}`, type: "short_text" })).key}/archive`,
      ),
  },
  { name: "GET grants", min: "owner", run: (actor, c) => api(actor, "GET", `${d(c)}/grants`) },
  {
    name: "GET candidates",
    min: "owner",
    run: (actor, c) => api(actor, "GET", `${d(c)}/candidates`),
  },
  {
    name: "POST grant",
    min: "owner",
    run: (actor, c) =>
      api(actor, "POST", `${d(c)}/grants`, {
        subjectType: "agent",
        subjectId: actor.id,
        role: "owner",
      }),
  },
  {
    name: "PATCH grant",
    min: "owner",
    run: async (actor, c) =>
      api(actor, "PATCH", `${d(c)}/grants/${(await listGrant(c, "dee")) ?? "dg_none"}`, {
        role: "editor",
      }),
  },
  {
    name: "DELETE grant",
    min: "owner",
    run: async (actor, c) => {
      const other = await api(c.owner, "POST", `${d(c)}/grants`, {
        subjectType: "team",
        subjectId: c.allAgents,
        role: "viewer",
      });
      return api(actor, "DELETE", `${d(c)}/grants/${output.grant(other).id}`);
    },
  },
];
const listGrant = async (c: Ctx, slug: string): Promise<string | undefined> =>
  output
    .grants(await api(c.owner, "GET", `${d(c)}/grants`))
    .find((g) => g.subject.name.toLowerCase() === slug)?.id;

describe("Databases: what each role may do (HTTP, agent keys)", () => {
  it("allows an operation from its lowest role up and answers 403 below it", async () => {
    const context = await fixture();
    const seen = new Set<string>();
    for (const op of OPERATIONS) {
      for (const role of ROLES) {
        const out = await op.run(context.people[role], context.ctx);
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
    const context = await fixture();
    for (const role of ["viewer", "commenter", "editor"] as const) {
      expect(
        await api(context.people[role], "POST", `/v1/databases/${context.id}/archive`),
      ).toMatchObject({
        status: 403,
        code: "forbidden",
      });
    }
    expect(
      (await api(context.people.owner, "POST", `/v1/databases/${context.id}/archive`)).ok,
    ).toBe(true);
    for (const role of ROLES) {
      expect((await api(context.people[role], "GET", `/v1/databases/${context.id}`)).ok, role).toBe(
        false,
      );
    }
    for (const role of ROLES) {
      expect(
        output
          .databases(await api(context.people[role], "GET", "/v1/databases?archived=true"))
          .map((entry) => entry.id),
        role,
      ).toContain(context.id);
    }
  });

  it("lets an Owner remove another's comment while a Commenter cannot", async () => {
    const context = await fixture();
    expect(
      await api(
        context.people.commenter,
        "DELETE",
        `/v1/databases/${context.id}/comments/${context.comment}`,
      ),
    ).toMatchObject({ status: 403, code: "forbidden" });
    expect(
      await api(
        context.people.commenter,
        "PATCH",
        `/v1/databases/${context.id}/comments/${context.comment}`,
        {
          body: "x",
        },
      ),
    ).toMatchObject({ status: 403, code: "forbidden" });
    expect(
      (
        await api(
          context.people.owner,
          "DELETE",
          `/v1/databases/${context.id}/comments/${context.comment}`,
        )
      ).data,
    ).toEqual({ id: context.comment, removed: true });
  });

  it("shows a Viewer the counts and the relation labels", async () => {
    const context = await fixture();
    const timeline = await api(
      context.people.viewer,
      "GET",
      `/v1/databases/${context.id}/tables/orders/rows/${context.row}/timeline`,
    );
    const { counts } = output.timeline(timeline);
    expect(counts).toMatchObject({ comments: 1 });
    expect(counts.all).toBe(counts.comments + counts.activity);
    const rows = await api(
      context.people.viewer,
      "GET",
      `/v1/databases/${context.id}/tables/orders/rows`,
    );
    expect(output.rows(rows).labels.customer__relation?.[context.customer]).toBe("Acme");
    const overview = await api(
      context.people.viewer,
      "GET",
      `/v1/databases/${context.id}/overview`,
    );
    expect(output.overview(overview).totals).toEqual({ tables: 2, rows: 2 });
  });

  it("applies the highest role when an agent has several grants", async () => {
    const context = await fixture();
    expect(
      await api(context.people.viewer, "POST", `/v1/databases/${context.id}/tables/orders/rows`, {
        data: { units__integer: 3 },
      }),
    ).toMatchObject({ status: 403 });
    await api(context.people.owner, "POST", `/v1/databases/${context.id}/grants`, {
      subjectType: "team",
      subjectId: context.world.allAgents,
      role: "editor",
    });
    expect(
      (
        await api(context.people.viewer, "POST", `/v1/databases/${context.id}/tables/orders/rows`, {
          data: { units__integer: 3 },
        })
      ).ok,
    ).toBe(true);
  });
});

describe("Databases: what a stranger learns", () => {
  it("answers the same safe not-found for another workspace, for an agent without a grant and for a database that does not exist", async () => {
    const context = await fixture();
    const outsider = await seedWorld();
    const strangers: [string, { key: string; id: string }][] = [
      ["another workspace", outsider.ann],
      ["no grant", context.world.boss],
    ];
    const targets = (id: string): [string, string, unknown?][] => [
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
      ["GET", `/v1/databases/${id}/tables/orders/rows/${context.row}`],
      ["PATCH", `/v1/databases/${id}/tables/orders/rows/${context.row}`, { data: {} }],
      ["POST", `/v1/databases/${id}/tables/orders/rows/${context.row}/archive`],
      ["GET", `/v1/databases/${id}/tables/orders/rows/${context.row}/timeline`],
      ["POST", `/v1/databases/${id}/tables/orders/rows/${context.row}/comments`, { body: "x" }],
      ["GET", `/v1/databases/${id}/comments/${context.comment}`],
      ["PATCH", `/v1/databases/${id}/comments/${context.comment}`, { body: "x" }],
      ["DELETE", `/v1/databases/${id}/comments/${context.comment}`],
      ["GET", `/v1/databases/${id}/grants`],
      [
        "POST",
        `/v1/databases/${id}/grants`,
        { subjectType: "agent", subjectId: context.world.boss.id, role: "owner" },
      ],
      ["PATCH", `/v1/databases/${id}/grants/dg_x`, { role: "viewer" }],
      ["DELETE", `/v1/databases/${id}/grants/dg_x`],
      ["GET", `/v1/databases/${id}/candidates`],
    ];
    expect(targets(context.id)).toHaveLength(32);
    for (const [label, who] of strangers) {
      for (const [method, path, body] of targets(context.id)) {
        const out = await api(who, method, path, body);
        const missing = await api(who, method, path.replace(context.id, "dbs_doesnotexist"), body);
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
    expect(
      output.database(await api(context.world.ann, "GET", `/v1/databases/${context.id}`)).name,
    ).toBe("Matrix");
    expect(output.databases(await api(outsider.ann, "GET", "/v1/databases"))).toEqual([]);
  });

  it("does not list or share across workspaces", async () => {
    const context = await fixture();
    const outsider = await seedWorld();
    expect(
      (
        await api(context.world.ann, "POST", `/v1/databases/${context.id}/grants`, {
          subjectType: "agent",
          subjectId: outsider.ann.id,
          role: "viewer",
        })
      ).code,
    ).toBe("invalid_subject");
    expect(
      (
        await api(context.world.ann, "POST", `/v1/databases/${context.id}/grants`, {
          subjectType: "team",
          subjectId: outsider.allAgents,
          role: "viewer",
        })
      ).code,
    ).toBe("invalid_subject");
    expect(
      output
        .candidates(await api(context.world.ann, "GET", `/v1/databases/${context.id}/candidates`))
        .agents.map((entry) => entry.id),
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
    const doc = z
      .object({ paths: z.record(z.string(), z.record(z.string(), z.unknown())) })
      .parse(apiDocument());
    const served = Object.entries(doc.paths)
      .filter(([path]) => /^\/v1\/databases(\/|$)/.test(path))
      .flatMap(([path, methods]) =>
        Object.keys(methods)
          .filter((m) => ["get", "post", "put", "patch", "delete"].includes(m))
          .map((m) => `${m.toUpperCase()} ${path}`),
      );
    expect(served.toSorted()).toEqual(Object.keys(COVERED).toSorted());
    expect(Object.keys(COVERED)).toHaveLength(34);
    expect([...new Set(Object.values(COVERED))].toSorted()).toEqual(
      [...SURFACE_METHODS].toSorted(),
    );
    for (const surface of databasesSurfaces) {
      for (const method of Object.values(COVERED)) {
        expect(surface[method], `${surface.name}.${method}`).toBeTypeOf("function");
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
    const world = await seedWorld();
    const createDatabase = async (name: string): Promise<string> =>
      output.database(await apiDatabases.create(world.ann, { name })).id;
    const id = await createDatabase("Orders");
    const empty = await createDatabase("Empty");
    const archived = await createDatabase("Archived");
    await apiDatabases.archive(world.ann, archived);
    await apiDatabases.createTable(world.ann, id, {
      key: "orders",
      label: "My orders",
      fields: CUSTOMERS,
    });
    await apiDatabases.createTable(world.ann, id, { key: "old" });
    expect((await apiDatabases.archiveTable(world.ann, id, "old")).ok).toBe(true);
    const batch = vi.spyOn(store, "batch");
    for (const surface of databasesSurfaces) {
      batch.mockClear();
      const page = output.navigation(await surface.navigation(world.ann, undefined, 1));
      const cursor = z.string().parse(page.next);
      expect(batch).toHaveBeenCalledTimes(1);
      const statements = batch.mock.calls[0]?.[1];
      expect(statements).toHaveLength(1);
      const sql = statements?.[0]?.sql;
      expect(statements).toEqual([{ sql }]);
      expect(sql).toMatch(/^SELECT "key", "label" FROM "_ag_tables"/);
      expect(cursor).toBe(page.databases[0]?.id);
      const last = output.navigation(await surface.navigation(world.ann, undefined, 1, cursor));
      expect(last.next).toBeNull();
      expect([...page.databases, ...last.databases]).toEqual(
        [
          {
            id,
            state: "ready",
            tables: [{ key: "orders", label: "My orders" }],
            can: { open: true, retry: false },
          },
          { id: empty, state: "ready", tables: [], can: { open: true, retry: false } },
        ].toSorted((a, b) => a.id.localeCompare(b.id)),
      );
      expect((await surface.navigation(world.ann, archived)).code).toBe("not_found");
      expect((await surface.navigation(world.ann, undefined, 101)).code).toBe("invalid_request");
      expect((await surface.navigation(world.ann, id, undefined, cursor)).code).toBe(
        "invalid_request",
      );
      store.failBatch.times = 1;
      const partial = output.navigation(await surface.navigation(world.ann));
      const first = partial.databases[0];
      assert.isDefined(first);
      expect(first).toEqual({
        id: cursor,
        state: "unavailable",
        tables: [],
        can: { open: false, retry: true },
      });
      expect(partial.databases[1]).toEqual(last.databases[0]);
      batch.mockClear();
      expect((await surface.navigation(world.ann, first.id)).data).toEqual({
        databases: page.databases,
        next: null,
      });
      expect(batch).toHaveBeenCalledTimes(1);
      expect((await surface.navigation(world.cy)).data).toEqual({ databases: [], next: null });
      expect(batch).toHaveBeenCalledTimes(1);
    }
  });

  it("never provisions storage on a navigation read and starts independent catalogs together", async () => {
    const store = memoryD1();
    installDatabases(store);
    const world = await seedWorld();
    await apiDatabases.create(world.ann, { name: "First" });
    await apiDatabases.create(world.ann, { name: "Second" });
    store.failCreate.times = 1;
    const failed = output.database(await apiDatabases.create(world.ann, { name: "Offline" })).id;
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
    const page = output.navigation(await apiDatabases.navigation(world.ann));
    expect(page.databases).toContainEqual({
      id: failed,
      state: "unavailable",
      tables: [],
      can: { open: false, retry: true },
    });
    expect(batch).toHaveBeenCalledTimes(2);
    expect(store.creates).toHaveLength(3);
  });

  it("honors the acting agent and console person grant, and checks access again on retry", async () => {
    const world = await seedWorld();
    const humans = await seedHumans(world, await seedWorld());
    const id = output.database(await apiDatabases.create(world.ann, { name: "Personal" })).id;
    const grant = await apiDatabases.grant(world.ann, id, { user: humans.eve, role: "viewer" });
    const readNavigation = async (): Promise<Response> =>
      consoleDatabases(
        new Request(`https://example.com/api/databases/navigation?agent=bob&databaseId=${id}`),
        {
          agentId: world.bob.id,
          userId: humans.eve,
          workspaceId: world.workspaceId,
          workspaceSlug: world.suffix,
          mailDomain: "example.com",
          keyId: "",
          scopes: [],
        },
      );
    const res = await readNavigation();
    expect(res.headers.get("server-timing")).toMatch(/^navigation;dur=/);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(navigationSchema.parse(await res.json()).databases[0]?.id).toBe(id);
    expect((await apiDatabases.navigation(world.bob, id)).code).toBe("not_found");
    expect(
      output.navigation(await api(world.boss, "GET", "/v1/databases/navigation?agent=ann"))
        .databases[0]?.id,
    ).toBe(id);
    await apiDatabases.revoke(world.ann, id, output.grant(grant).id);
    expect((await readNavigation()).status).toBe(404);
  });
});

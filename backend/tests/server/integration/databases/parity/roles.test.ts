import "./setup";
import { describe, expect, it } from "vitest";

import { databaseOutput as output } from "../../../../support/database-output";
import { api } from "../../../../support/teams-world";
import type { Operation } from "./operations/operation";
import { OPERATIONS } from "./operations/operations";
import { ROLES, roleMatrix } from "./role-matrix";
import type { Role, RoleMatrix } from "./role-matrix";

const FORBIDDEN = { status: 403, code: "forbidden" };
const rank = (role: Role): number => ROLES.indexOf(role);

/** Runs one operation as one role: it works from the operation's lowest role up and answers 403 below it. */
async function checkOperation(op: Operation, role: Role, matrix: RoleMatrix): Promise<void> {
  const { ok, code, status, data } = await op.run(matrix.people[role], matrix);
  const asked = { op: op.name, role };
  if (rank(role) >= rank(op.min)) {
    expect({ ...asked, ok, code }, JSON.stringify(data)).toEqual({
      ...asked,
      ok: true,
      code: null,
    });
  } else {
    expect({ ...asked, code, status }).toEqual({ ...asked, ...FORBIDDEN });
  }
}

/** Every operation over HTTP with agent keys of each role: Viewer, Commenter, Editor and Owner. */
describe("Databases: what each role may do (HTTP, agent keys)", () => {
  it("allows an operation from its lowest role up and answers 403 below it", async () => {
    const matrix = await roleMatrix();
    const seen = new Set<string>();
    for (const op of OPERATIONS) {
      for (const role of ROLES) {
        await checkOperation(op, role, matrix);
        seen.add(`${op.name}:${role}`);
      }
    }
    expect(seen.size).toBe(OPERATIONS.length * ROLES.length);
  });

  it("keeps archive and the database operations behind the right role", async () => {
    const { people, id, url } = await roleMatrix();
    for (const role of ["viewer", "commenter", "editor"] as const) {
      expect(await api(people[role], "POST", `${url}/archive`)).toMatchObject(FORBIDDEN);
    }
    expect((await api(people.owner, "POST", `${url}/archive`)).ok).toBe(true);
    for (const role of ROLES) {
      expect((await api(people[role], "GET", url)).ok, role).toBe(false);
    }
    for (const role of ROLES) {
      const archived = await api(people[role], "GET", "/v1/databases?archived=true");
      const ids = output.databases(archived).map((database) => database.id);
      expect(ids, role).toContain(id);
    }
  });
});

import "./setup";
import { describe, expect, it } from "vitest";

import { databaseOutput as output } from "../../../../support/database-output";
import { api, seedWorld } from "../../../../support/teams-world";
import type { Person } from "../../../../support/teams-world";
import { roleMatrix } from "./role-matrix";
import type { RoleMatrix } from "./role-matrix";
import { strangerCalls } from "./stranger-calls";

/** Every call gets the answer of a database that does not exist. */
async function checkLearnsNothing(
  matrix: RoleMatrix,
  label: string,
  stranger: Person,
): Promise<void> {
  const unknown = strangerCalls(matrix, "dbs_doesnotexist");
  for (const [i, [method, path, body]] of strangerCalls(matrix, matrix.id).entries()) {
    const call = { label, method, path };
    const { status, code, data } = await api(stranger, method, path, body);
    const missing = await api(stranger, ...unknown[i]!);
    expect({ ...call, status, code }).toEqual({ ...call, status: 404, code: "not_found" });
    expect(data, `${label}: ${method} ${path}`).toEqual(missing.data);
  }
}

/** Agents that must not even learn the database exists: of another workspace, or without a grant. */
describe("Databases: what a stranger learns", () => {
  it("answers the same safe not-found for another workspace, for an agent without a grant and for a database that does not exist", async () => {
    const matrix = await roleMatrix();
    const outsider = await seedWorld();
    expect(strangerCalls(matrix, matrix.id)).toHaveLength(32);
    await checkLearnsNothing(matrix, "another workspace", outsider.ann);
    await checkLearnsNothing(matrix, "no grant", matrix.world.boss);
    // Nothing changed for the owner.
    const mine = output.database(await api(matrix.people.owner, "GET", matrix.url));
    expect(mine.name).toBe("Matrix");
    expect(output.databases(await api(outsider.ann, "GET", "/v1/databases"))).toEqual([]);
  });

  it("does not list or share across workspaces", async () => {
    const { people, url } = await roleMatrix();
    const outsider = await seedWorld();
    const agent = { subjectType: "agent", subjectId: outsider.ann.id, role: "viewer" };
    expect((await api(people.owner, "POST", `${url}/grants`, agent)).code).toBe("invalid_subject");
    const team = { subjectType: "team", subjectId: outsider.allAgents, role: "viewer" };
    expect((await api(people.owner, "POST", `${url}/grants`, team)).code).toBe("invalid_subject");
    const candidates = output.candidates(await api(people.owner, "GET", `${url}/candidates`));
    expect(candidates.agents.map(({ id }) => id)).not.toContain(outsider.ann.id);
  });
});

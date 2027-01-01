import { agents } from "@schema";
import { and, eq, inArray } from "void/db";

import { db } from "@/server/database";

import type { DatabaseRow } from "./access";
import { invalidInput } from "./invalid-input";
import type { FieldValue } from "./read-values";
import { rolesFor } from "./roles-for";

async function findActiveAgents(
  workspaceId: string,
  ids: readonly string[],
): Promise<ReadonlySet<string>> {
  const isActive = and(
    eq(agents.workspaceId, workspaceId),
    eq(agents.status, "active"),
    inArray(agents.id, [...ids]),
  );
  const found = await db.select({ id: agents.id }).from(agents).where(isActive);
  return new Set(found.map(({ id }) => id));
}

/** The agents that can open the database, with any role. */
async function findEligible(
  database: DatabaseRow,
  ids: readonly string[],
): Promise<ReadonlySet<string>> {
  const { id: databaseId, workspaceId } = database;
  const eligible = await Promise.all(
    ids.map(async (agentId) => {
      const roles = await rolesFor({ workspaceId, agentId }, [database]);
      return roles.has(databaseId) ? [agentId] : [];
    }),
  );
  return new Set(eligible.flat());
}

/** Checks that every agent a person field names is active and can open this database. */
export async function checkPeople(
  database: DatabaseRow,
  values: readonly FieldValue[],
): Promise<void> {
  const people = values.flatMap(({ field, stored }) =>
    field.type === "person" && stored !== null ? [{ key: field.key, id: String(stored) }] : [],
  );
  if (people.length === 0) return;
  const named = new Set(people.map(({ id }) => id));
  const ids = [...named];
  const active = await findActiveAgents(database.workspaceId, ids);
  const unknown = people.find(({ id }) => !active.has(id));
  if (unknown) {
    throw invalidInput(
      `${unknown.key}: ${unknown.id} is not an active agent of this workspace`,
      "invalid_value",
    );
  }
  const eligible = await findEligible(database, ids);
  const outsider = people.find(({ id }) => !eligible.has(id));
  if (!outsider) return;
  throw invalidInput(
    `${outsider.key}: ${outsider.id} has no access to this database, so it cannot be named here. Share the database with it first`,
    "invalid_value",
  );
}

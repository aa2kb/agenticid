import { databases } from "@schema";
import { and, eq } from "void/db";

import { db } from "@/server/database";

import { ApiProblemError } from "../api/problem";
import { isUniqueViolation } from "../is-unique-violation";
import type { InstanceRow, Who } from "./access";
import { cleanDatabaseName } from "./clean-database-name";
import { cleanDescription } from "./clean-description";
import { databaseInfo } from "./database-info";
import type { DatabaseInfo } from "./describe-databases";
import { insertDatabase } from "./insert-database";
import type { NewDatabase } from "./insert-database";
import { isNameTaken } from "./is-name-taken";
import { ownerTeam } from "./owner-team";
import { provision } from "./provision";

type DatabaseInput = {
  name: string;
  description?: string | undefined;
  teamId?: string | null | undefined;
};

const MAX_DATABASES_PER_AGENT = 50;

function nameTaken({ name, teamId }: NewDatabase): ApiProblemError {
  const place = teamId === null ? "your personal databases" : "this team";
  const message = `There is already a database called "${name}" in ${place}`;
  return new ApiProblemError(409, "name_taken", message);
}

async function checkDatabaseLimit({ agentId, workspaceId }: Who): Promise<void> {
  const isOwn = and(
    eq(databases.workspaceId, workspaceId),
    eq(databases.creatorAgentId, agentId),
    eq(databases.status, "active"),
  );
  const owned = await db.$count(databases, isOwn);
  if (owned < MAX_DATABASES_PER_AGENT) return;
  throw new ApiProblemError(
    409,
    "database_limit",
    `An agent can create ${MAX_DATABASES_PER_AGENT} databases`,
  );
}

/** Two requests may take the same name at once: the one the unique index refuses gets the same 409. */
async function insertOnce(who: Who, database: NewDatabase): Promise<InstanceRow> {
  try {
    return await insertDatabase(who, database);
  } catch (error) {
    throw isUniqueViolation(error) ? nameTaken(database) : error;
  }
}

/** The database exists even when its D1 could not be created right now: it is listed with its storage state and retried. */
async function tryProvision(instance: InstanceRow): Promise<void> {
  try {
    await provision(instance);
  } catch (error) {
    // `provision` stored and logged why it failed.
    if (!(error instanceof ApiProblemError)) throw error;
  }
}

/** Creates a personal or a team database, with its creator as the first owner. */
export async function createDatabase(who: Who, input: DatabaseInput): Promise<DatabaseInfo> {
  const name = cleanDatabaseName(input.name);
  const teamId = await ownerTeam(who, input.teamId);
  const scopeKey = teamId ?? `agent:${who.agentId}`;
  const description = cleanDescription(input.description ?? "");
  const database = { name, description, teamId, scopeKey };
  if (await isNameTaken(who, name, { scopeKey })) throw nameTaken(database);
  await checkDatabaseLimit(who);
  const instance = await insertOnce(who, database);
  await tryProvision(instance);
  return databaseInfo(who, instance.databaseId);
}

import { ApiProblemError } from "../api/problem";
import { isUniqueViolation } from "../is-unique-violation";
import type { DatabaseRow, Who } from "./access";
import { cleanDatabaseName } from "./clean-database-name";
import { cleanDescription } from "./clean-description";
import { databaseInfo } from "./database-info";
import type { DatabaseInfo } from "./describe-databases";
import { isNameTaken } from "./is-name-taken";
import { openAsOwner } from "./open-as-owner";
import { saveDatabase } from "./save-database";

type DetailsChange = { name?: string | undefined; description?: string | undefined };

const nameTaken = (name: string): ApiProblemError =>
  new ApiProblemError(
    409,
    "name_taken",
    `There is already a database called "${name}" in this scope`,
  );

async function planRename(
  who: Who,
  { id, scopeKey }: DatabaseRow,
  wanted: string | undefined,
): Promise<Partial<DatabaseRow>> {
  if (wanted === undefined) return {};
  const name = cleanDatabaseName(wanted);
  if (await isNameTaken(who, name, { scopeKey, exceptId: id })) throw nameTaken(name);
  return { name, nameKey: name.toLowerCase() };
}

/** Changes a database's name or description. Only an Owner may. */
export async function updateDatabase(
  who: Who,
  databaseId: string,
  { description, name }: DetailsChange,
): Promise<DatabaseInfo> {
  const { database } = await openAsOwner(who, databaseId, "change the database's details");
  const renamed = await planRename(who, database, name);
  const described = description === undefined ? {} : { description: cleanDescription(description) };
  const set = { ...renamed, ...described };
  await saveDatabase(who, database, { action: "database.updated", set }).catch((error: unknown) => {
    // Another database can take the name after the check.
    throw name !== undefined && isUniqueViolation(error) ? nameTaken(name) : error;
  });
  return databaseInfo(who, database.id);
}

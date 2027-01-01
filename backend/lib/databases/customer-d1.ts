/** Customer SQL is sent only to an owned D1 database. No application driver is imported here. */
import { z } from "zod";

import { D1_UUID } from "./customer-instance";
import { d1Client } from "./d1-client";
import type { D1Account, D1Client } from "./d1-client";
import { D1Error } from "./d1-error";
import { D1_NAME_PREFIX } from "./physical-name";
import { protectStore } from "./protect-store";
import type { DatabaseStore } from "./store";

const foundDatabases = z.array(z.object({ uuid: z.string(), name: z.string() }));
const createdDatabase = z.object({ uuid: z.string() });
const cell = z.union([z.string(), z.number(), z.null()]);
const resultRow = z.record(z.string(), cell);
const queryResult = z.object({
  success: z.boolean().optional(),
  results: z.array(resultRow).optional(),
});
const queryResults = z.array(queryResult);
const databaseFile = z.object({ file_size: z.number() });

const NAME_SUFFIX = /^[a-z2-7]{26}$/;
const FIRST_REFUSED_STATUS = 300;
const BAD_REQUEST = 400;

async function findByName(client: D1Client, name: string): Promise<string | null> {
  const found = await client(`?name=${encodeURIComponent(name)}`);
  if (!found.success) return null;
  const same = foundDatabases.parse(found.result).find((database) => database.name === name);
  return same?.uuid ?? null;
}

const createWith =
  (client: D1Client): DatabaseStore["create"] =>
  async (name) => {
    const suffix = name.slice(D1_NAME_PREFIX.length);
    if (!name.startsWith(D1_NAME_PREFIX) || !NAME_SUFFIX.test(suffix)) {
      throw new D1Error(`Refused: database names start with ${D1_NAME_PREFIX}`, "platform");
    }
    const existing = await findByName(client, name);
    if (existing !== null) return { uuid: existing, existed: true };
    const made = await client("", { name });
    if (made.status < FIRST_REFUSED_STATUS && made.success) {
      return { uuid: createdDatabase.parse(made.result).uuid, existed: false };
    }
    // A lost answer: the database may exist now.
    const raced = await findByName(client, name);
    if (raced !== null) return { uuid: raced, existed: true };
    throw new D1Error(made.refusal("creating the database"), "platform");
  };

const batchWith =
  (client: D1Client): DatabaseStore["batch"] =>
  async (uuid, statements) => {
    const batch = statements.map(({ sql, params }) => ({ sql, params: params ?? [] }));
    const answer = await client(`/${uuid}/query`, { batch });
    if (answer.status >= FIRST_REFUSED_STATUS || !answer.success) {
      // 400 with an SQLite message: the SQL was refused; anything else is the platform.
      const kind = answer.status === BAD_REQUEST ? "sql" : "platform";
      throw new D1Error(answer.refusal("the query"), kind);
    }
    const results = queryResults.parse(answer.result);
    if (results.some((result) => result.success === false)) {
      throw new D1Error("Database statement failed", "sql");
    }
    return results.map((result) => result.results ?? []);
  };

const sizeWith =
  (client: D1Client): DatabaseStore["size"] =>
  async (uuid) => {
    const answer = await client(`/${uuid}`);
    const file = databaseFile.safeParse(answer.result);
    if (answer.status >= FIRST_REFUSED_STATUS || !answer.success || !file.success) {
      throw new D1Error(answer.refusal("the size request"), "platform");
    }
    return file.data.file_size;
  };

/** The store over Cloudflare's REST API. The caller supplies the authorized database_instances mappings for this operation. */
export function restStore(
  account: D1Account,
  owns: (uuid: string) => Promise<boolean> | boolean,
  deadline?: AbortSignal,
): DatabaseStore {
  const client = d1Client(account, deadline);
  const requireOwned = async (uuid: string): Promise<void> => {
    if (D1_UUID.test(uuid) && (await owns(uuid))) return;
    const message = "Refused: that D1 database is not a database created by this feature";
    throw new D1Error(message, "platform");
  };
  const runBatch = batchWith(client);
  const readSize = sizeWith(client);
  return protectStore({
    create: createWith(client),
    batch: async (uuid, statements) => {
      await requireOwned(uuid);
      return runBatch(uuid, statements);
    },
    size: async (uuid) => {
      await requireOwned(uuid);
      return readSize(uuid);
    },
  });
}

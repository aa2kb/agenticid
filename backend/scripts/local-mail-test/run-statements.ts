import { Client } from "pg";

/** Runs SQL statements in order on one connection and returns the rows of the last one. */
export async function runStatements(
  url: URL,
  statements: readonly string[],
): Promise<readonly unknown[]> {
  const client = new Client({ connectionString: url.href });
  await client.connect();
  try {
    let rows: readonly unknown[] = [];
    for (const statement of statements) {
      ({ rows } = await client.query<Record<string, unknown>>(statement));
    }
    return rows;
  } finally {
    await client.end();
  }
}

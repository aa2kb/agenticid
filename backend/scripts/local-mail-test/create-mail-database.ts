import { randomUUID } from "node:crypto";

import { listSetupStatements } from "./list-setup-statements.ts";
import { runStatements } from "./run-statements.ts";

/** Creates a database with a new name on the server. `drop` removes that database and no other. */
export async function createMailDatabase(
  server: URL,
): Promise<{ url: URL; seed: () => Promise<void>; drop: () => Promise<void> }> {
  const name = `mail_${randomUUID().replaceAll("-", "")}`;
  const url = new URL(server);
  url.pathname = `/${name}`;
  await runStatements(server, [`CREATE DATABASE ${name} TEMPLATE template0`]);
  return {
    url,
    seed: async () => {
      await runStatements(url, await listSetupStatements());
    },
    drop: async () => {
      await runStatements(server, [`DROP DATABASE ${name} WITH (FORCE)`]);
    },
  };
}

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { buildWorker } from "./build-worker.ts";
import { checkMails } from "./check-mails.ts";
import { countObjects } from "./count-objects.ts";
import { createMailDatabase } from "./create-mail-database.ts";
import { readServerUrl } from "./read-server-url.ts";
import { readStoredObject } from "./read-stored-object.ts";
import { runStatements } from "./run-statements.ts";
import { startWorker } from "./start-worker.ts";
import { waitUntilReady } from "./wait-until-ready.ts";

const DEFAULT_PORT = "8797";
const READY_RETRIES = 30;
/** Enough for the build: the email handler does not use Clerk. */
const PLACEHOLDER_KEY = `pk_test_${btoa("vitest.example.com$")}`;
const LIST_MESSAGES = "SELECT id, raw_key FROM messages";
const LIST_SNIPPETS = "SELECT snippet FROM messages WHERE subject = 'Html'";

/** An empty setting counts as not set. */
function fillIn(value: string | undefined, fallback: string): string {
  return value === undefined || value === "" ? fallback : value;
}

/** Creates a database with the migrations and the sample workspace. `cleanup` drops it. */
async function prepareDatabase(server: URL, cleanup: AsyncDisposableStack): Promise<URL> {
  const database = await createMailDatabase(server);
  cleanup.defer(database.drop);
  await database.seed();
  return database.url;
}

/** Builds the Worker, runs it with its own database and storage and checks the mail it receives. */
export async function runMailTest(
  settings: NodeJS.ProcessEnv,
  cleanup: AsyncDisposableStack,
): Promise<void> {
  const server = readServerUrl(settings.TEST_POSTGRES_URL);
  const port = fillIn(settings.PORT, DEFAULT_PORT);
  const key = fillIn(settings.VITE_CLERK_PUBLISHABLE_KEY, PLACEHOLDER_KEY);
  const env = { ...settings, HYPERDRIVE_ID: "1".repeat(32) };
  const state = await mkdtemp(path.join(tmpdir(), "local-mail-test-"));
  cleanup.defer(async () => rm(state, { recursive: true, force: true }));

  await buildWorker({ ...env, VITE_CLERK_PUBLISHABLE_KEY: key });
  const database = await prepareDatabase(server, cleanup);
  const workerEnv = {
    ...env,
    CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE: database.href,
  };
  cleanup.defer(startWorker({ state, port }, workerEnv));
  const origin = `http://127.0.0.1:${port}`;
  await waitUntilReady(`${origin}/__void/ready`, { retries: READY_RETRIES });

  await checkMails({
    origin,
    store: {
      listMessages: async () => runStatements(database, [LIST_MESSAGES]),
      readObject: async (objectKey) => readStoredObject(state, objectKey, workerEnv),
      countObjects: async () => countObjects(state),
    },
    listSnippets: async () => runStatements(database, [LIST_SNIPPETS]),
  });
}

import { searchIndexes } from "@schema";
import { eq } from "void/db";

import { db } from "@/server/database";

import { newId } from "../ids";
import { CONNECTED } from "./index-row";
import type { IndexRow, IndexSource } from "./index-row";
import { instanceId } from "./instance-id";
import { prepareLocalIndex } from "./prepare-local-index";
import { registeredIndex } from "./registered-index";

/** Until Cloudflare has read the source once, the built-in matcher answers for it. */
async function bridged(source: IndexSource, row: IndexRow): Promise<IndexRow> {
  if (row.status !== "ready") await prepareLocalIndex(source.specFor(row.instance));
  return row;
}

async function registerConnected(
  source: IndexSource,
  found: IndexRow | undefined,
  definition: Pick<IndexRow, "signature" | "spec" | "instance">,
): Promise<void> {
  const now = new Date();
  const next = {
    ...definition,
    status: "pending" as const,
    lastError: "",
    syncedAt: null,
    sweptAt: null,
    updatedAt: now,
  };
  if (found) {
    await db.update(searchIndexes).set(next).where(eq(searchIndexes.id, found.id));
    return;
  }
  const { workspaceId, kind, sourceId } = source;
  // Another request may have created it first.
  await db
    .insert(searchIndexes)
    .values({ id: newId("si"), workspaceId, kind, sourceId, createdAt: now, ...next })
    .onConflictDoNothing();
}

/**
 * A connected source : a request only writes the registry row (status `pending`) with
 * what the instance must read. It never calls Cloudflare, so an upload or a search neither waits for nor fails with the creation of an
 * instance; the job (sync.ts) creates it and marks it `ready` once Cloudflare's first sync job has completed. An index made any other
 * way gets a NEW instance, so an instance someone once uploaded documents to is never used. A changed table keeps its instance.
 */
export async function provisionConnected(
  source: IndexSource,
  found: IndexRow | undefined,
): Promise<IndexRow> {
  const signature = `${CONNECTED}${source.signature}`;
  const mine = found?.signature.startsWith(CONNECTED) ? found : undefined;
  const instance = mine?.instance ?? instanceId();
  const spec = JSON.stringify(source.specFor(instance));
  if (mine?.signature === signature && mine.spec === spec) return bridged(source, mine);
  await registerConnected(source, found, { signature, spec, instance });
  return bridged(source, await registeredIndex(source));
}

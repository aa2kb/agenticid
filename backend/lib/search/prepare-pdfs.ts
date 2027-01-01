/** Prepare private, immutable page ranges in the connected drive. Cloudflare alone reads and indexes them. */
import { bucketStore } from "../drive/current-store";
import { logFailure } from "../log-failure";
import { cleanUpPdf } from "./clean-up-pdf";
import { connectedFor } from "./connected-for";
import { inChunks } from "./in-chunks";
import { CONNECTED } from "./index-row";
import type { IndexRow } from "./index-row";
import { preparePdf } from "./prepare-pdf";

/** One query names at most this many drives. */
const BATCH = 80;

const isConnectedDrive = (row: IndexRow): boolean =>
  row.kind === "drive" && row.signature.startsWith(CONNECTED) && connectedFor(row.workspaceId);

/** One run: removes the parts of one deleted PDF and prepares at most one new PDF. */
export async function preparePdfs(rows: IndexRow[], now: Date): Promise<void> {
  const store = bucketStore();
  if (!store) return;
  await cleanUpPdf(store, now).catch(logFailure("Search PDF cleanup will retry", "error"));
  const driveIds = rows.filter((row) => isConnectedDrive(row)).map((row) => row.sourceId);
  for (const part of inChunks(driveIds, BATCH)) {
    if (await preparePdf(store, part, now)) break;
  }
}

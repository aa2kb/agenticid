import type { DriveRow, Who } from "./access";
import { findPrivateDrive } from "./find-private-drive";
import { insertDrive } from "./insert-drive";

const PRIVATE_NAME = "My Drive";

/** The agent's private drive; created (without its bucket) on first use. Two first calls at once end with one drive. */
export async function privateDrive(who: Who): Promise<DriveRow> {
  const existing = await findPrivateDrive(who);
  if (existing) return existing;
  try {
    const { drive } = await insertDrive(who, { kind: "private", name: PRIVATE_NAME });
    return drive;
  } catch (error) {
    const raced = await findPrivateDrive(who);
    if (raced) return raced;
    throw error;
  }
}

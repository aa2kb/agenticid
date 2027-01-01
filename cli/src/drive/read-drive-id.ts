import { notFound } from "../api/not-found";
import { request } from "../api/request";
import { readArgument } from "../flags/read-argument";
import type { Context } from "../types";

/** Reads the drive a command works on: its id (drv_…) or its exact name among the drives you can see. */
export async function readDriveId(context: Context): Promise<string> {
  const reference = readArgument(context, 0);
  if (reference.startsWith("drv_")) return reference;
  const { drives } = await request(context, "GET /v1/drives", {});
  const name = reference.toLowerCase();
  const [found, ...others] = drives.filter((drive) => drive.name.toLowerCase() === name);
  if (found && others.length === 0) return found.id;
  throw notFound(`No single drive named "${reference}" (use its id, which starts with drv_)`);
}

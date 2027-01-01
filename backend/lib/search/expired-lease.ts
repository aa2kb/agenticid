import { searchPdfs } from "@schema";
import { lt } from "void/db";
import type { SQL } from "void/db";

const LEASE_MS = 900_000;

/** A file whose preparation was last touched this long ago is nobody's work any more. */
export const expiredLease = (now: Date): SQL =>
  lt(searchPdfs.updatedAt, new Date(now.getTime() - LEASE_MS));

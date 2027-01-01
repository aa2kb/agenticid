import { createHash } from "node:crypto";

/** The SHA-256 of some bytes or text, in hexadecimal. */
export const hashFile = (content: string | Uint8Array): string =>
  createHash("sha256").update(content).digest("hex");

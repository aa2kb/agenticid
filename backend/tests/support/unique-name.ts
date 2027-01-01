import { randomUUID } from "node:crypto";

const LENGTH = 10;

/** A name nothing else in the test database has, made of `prefix` and lowercase letters and digits. */
export function uniqueName(prefix: string): string {
  return prefix + randomUUID().replaceAll("-", "").slice(0, LENGTH);
}

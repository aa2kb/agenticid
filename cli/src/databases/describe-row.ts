import type { DatabaseRow } from "@/lib/api/operations";

const WIDTH = 30;

/** Describes a row for a person: its version and its values. */
export function describeRow({ id, version, archivedAt, data }: DatabaseRow): string {
  const values = Object.entries(data).map(
    ([key, value]) => `${key.padEnd(WIDTH)}${String(value ?? "")}`,
  );
  const state = archivedAt === null ? "" : ", archived";
  return `${id}  (version ${version}${state})\n${values.join("\n")}\n`;
}

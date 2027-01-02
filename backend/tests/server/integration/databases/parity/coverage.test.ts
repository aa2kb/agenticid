import "./setup";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { apiDocument } from "@/server/api/api-document";

import { COVERED_OPERATIONS, SURFACE_METHODS } from "./covered-operations";
import { OPERATIONS } from "./operations/operations";
import { databasesSurfaces } from "./surfaces";

const METHODS: ReadonlySet<string> = new Set(["get", "post", "put", "patch", "delete"]);
const documentSchema = z.object({ paths: z.record(z.string(), z.record(z.string(), z.unknown())) });

/** The Databases operations the API describes, such as `GET /v1/databases`. */
function servedOperations(): string[] {
  const { paths } = documentSchema.parse(apiDocument());
  return Object.entries(paths)
    .filter(([path]) => /^\/v1\/databases(\/|$)/.test(path))
    .flatMap(([path, operations]) =>
      Object.keys(operations)
        .filter((method) => METHODS.has(method))
        .map((method) => `${method.toUpperCase()} ${path}`),
    );
}

describe("coverage", () => {
  it("every Databases operation of the API has a surface in both interfaces", () => {
    const covered = Object.keys(COVERED_OPERATIONS);
    const methods = Object.values(COVERED_OPERATIONS);
    expect(servedOperations().toSorted()).toEqual(covered.toSorted());
    expect(covered).toHaveLength(34);
    expect([...new Set(methods)].toSorted()).toEqual([...SURFACE_METHODS].toSorted());
    for (const surface of databasesSurfaces) {
      for (const method of methods) {
        expect(surface[method], `${surface.name}.${method}`).toBeTypeOf("function");
      }
    }
  });

  it("the role matrix drives every operation of the API", () => {
    const names = OPERATIONS.map(({ name }) => name);
    expect(new Set(names).size).toBe(names.length);
    // 34 operations: list and create have no database yet, and archive of the database has its own test.
    expect(names).toHaveLength(31);
  });
});

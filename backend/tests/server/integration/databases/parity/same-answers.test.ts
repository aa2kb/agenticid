import "./setup";
import { describe, expect, it } from "vitest";

import { apiDatabases } from "./api-surface";
import { cliDatabases } from "./cli-surface";
import { runScenario } from "./scenario/run-scenario";

/** Every kind of refusal the scenario must meet, so that both interfaces are compared on it. */
const REFUSALS = [
  "forbidden",
  "not_found",
  "invalid_request",
  "invalid_field",
  "invalid_field_key",
  "invalid_value",
  "invalid_filter",
  "invalid_cursor",
  "version_conflict",
  "row_archived",
  "last_owner",
  "name_taken",
  "field_needs_default",
];

/**
 * Every operation runs through the HTTP API and through the real CLI with identical inputs, each in its own fresh
 * workspace and in-memory store, and the two traces must be identical once ids, times and cursors are normalized.
 * Denied cases are part of the trace, so they must match too.
 */
describe("Databases: the API and the CLI give the same answers", () => {
  it("runs the whole scenario through both and compares every step", async () => {
    const byApi = await runScenario(apiDatabases);
    const byCli = await runScenario(cliDatabases);
    expect(byCli.map(({ step }) => step)).toEqual(byApi.map(({ step }) => step));
    for (const [i, row] of byApi.entries()) expect(byCli[i], row.step).toEqual(row);
    expect(byApi.filter(({ ok }) => ok).length).toBeGreaterThan(60);
    const codes = new Set(byApi.filter(({ ok }) => !ok).map(({ code }) => code));
    for (const code of REFUSALS) expect(codes.has(code), code).toBe(true);
  });
});

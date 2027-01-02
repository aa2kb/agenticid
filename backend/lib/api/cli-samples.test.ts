/**
 * API/CLI parity guard: every operation of the public API shows its command-line equivalent in the API reference
 * (`x-codeSamples`), or is named in PARITY_GAPS. Adding an operation without a CLI sample fails here.
 */
import { describe, expect, it, vi } from "vitest";

import { apiDocument } from "@/server/api/api-document";
import { CLI_SAMPLES, PARITY_GAPS } from "@/server/api/cli-samples";
import { operationKeys } from "@/server/api/operation-keys";

import { commands } from "../../../cli/src/commands";
import { GLOBAL_FLAGS } from "../../../cli/src/flags/global-flags";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

const doc = apiDocument() as unknown as {
  paths: Record<
    string,
    Record<string, { "x-codeSamples"?: { lang: string; label: string; source: string }[] }>
  >;
};
const operations = operationKeys(doc).filter((key) => key.includes(" /v1/"));

/** Splits a command line into words, keeping quoted text together. */
const words = (line: string): string[] =>
  [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]!);

/** The longest command path the words start with. */
const commandOf = (given: string[]): (typeof commands)[number] | undefined =>
  commands
    .filter((c) => c.path.every((part, i) => given[i] === part))
    .toSorted((a, b) => b.path.length - a.path.length)[0];

describe("coverage of the CLI samples", () => {
  it("covers the whole public API", () => {
    expect(operations.length).toBeGreaterThan(30);
  });

  it("gives every operation a CLI sample, unless it is a named parity gap", () => {
    const missing = operations.filter((key) => !(key in CLI_SAMPLES) && !(key in PARITY_GAPS));
    expect(
      missing,
      "add the command to cli/src/commands.ts and a sample to backend/lib/api/cli-samples.ts (or name a gap)",
    ).toEqual([]);
  });

  it("keeps the gap list and the samples honest", () => {
    for (const key of Object.keys(CLI_SAMPLES)) {
      expect(operations, `sample for unknown operation ${key}`).toContain(key);
    }
    for (const key of Object.keys(PARITY_GAPS)) {
      expect(operations, `gap for unknown operation ${key}: remove it`).toContain(key);
      expect(key in CLI_SAMPLES, `${key} has a sample: remove it from PARITY_GAPS`).toBe(false);
    }
  });
});

describe("the lines of the CLI samples", () => {
  it("maps every sample to a real command and real flags", () => {
    for (const [key, lines] of Object.entries(CLI_SAMPLES)) {
      expect(lines.length, key).toBeGreaterThan(0);
      for (const line of lines) {
        const [bin, ...rest] = words(line);
        expect(bin, `${key}: ${line}`).toBe("agenticid");
        const command = commandOf(rest);
        expect(command, `${key}: no command for "${line}"`).toBeDefined();
        const known = new Set([...command!.flags, ...GLOBAL_FLAGS].map((f) => f.name));
        for (const word of rest.slice(command!.path.length).filter((w) => w.startsWith("--"))) {
          expect(
            known.has(word.slice(2)),
            `${key}: unknown flag ${word} for "${command!.path.join(" ")}"`,
          ).toBe(true);
        }
      }
    }
  });

  it("puts the CLI sample into the served OpenAPI document", () => {
    const me = doc.paths["/v1/me"]?.get;
    expect(me?.["x-codeSamples"]).toEqual([
      { lang: "Shell", label: "AgenticID CLI", source: "agenticid whoami" },
    ]);
    for (const key of operations) {
      const [method, path] = key.split(" ") as [string, string];
      const samples = doc.paths[path]?.[method.toLowerCase()]?.["x-codeSamples"];
      if (key in CLI_SAMPLES) {
        expect(samples?.[0]?.source, key).toBe(
          CLI_SAMPLES[key as keyof typeof CLI_SAMPLES]?.join("\n"),
        );
      } else expect(samples, `${key} has no command, so no sample`).toBeUndefined();
    }
  });
});

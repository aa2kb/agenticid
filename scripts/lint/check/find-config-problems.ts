import { join } from "node:path";

import { isRecord } from "./is-record.ts";
import { listRecords } from "./list-records.ts";
import type { Problem } from "./problem.ts";
import { readJsonFile } from "./read-json-file.ts";
import type { Repository } from "./repository.ts";

const configFile = ".oxlintrc.json";
const allowedKeys: ReadonlySet<string> = new Set([
  "$schema",
  "extends",
  "ignorePatterns",
  "options",
  "overrides",
]);
const sharedRules = /(?:^|\/)lint\/rules\.jsonc$/u;
const ownRule = /^(?:import\/|typescript\/)?no-restricted-/u;

type Config = Readonly<Record<string, unknown>>;

function listUnknownKeys(config: Config): readonly string[] {
  return Object.keys(config)
    .filter((key) => !allowedKeys.has(key))
    .map((key) => `Remove "${key}". The shared rules decide this.`);
}

function listChangedRules(config: Config): readonly string[] {
  return listRecords(config.overrides)
    .flatMap(({ rules }) => (isRecord(rules) ? Object.keys(rules) : []))
    .filter((rule) => !ownRule.test(rule))
    .map((rule) => `Remove "${rule}". A repository can only add rules that restrict names.`);
}

function listMissingSettings({ extends: shared, options }: Config): readonly string[] {
  const usesSharedRules =
    Array.isArray(shared) && shared.length === 1 && sharedRules.test(String(shared[0]));
  const isStrict =
    isRecord(options) &&
    options.typeAware === true &&
    options.reportUnusedDisableDirectives === "error";
  return [
    ...(usesSharedRules ? [] : ['Set "extends" to the shared rules.jsonc and nothing else.']),
    ...(isStrict
      ? []
      : ['Set "typeAware" to true and "reportUnusedDisableDirectives" to "error".']),
  ];
}

/** Checks that the lint config of a repository uses the shared rules and changes none of them. */
export function findConfigProblems({ root }: Repository): readonly Problem[] {
  const config = readJsonFile(join(root, configFile));
  if (!isRecord(config)) throw new Error(`${root} has no ${configFile}`);
  return [
    ...listMissingSettings(config),
    ...listUnknownKeys(config),
    ...listChangedRules(config),
  ].map((message) => ({ file: configFile, line: 1, message, rule: "settings", weight: 1 }));
}

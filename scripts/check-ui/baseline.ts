/**
 * Shrinking baseline: lets an existing project adopt `check:ui` before its UI is migrated. New projects have no
 * baseline file and never need one.
 *
 * `ui-baseline.json` counts the known findings per file and message: { "findings": { "<file>\t<message>": count } }.
 * - Findings beyond the counted ones fail (new code is held to the full rule).
 * - Counts above what the check finds fail too: fixing a finding means shrinking the baseline in the same change
 *   (`pnpm run check:ui --shrink-baseline`). Shrinking never adds or raises a count.
 * - `--init-baseline` writes the first file and refuses when one exists.
 * - The CLI compares the file with the base branch and fails when it grew (see cli.ts).
 * - components.json and ui-registry.json findings are never baselined: sources and provenance are fixed first.
 */
import type { Violation } from "./rules.ts";

export const BASELINE_FILE = "ui-baseline.json";
export type Baseline = { note?: string; findings: Record<string, number> };

const NEVER_BASELINED = new Set(["components.json", "ui-registry.json"]);
export const findingKey = (v: Violation) => `${v.file}\t${v.message}`;
export const canBaseline = (v: Violation) => !NEVER_BASELINED.has(v.file);

function countByKey(violations: Violation[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const v of violations) counts.set(findingKey(v), (counts.get(findingKey(v)) ?? 0) + 1);
  return counts;
}

export type Stale = { key: string; allowed: number; found: number };
export type Comparison = { failing: Violation[]; stale: Stale[]; known: number };

/** Splits the findings into failing ones and the ones the baseline still allows, and lists counts that can shrink. */
export function compareWithBaseline(violations: Violation[], baseline: Baseline): Comparison {
  const counts = countByKey(violations);
  const failing = violations.filter((v) => !canBaseline(v) || (counts.get(findingKey(v)) ?? 0) > (baseline.findings[findingKey(v)] ?? 0));
  const stale = Object.entries(baseline.findings)
    .filter(([key, allowed]) => (counts.get(key) ?? 0) < allowed)
    .map(([key, allowed]) => ({ key, allowed, found: counts.get(key) ?? 0 }));
  return { failing, stale, known: violations.length - failing.length };
}

export function initialBaseline(violations: Violation[]): Baseline {
  const findings = Object.fromEntries([...countByKey(violations.filter(canBaseline))].sort(([a], [b]) => a.localeCompare(b)));
  return { note: "Known check:ui findings. Shrink only: pnpm run check:ui --shrink-baseline (kit README, \"Adopting check:ui\").", findings };
}

/** Lowers each count to what the check finds now and drops fixed entries. Never adds or raises one. */
export function shrinkBaseline(baseline: Baseline, violations: Violation[]): Baseline {
  const counts = countByKey(violations);
  const findings: Record<string, number> = {};
  for (const [key, allowed] of Object.entries(baseline.findings)) {
    const now = Math.min(allowed, counts.get(key) ?? 0);
    if (now > 0) findings[key] = now;
  }
  return { ...baseline, findings };
}

/** Entries of `current` that are new or higher than in `base` (the base branch's file). */
export function growth(base: Baseline, current: Baseline): Stale[] {
  return Object.entries(current.findings)
    .filter(([key, n]) => n > (base.findings[key] ?? 0))
    .map(([key, n]) => ({ key, allowed: base.findings[key] ?? 0, found: n }));
}

export const total = (b: Baseline) => Object.values(b.findings).reduce((sum, n) => sum + n, 0);

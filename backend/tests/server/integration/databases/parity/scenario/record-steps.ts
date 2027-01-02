import { expect } from "vitest";

import { normalizeTrace } from "./normalize-trace";
import type { RunStep, Step } from "./stage";

/** A runner that adds every step to `trace`, normalized for the workspace with this suffix. */
export function recordSteps(suffix: string, trace: Step[]): RunStep {
  const normalize = normalizeTrace(suffix);
  return async (step, pending, code = null) => {
    const outcome = await pending;
    trace.push({ step, ...normalize(outcome) });
    const data = outcome.ok ? undefined : outcome.data;
    expect({ step, code: outcome.code, data }).toEqual({ step, code, data });
    return outcome;
  };
}

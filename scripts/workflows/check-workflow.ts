import { findRunnerProblem } from "./find-runner-problem.ts";
import { MAX_MINUTES } from "./max-minutes.ts";
import { readJobs } from "./read-jobs.ts";
import type { Job } from "./read-jobs.ts";

/** What is wrong with one job, and the line to repair. */
export type Problem = { job: string; line: number; message: string };

function isAllowedLimit(value: string): boolean {
  const minutes = Number(value);
  return /^\d+(\.\d+)?$/u.test(value) && minutes > 0 && minutes <= MAX_MINUTES;
}

function checkTimeout({ name, line, properties }: Job): readonly Problem[] {
  const timeout = properties.get("timeout-minutes");
  if (!timeout) return [{ job: name, line, message: `add \`timeout-minutes: ${MAX_MINUTES}\`` }];
  if (isAllowedLimit(timeout.value)) return [];
  const message = `timeout-minutes is "${timeout.value}": use a number from 1 to ${MAX_MINUTES} (a hard maximum; make a slower job faster)`;
  return [{ job: name, line: timeout.line, message }];
}

function checkJob(job: Job): readonly Problem[] {
  const runner = job.properties.get("runs-on");
  if (!runner) return []; // a reusable-workflow caller; the called file is checked on its own
  const message = findRunnerProblem(runner.value);
  const found = message === undefined ? [] : [{ job: job.name, line: runner.line, message }];
  return [...found, ...checkTimeout(job)];
}

/** Checks one workflow file's text. Line numbers start at 1. */
export function checkWorkflow(text: string): readonly Problem[] {
  return readJobs(text).flatMap((job) => checkJob(job));
}

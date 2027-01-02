/**
 * Checks every GitHub Actions job that runs on a runner (`runs-on`):
 * - It sets `timeout-minutes` from 1 to 5. GitHub's default is 6 hours, so a stuck job would burn runner minutes for
 *   hours. 5 is a hard maximum with no exceptions: a job that needs longer is made faster (split into parallel jobs,
 *   cache, run only what a change affects).
 * - It runs on a GitHub-hosted runner: `ubuntu-latest` for Linux, or a `windows-*` or `macos-*` image. Every
 *   AgenticID repo, public and private, uses GitHub-hosted runners only, so a third-party or self-hosted label
 *   (`sengi-*`, `self-hosted`, anything else) fails, and so does a label hidden in an expression.
 * A job that calls a reusable workflow (`uses:`) cannot set a timeout or runner; the called workflow sets them on its
 * own jobs, and this check reads those files too.
 *
 * Run locally: `node scripts/check-workflows.ts [repo-root ...]`. Without a folder it checks the current one, which is
 * the public source and may hold no workflows at all.
 * The private AgenticID repos run this same file from their checkout of this repo.
 */
import { checkFolder } from "./workflows/check-folder.ts";
import type { FolderReport } from "./workflows/check-folder.ts";
import { MAX_MINUTES } from "./workflows/max-minutes.ts";

function reportProblems({ problems }: FolderReport): void {
  for (const { file, line, job, message } of problems) {
    console.error(`${file}:${line} job "${job}": ${message}`);
  }
}

/** The public source holds no workflows. */
function passesPublicTree(): boolean {
  const report = checkFolder(".");
  reportProblems(report);
  const isEmpty = report.files === 0;
  if (isEmpty) console.log("No public workflow files");
  else console.error("The source repository must not contain Actions workflows");
  return isEmpty;
}

/** A named repo has workflows, and every job in them keeps the rules. */
function passesRepo(root: string): boolean {
  const report = checkFolder(root);
  reportProblems(report);
  if (report.files === 0) console.error(`check-workflows: ${root}: no workflow files found`);
  if (report.files === 0 || report.problems.length > 0) return false;
  console.log(
    `check-workflows: ${root}: ${report.files} workflow files, every job stops within ${MAX_MINUTES} minutes on a GitHub-hosted runner`,
  );
  return true;
}

/** Checks every named repo, also after one failed. */
function passesRepos(roots: readonly string[]): boolean {
  const results = roots.map((root) => passesRepo(root));
  if (results.every(Boolean)) return true;
  console.error(
    `Every job with runs-on sets timeout-minutes of at most ${MAX_MINUTES} and a GitHub-hosted runner (see scripts/check-workflows.ts).`,
  );
  return false;
}

function passesArguments(roots: readonly string[]): boolean {
  const flag = roots.find((argument) => argument.startsWith("-"));
  if (flag === undefined) return roots.length === 0 ? passesPublicTree() : passesRepos(roots);
  console.error(
    `check-workflows: unknown option ${flag}; usage: node scripts/check-workflows.ts [repo-root ...]`,
  );
  return false;
}

process.exitCode = passesArguments(process.argv.slice(2)) ? 0 : 1;

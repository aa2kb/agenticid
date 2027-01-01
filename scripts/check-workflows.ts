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
 * Run locally: `node scripts/check-workflows.ts [repo-root ...]` (default: the current directory).
 * The private AgenticID repos run this same file from their checkout of this repo.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const MAX_MINUTES = 5;
/** GitHub-hosted runner images. */
export const HOSTED_LABEL = /^(ubuntu|windows|macos)-[\w.-]+$/;

export interface Problem {
  job: string;
  line: number;
  message: string;
}

const indentOf = (line: string) => line.length - line.trimStart().length;
const isBlank = (line: string) => line.trim() === "" || line.trim().startsWith("#");

/** Labels in a `runs-on` value: a single label, a flow list or a quoted label. */
function runnerLabels(value: string): string[] {
  return value
    .replaceAll(/^\[|\]$/g, "")
    .split(",")
    .map((label) => label.trim().replaceAll(/^["']|["']$/g, ""))
    .filter(Boolean);
}

function runnerProblem(value: string): string | undefined {
  const labels = runnerLabels(value);
  const other = labels.length === 0 ? "" : labels.find((label) => !HOSTED_LABEL.test(label));
  if (other === undefined) return undefined;
  return `runs-on is "${other || value}": every job runs on a GitHub-hosted runner (\`ubuntu-latest\` for Linux), never a third-party or self-hosted one`;
}

/** Checks one workflow file's text. Line numbers are 1-based. */
export function checkWorkflow(text: string): Problem[] {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => /^jobs:\s*(#.*)?$/.test(line));
  if (start === -1) return [];

  // The jobs map ends at the next top-level key.
  let end = lines.length;
  for (const [i, line] of lines.entries()) {
    if (i > start && !isBlank(line) && indentOf(line) === 0) {
      end = i;
      break;
    }
  }
  const body = lines.slice(start + 1, end).map((text, i) => ({ text, number: start + 2 + i }));
  const first = body.find((line) => !isBlank(line.text));
  if (!first) return [];
  const jobIndent = indentOf(first.text);

  const problems: Problem[] = [];
  const headers = body.filter((line) => !isBlank(line.text) && indentOf(line.text) === jobIndent);
  for (const [n, header] of headers.entries()) {
    const job = header.text
      .trim()
      .replace(/:.*$/, "")
      .replaceAll(/^["']|["']$/g, "");
    const next = headers[n + 1]?.number ?? end + 1;
    const inner = body.filter(
      (line) => line.number > header.number && line.number < next && !isBlank(line.text),
    );
    if (inner.length === 0) continue;
    const propIndent = Math.min(...inner.map((line) => indentOf(line.text)));
    const props = new Map<string, { value: string; number: number }>();
    for (const line of inner.filter((line) => indentOf(line.text) === propIndent)) {
      const match = /^([\w-]+):\s*(.*)$/.exec(line.text.trim());
      if (!match) continue;
      const [, key = "", rest = ""] = match;
      props.set(key, { value: rest.replace(/(^|\s)#.*$/, "").trim(), number: line.number });
    }

    const runsOn = props.get("runs-on");
    if (!runsOn) continue; // a reusable-workflow caller; the called file is checked on its own
    const runner = runnerProblem(runsOn.value);
    if (runner) problems.push({ job, line: runsOn.number, message: runner });

    const timeout = props.get("timeout-minutes");
    if (!timeout) {
      problems.push({
        job,
        line: header.number,
        message: `add \`timeout-minutes: ${MAX_MINUTES}\``,
      });
      continue;
    }
    const minutes = Number(timeout.value);
    if (!/^\d+(\.\d+)?$/.test(timeout.value) || minutes <= 0 || minutes > MAX_MINUTES) {
      problems.push({
        job,
        line: timeout.number,
        message: `timeout-minutes is "${timeout.value}": use a number from 1 to ${MAX_MINUTES} (a hard maximum; make a slower job faster)`,
      });
    }
  }
  return problems;
}

/** Checks every workflow file under `<root>/.github/workflows`. */
export function checkRepo(root: string): {
  files: number;
  problems: (Problem & { file: string })[];
} {
  const dir = join(root, ".github", "workflows");
  let names: string[];
  try {
    names = readdirSync(dir)
      .filter((name) => /\.ya?ml$/.test(name))
      .sort();
  } catch {
    return { files: 0, problems: [] };
  }
  const problems = names.flatMap((name) =>
    checkWorkflow(readFileSync(join(dir, name), "utf8")).map((problem) => ({
      ...problem,
      file: join(dir, name),
    })),
  );
  return { files: names.length, problems };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const roots = process.argv.slice(2);
  const publicTree = roots.length === 0;
  const flag = roots.find((arg) => arg.startsWith("-"));
  if (flag) {
    console.error(
      `check-workflows: unknown option ${flag}; usage: node scripts/check-workflows.ts [repo-root ...]`,
    );
    process.exit(1);
  }
  let failed = false;
  for (const root of roots.length > 0 ? roots : ["."]) {
    const { files, problems } = checkRepo(root);
    for (const problem of problems) {
      console.error(`${problem.file}:${problem.line} job "${problem.job}": ${problem.message}`);
    }
    if (publicTree) {
      if (files !== 0) {
        console.error("The source repository must not contain Actions workflows");
        process.exit(1);
      }
      console.log("No public workflow files");
      continue;
    }
    if (files === 0) console.error(`check-workflows: ${root}: no workflow files found`);
    if (problems.length > 0 || files === 0) failed = true;
    else {
      console.log(
        `check-workflows: ${root}: ${files} workflow files, every job stops within ${MAX_MINUTES} minutes on a GitHub-hosted runner`,
      );
    }
  }
  if (failed) {
    console.error(
      `Every job with runs-on sets timeout-minutes of at most ${MAX_MINUTES} and a GitHub-hosted runner (see scripts/check-workflows.ts).`,
    );
    process.exit(1);
  }
}

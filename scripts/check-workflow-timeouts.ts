/**
 * Fails when a GitHub Actions job that runs on a runner (`runs-on`) has no `timeout-minutes`, or sets more than
 * 5. GitHub's default is 6 hours, so a stuck job would burn runner minutes for hours. 5 is a hard maximum with no
 * exceptions: a job that needs longer is made faster (split into parallel jobs, cache, run only what a change
 * affects). A job that calls a reusable workflow (`uses:`) cannot set a timeout; the called workflow sets it on its
 * own jobs, and this check reads those files too.
 *
 * Run by CI: `node scripts/check-workflow-timeouts.ts [repo-root ...]` (default: the current directory).
 * The private AgenticID repos run this same file from their checkout of this repo.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const MAX_MINUTES = 5;

export interface Problem {
  job: string;
  line: number;
  message: string;
}

const indentOf = (line: string) => line.length - line.trimStart().length;
const isBlank = (line: string) => line.trim() === "" || line.trim().startsWith("#");

/** Checks one workflow file's text. Line numbers are 1-based. */
export function checkWorkflow(text: string): Problem[] {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => /^jobs:\s*(#.*)?$/.test(line));
  if (start === -1) return [];

  // The jobs map ends at the next top-level key.
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (!isBlank(lines[i]) && indentOf(lines[i]) === 0) {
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
    const job = header.text.trim().replace(/:.*$/, "").replace(/^["']|["']$/g, "");
    const next = headers[n + 1]?.number ?? end + 1;
    const inner = body.filter((line) => line.number > header.number && line.number < next && !isBlank(line.text));
    if (inner.length === 0) continue;
    const propIndent = Math.min(...inner.map((line) => indentOf(line.text)));
    const props = new Map<string, { value: string; number: number }>();
    for (const line of inner.filter((line) => indentOf(line.text) === propIndent)) {
      const match = /^([\w-]+):\s*(.*)$/.exec(line.text.trim());
      if (!match) continue;
      const [, key, rest] = match;
      props.set(key, { value: rest.replace(/(^|\s)#.*$/, "").trim(), number: line.number });
    }

    if (!props.has("runs-on")) continue; // a reusable-workflow caller; the called file is checked on its own
    const timeout = props.get("timeout-minutes");
    if (!timeout) {
      problems.push({ job, line: header.number, message: `add \`timeout-minutes: ${MAX_MINUTES}\`` });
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
export function checkRepo(root: string): { files: number; problems: (Problem & { file: string })[] } {
  const dir = join(root, ".github", "workflows");
  let names: string[];
  try {
    names = readdirSync(dir).filter((name) => /\.ya?ml$/.test(name)).sort();
  } catch {
    return { files: 0, problems: [] };
  }
  const problems = names.flatMap((name) =>
    checkWorkflow(readFileSync(join(dir, name), "utf8")).map((problem) => ({ ...problem, file: join(dir, name) })),
  );
  return { files: names.length, problems };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const roots = process.argv.slice(2);
  let failed = false;
  for (const root of roots.length > 0 ? roots : ["."]) {
    const { files, problems } = checkRepo(root);
    for (const problem of problems) console.error(`${problem.file}:${problem.line} job "${problem.job}": ${problem.message}`);
    if (files === 0) console.error(`check-workflow-timeouts: ${root}: no workflow files found`);
    if (problems.length > 0 || files === 0) failed = true;
    else console.log(`check-workflow-timeouts: ${root}: ${files} workflow files, every job stops within ${MAX_MINUTES} minutes`);
  }
  if (failed) {
    console.error(`Every job with runs-on sets timeout-minutes of at most ${MAX_MINUTES} (see scripts/check-workflow-timeouts.ts).`);
    process.exit(1);
  }
}

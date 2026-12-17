// Fails when the UI has anything but installed, unedited ReUI and React Bits items composed by our code.
// Run: pnpm run check:ui (also part of lint, build, the pre-commit hook and scripts/check-ui.sh). Rules: ./rules.ts.
// Existing projects adopting the rule: --init-baseline once, then --shrink-baseline as findings are fixed (./baseline.ts).
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { BASELINE_FILE, compareWithBaseline, growth, initialBaseline, shrinkBaseline, total, type Baseline } from "./baseline.ts";
import { checkUi, SOURCE_DIRS, type Registry, type Violation } from "./rules.ts";

const root = join(import.meta.dirname, "..", "..");

export function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
}

/** path (relative to the project) → content, for every file in pages/ and src/. */
export function sourceFiles(): Map<string, string> {
  const paths = SOURCE_DIRS.flatMap((dir) => walk(join(root, dir)));
  return new Map(paths.map((p) => [relative(root, p), readFileSync(p, "utf8")]));
}

export function readComponentsJson(): string | undefined {
  const path = join(root, "components.json");
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

export function readRegistry(): Registry {
  return JSON.parse(readFileSync(join(root, "ui-registry.json"), "utf8")) as Registry;
}

const baselinePath = join(root, BASELINE_FILE);
const readBaseline = (): Baseline | undefined =>
  existsSync(baselinePath) ? (JSON.parse(readFileSync(baselinePath, "utf8")) as Baseline) : undefined;
const writeBaseline = (b: Baseline) => writeFileSync(baselinePath, `${JSON.stringify(b, null, 2)}\n`);

/** The base branch's baseline: UI_BASELINE_BASE, else origin/<GITHUB_BASE_REF> in a pull request, else origin/main. */
function baseBaseline(): { ref: string; baseline?: Baseline; available: boolean } {
  const ref = process.env.UI_BASELINE_BASE || (process.env.GITHUB_BASE_REF ? `origin/${process.env.GITHUB_BASE_REF}` : "origin/main");
  const git = (args: string[]) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  try {
    git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]);
  } catch {
    return { ref, available: false };
  }
  try {
    return { ref, available: true, baseline: JSON.parse(git(["show", `${ref}:${BASELINE_FILE}`])) as Baseline };
  } catch {
    return { ref, available: true }; // no baseline on the base branch yet (the change that adds it)
  }
}

const print = (vs: Violation[]) => vs.forEach((v) => console.error(`${v.file}:${v.line}  ${v.message}`));
const RULE = 'Only installed, unedited ReUI and React Bits items (AGENTS.md "UI").';

if (import.meta.main) {
  const violations = checkUi(sourceFiles(), readRegistry(), readComponentsJson());
  const args = process.argv.slice(2);
  const baseline = readBaseline();

  if (args.includes("--init-baseline")) {
    if (baseline) {
      console.error(`${BASELINE_FILE} exists. It only shrinks: pnpm run check:ui --shrink-baseline`);
      process.exit(1);
    }
    const created = initialBaseline(violations);
    writeBaseline(created);
    console.log(`Wrote ${BASELINE_FILE}: ${total(created)} known finding(s). Commit it in the change that turns the check on.`);
    process.exit(0);
  }
  if (args.includes("--shrink-baseline")) {
    if (!baseline) {
      console.error(`No ${BASELINE_FILE} to shrink.`);
      process.exit(1);
    }
    const shrunk = shrinkBaseline(baseline, violations);
    writeBaseline(shrunk);
    console.log(`${BASELINE_FILE}: ${total(baseline)} → ${total(shrunk)} known finding(s).`);
    process.exit(0);
  }

  if (!baseline) {
    print(violations);
    if (violations.length) {
      console.error(`\n${violations.length} UI rule violation(s). ${RULE}`);
      process.exit(1);
    }
    console.log("ok   UI check: installed ReUI and React Bits items only");
    process.exit(0);
  }

  const { failing, stale, known } = compareWithBaseline(violations, baseline);
  const base = baseBaseline();
  const grew = base.baseline ? growth(base.baseline, baseline) : [];
  print(failing);
  for (const s of stale) console.error(`${s.key.replace("\t", "  ")}  (baseline ${s.allowed}, found ${s.found})`);
  for (const g of grew) console.error(`${g.key.replace("\t", "  ")}  (${base.ref} allows ${g.allowed}, ${BASELINE_FILE} says ${g.found})`);
  if (failing.length) console.error(`\n${failing.length} new UI rule violation(s) beyond ${BASELINE_FILE}. ${RULE}`);
  if (stale.length) console.error(`\n${stale.length} baseline entries can shrink: pnpm run check:ui --shrink-baseline, then commit ${BASELINE_FILE}.`);
  if (grew.length) console.error(`\n${BASELINE_FILE} grew against ${base.ref}. It only shrinks; fix the findings instead.`);
  if (!base.available) console.error(`note: ${BASELINE_FILE} growth not checked (${base.ref} is not available; fetch it).`);
  if (failing.length || stale.length || grew.length) process.exit(1);
  console.log(`ok   UI check: no new findings (${known} known in ${BASELINE_FILE}, shrink it as screens migrate)`);
}

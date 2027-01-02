import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";

type Run = { code: number | null; out: string; err: string };

const program = join(import.meta.dirname, "check-workflows.ts");
const good = "jobs:\n  a:\n    runs-on: ubuntu-latest\n    timeout-minutes: 5\n";
const slow = "jobs:\n  a:\n    runs-on: ubuntu-latest\n    timeout-minutes: 6\n";
const rule =
  "Every job with runs-on sets timeout-minutes of at most 5 and a GitHub-hosted runner (see scripts/check-workflows.ts).\n";

await describe("check-workflows", async () => {
  const folder = mkdtempSync(join(tmpdir(), "check-workflows-"));
  after(() => rmSync(folder, { recursive: true }));

  function createRepo(name: string, files: Readonly<Record<string, string>>): void {
    const workflows = join(folder, name, ".github/workflows");
    mkdirSync(workflows, { recursive: true });
    for (const [file, text] of Object.entries(files)) writeFileSync(join(workflows, file), text);
  }

  function runCheck(cwd: string, ...args: readonly string[]): Run {
    const options = { cwd: join(folder, cwd), encoding: "utf8" } as const;
    const { status, stdout, stderr } = spawnSync(process.execPath, [program, ...args], options);
    return { code: status, out: stdout, err: stderr };
  }

  createRepo("empty", { "notes.txt": slow });
  createRepo("good", { "a.yml": good, "b.yaml": good });
  createRepo("slow", { "a.yml": slow });

  await it("passes the public source only without workflows", () => {
    assert.deepEqual(runCheck("empty"), { code: 0, out: "No public workflow files\n", err: "" });
    assert.deepEqual(runCheck("good"), {
      code: 1,
      out: "",
      err: "The source repository must not contain Actions workflows\n",
    });
    assert.match(runCheck("slow").err, /job "a": timeout-minutes is "6"[\s\S]*must not contain/u);
  });

  await it("passes a named repo whose jobs all keep the rules", () => {
    const text = "2 workflow files, every job stops within 5 minutes on a GitHub-hosted runner\n";
    const expected = { code: 0, out: `check-workflows: good: ${text}`, err: "" };
    assert.deepEqual(runCheck(".", "good"), expected);
  });

  await it("fails a named repo with a problem, and still checks the next one", () => {
    const { code, out, err } = runCheck(".", "slow", "good");
    assert.equal(code, 1);
    assert.match(out, /^check-workflows: good: 2 workflow files/u);
    assert.match(err, /^slow\/\.github\/workflows\/a\.yml:4 job "a": timeout-minutes is "6"/u);
    assert.ok(err.endsWith(rule));
  });

  await it("fails a named repo without workflow files", () => {
    const err = `check-workflows: empty: no workflow files found\n${rule}`;
    assert.deepEqual(runCheck(".", "empty"), { code: 1, out: "", err });
  });

  await it("fails an unknown option before it checks anything", () => {
    const err =
      "check-workflows: unknown option --fix; usage: node scripts/check-workflows.ts [repo-root ...]\n";
    assert.deepEqual(runCheck(".", "good", "--fix"), { code: 1, out: "", err });
  });
});

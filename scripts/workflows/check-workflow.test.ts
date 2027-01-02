import assert from "node:assert/strict";
import { test } from "node:test";

import { checkFolder } from "./check-folder.ts";
import { checkWorkflow } from "./check-workflow.ts";

const workflow = (jobs: string): string =>
  `name: CI\non: push\npermissions:\n  contents: read\njobs:\n${jobs}\n`;

test("passes jobs that set the timeout and skips reusable-workflow callers", () => {
  const text = workflow(`  build:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - run: |
          echo "timeout-minutes: not a job key"
  verify:
    needs: build
    uses: ./.github/workflows/ci.yml
    secrets:
      KEY: \${{ secrets.KEY }}`);
  assert.deepEqual(checkWorkflow(text), []);
});

test("fails a job without timeout-minutes, even when a step mentions it", () => {
  const text = workflow(`  first:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps: []
  # a comment between jobs
  second:
    if: github.repository == 'x/y'
    runs-on: ubuntu-latest
    steps:
      - run: echo ok
        timeout-minutes: 5`);
  const places = checkWorkflow(text).map(({ job, line }) => ({ job, line }));
  assert.deepEqual(places, [{ job: "second", line: 11 }]);
});

test("fails a limit above 5 or a value that is not a number, with no exceptions", () => {
  const job = (value: string): string =>
    workflow(`  e2e:
    runs-on: ubuntu-latest
    timeout-minutes: ${value}
    steps: []`);
  assert.deepEqual(checkWorkflow(job("5")), []);
  assert.deepEqual(checkWorkflow(job("3 # quick")), []);
  for (const value of ["6", "20 # needs longer", "0", `\${{ inputs.minutes }}`]) {
    assert.equal(checkWorkflow(job(value)).length, 1, value);
    assert.match(checkWorkflow(job(value))[0]?.message ?? "", /from 1 to 5/);
  }
});

test("stops at the next top-level key and ignores files without jobs", () => {
  assert.deepEqual(checkWorkflow("name: x\non: push\n"), []);
  const text = `jobs:\n  a:\n    runs-on: ubuntu-latest\n    timeout-minutes: 5\nenv:\n  b: 1\n`;
  assert.deepEqual(checkWorkflow(text), []);
});

test("every job runs on a GitHub-hosted runner; Sengi, self-hosted and other labels fail", () => {
  const job = (runner: string): string =>
    workflow(`  build:
    runs-on: ${runner}
    timeout-minutes: 5
    steps: []`);
  for (const runner of [
    "ubuntu-latest",
    "ubuntu-24.04",
    "'ubuntu-22.04'",
    "[ubuntu-latest]",
    "macos-latest",
    "windows-latest # Windows build",
  ]) {
    assert.deepEqual(checkWorkflow(job(runner)), [], runner);
  }
  for (const runner of [
    "sengi-premium-2-ubuntu-2404",
    "sengi-premium-4-ubuntu-2404 # heavy build",
    "self-hosted",
    "[self-hosted, linux]",
    "[ubuntu-latest, sengi-premium-2-ubuntu-2404]",
    "buildjet-4vcpu-ubuntu-2204",
    `\${{ matrix.runner }}`,
    "",
  ]) {
    const problems = checkWorkflow(job(runner));
    assert.equal(problems.length, 1, runner);
    assert.match(problems[0]?.message ?? "", /GitHub-hosted runner/, runner);
  }
});

test("the public tree has no workflows", () => {
  const { files, problems } = checkFolder(new URL("../..", import.meta.url).pathname);
  assert.equal(files, 0);
  assert.deepEqual(problems, []);
});

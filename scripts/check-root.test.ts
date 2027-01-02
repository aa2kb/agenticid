import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

type Run = { code: number | null; out: string; err: string };

const program = join(import.meta.dirname, "check-root.ts");

/** Runs the check in a new repository that tracks exactly these files. */
function runCheck(files: readonly string[]): Run {
  const folder = mkdtempSync(join(tmpdir(), "check-root-"));
  try {
    execFileSync("git", ["init", "--quiet"], { cwd: folder });
    for (const file of files) {
      mkdirSync(join(folder, file, ".."), { recursive: true });
      writeFileSync(join(folder, file), "");
    }
    execFileSync("git", ["add", "--", ...files], { cwd: folder });
    writeFileSync(join(folder, "untracked.log"), "");
    const { status, stdout, stderr } = spawnSync(process.execPath, [program], {
      cwd: folder,
      encoding: "utf8",
    });
    return { code: status, out: stdout, err: stderr };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

await describe("check-root", async () => {
  await it("passes a root with listed items only, and ignores untracked files", () => {
    assert.deepEqual(runCheck(["README.md", "backend/a.ts", "backend/b.ts"]), {
      code: 0,
      out: "check-root: 2 root items, all allowed\n",
      err: "",
    });
  });

  await it("fails and names every other root item", () => {
    const { code, out, err } = runCheck(["README.md", "notes.txt", "extra/a.ts"]);
    assert.equal(code, 1);
    assert.equal(out, "");
    assert.match(err, /^check-root: not allowed at the repo root: extra, notes\.txt\n/u);
  });
});

import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { describe, expect, it, onTestFinished } from "vitest";

import { countObjects } from "./count-objects.ts";

function addBucket(state: string, name: string, objects: number): void {
  const folder = path.join(state, "v3/r2/miniflare-R2BucketObject");
  mkdirSync(folder, { recursive: true });
  using database = new DatabaseSync(path.join(folder, `${name}.sqlite`));
  database.exec("CREATE TABLE _mf_objects (key TEXT)");
  for (let index = 0; index < objects; index += 1) {
    database.exec(`INSERT INTO _mf_objects VALUES ('${index}')`);
  }
}

describe("countObjects", () => {
  it("adds up every bucket and leaves out the metadata file", async () => {
    const state = mkdtempSync(path.join(tmpdir(), "count-objects-"));
    onTestFinished(() => {
      rmSync(state, { recursive: true });
    });
    addBucket(state, "first", 1);
    addBucket(state, "second", 2);
    addBucket(state, "metadata", 5);
    await expect(countObjects(state)).resolves.toBe(3);
  });
});

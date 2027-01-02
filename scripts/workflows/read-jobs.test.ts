import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { readJobs } from "./read-jobs.ts";

await describe("the jobs of a workflow", async () => {
  await it("have a name, a line and the keys directly under them, without comments", () => {
    const text = `name: x
jobs: # all of them
  # the first one
  "build":
    runs-on: ubuntu-latest # Linux

    steps:
      - name: not a job key
  empty:
on: push
`;
    assert.deepEqual(readJobs(text), [
      {
        name: "build",
        line: 4,
        properties: new Map([
          ["runs-on", { value: "ubuntu-latest", line: 5 }],
          ["steps", { value: "", line: 7 }],
        ]),
      },
      { name: "empty", line: 9, properties: new Map() },
    ]);
  });

  await it("are none without a jobs key or under an empty one", () => {
    assert.deepEqual(readJobs("name: x\n"), []);
    assert.deepEqual(readJobs("jobs:\n# nothing\n"), []);
  });
});

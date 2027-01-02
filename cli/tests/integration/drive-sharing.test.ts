import { expect, it } from "vitest";

import { createTerminal } from "../support/create-terminal";
import { signedIn } from "../support/sample-agent";
import { driveAnswers } from "../support/sample-drive";

const setup = { env: signedIn, answers: driveAnswers };

it("manages grants, candidates and ownership", async () => {
  const terminal = createTerminal(setup);
  await terminal.run("drive grants list drv_1");
  expect(terminal.json()).toHaveProperty("grants[0].id", "gr_1");
  await terminal.run("drive grants set drv_1 --agent bob --role editor");
  expect(terminal.seen.at(-1)).toMatchObject({
    method: "PUT",
    path: "/v1/drives/drv_1/grants",
    body: { subjectType: "agent", subjectId: "ag_2", role: "editor" },
  });
  await terminal.run("drive grants set drv_1 --team Finance --role viewer");
  const finance = { subjectType: "team", subjectId: "tm_1", role: "viewer" };
  expect(terminal.seen.at(-1)?.body).toEqual(finance);
  for (const bad of [
    "--role viewer",
    "--agent bob --team Finance --role viewer",
    "--agent bob --role owner",
  ]) {
    expect(await createTerminal(setup).run(`drive grants set drv_1 ${bad}`)).toBe(1);
  }
  await terminal.run('drive grants set drv_1 --team "All Agents" --role viewer');
  const everyone = { subjectType: "team", subjectId: "tm_all_1", role: "viewer" };
  expect(terminal.seen.at(-1)?.body).toEqual(everyone);
  await terminal.run("drive grants remove drv_1 gr_1");
  const removed = { method: "DELETE", path: "/v1/drives/drv_1/grants/gr_1" };
  expect(terminal.seen.at(-1)).toMatchObject(removed);
  await terminal.run("drive candidates drv_1");
  expect(terminal.seen.at(-1)?.path).toBe("/v1/drives/drv_1/candidates");
  expect(await createTerminal(setup).run("drive transfer drv_1 bob")).toBe(1);
  expect(await terminal.run("drive transfer drv_1 bob --yes")).toBe(0);
  expect(terminal.seen.at(-1)).toMatchObject({
    method: "POST",
    path: "/v1/drives/drv_1/transfer",
    body: { agentId: "ag_2" },
  });
});

it("passes the API's permission refusals through for every kind of operation, with exit 3 and the API's code", async () => {
  for (const [line, route, status, code] of [
    ["grants list drv_1", "GET /v1/drives/drv_1/grants", 403, "forbidden"],
    [
      "grants set drv_1 --agent ag_2 --role viewer",
      "PUT /v1/drives/drv_1/grants",
      403,
      "forbidden",
    ],
    ["rename drv_1 --name X", "PATCH /v1/drives/drv_1", 403, "forbidden"],
    ["mkdir drv_1 --name X", "POST /v1/drives/drv_1/folders", 403, "forbidden"],
    ["transfer drv_1 ag_2 --yes", "POST /v1/drives/drv_1/transfer", 403, "forbidden"],
    ["info drv_2 nd_1", "GET /v1/drives/drv_2/files/nd_1", 404, "not_found"],
    ["ls drv_1", "GET /v1/drives/drv_1/nodes", 403, "insufficient_scope"],
  ] as const) {
    const refusal = { status, body: { error: { code, message: "Refused" } } };
    const terminal = createTerminal({ env: signedIn, answers: { [route]: refusal } });
    expect(await terminal.run(`drive ${line}`), line).toBe(3);
    expect(terminal.error()).toHaveProperty("code", code);
    expect(terminal.out()).toBe("");
  }
});

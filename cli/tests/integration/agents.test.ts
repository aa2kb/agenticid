import { expect, it } from "vitest";

import { createTerminal } from "../support/create-terminal";
import { signedIn } from "../support/sample-agent";
import { agentAnswers } from "../support/sample-key";

const setup = { env: signedIn, answers: agentAnswers };

it("resolves a slug to an id and sends the changes", async () => {
  const terminal = createTerminal(setup);
  expect(await terminal.run("agents get ada")).toBe(0);
  expect(await terminal.run("agents update ada --title Boss --manager none")).toBe(0);
  expect(await terminal.run("agents create --slug bob --name Bob --team Ops")).toBe(0);
  const changes = terminal.seen.filter((request) => request.method !== "GET");
  expect(changes.map(({ method, path, body }) => [method, path, body])).toEqual([
    ["PATCH", "/v1/agents/ag_1", { title: "Boss", managerId: null }],
    ["POST", "/v1/agents", { slug: "bob", displayName: "Bob", team: "Ops" }],
  ]);
  const nope = createTerminal(setup);
  expect(await nope.run("agents get ghost")).toBe(3);
  expect(await nope.run("agents update ada")).toBe(1);
});

it("deactivate and revoke need --yes", async () => {
  const terminal = createTerminal(setup);
  expect(await terminal.run("agents deactivate ada")).toBe(1);
  expect(await terminal.run("keys revoke key_1")).toBe(1);
  expect(terminal.seen.filter((request) => request.method !== "GET")).toHaveLength(0);
  expect(await terminal.run("agents deactivate ada --yes")).toBe(0);
  expect(await terminal.run("keys revoke key_1 --yes")).toBe(0);
  const deletes = terminal.seen.filter((request) => request.method === "DELETE");
  expect(deletes.map((request) => request.path)).toEqual(["/v1/agents/ag_1", "/v1/keys/key_1"]);
});

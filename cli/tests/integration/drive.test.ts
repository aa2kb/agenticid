import { expect, it } from "vitest";

import { createTerminal } from "../support/create-terminal";
import { signedIn } from "../support/sample-agent";
import { driveAnswers } from "../support/sample-drive";

const setup = { env: signedIn, answers: driveAnswers };

it("lists, creates, shows, renames and provisions drives, by id or exact name", async () => {
  const terminal = createTerminal(setup);
  expect(await terminal.run("drive list")).toBe(0);
  const { drives } = terminal.json() as { drives: unknown };
  expect(drives).toHaveLength(2);
  await terminal.run("drive create --name Research");
  const created = { method: "POST", path: "/v1/drives", body: { name: "Research" } };
  expect(terminal.seen.at(-1)).toMatchObject(created);
  await terminal.run("drive get research");
  expect(terminal.seen.at(-1)?.path).toBe("/v1/drives/drv_1");
  await terminal.run("drive rename drv_1 --name Market");
  const renamed = { method: "PATCH", path: "/v1/drives/drv_1", body: { name: "Market" } };
  expect(terminal.seen.at(-1)).toMatchObject(renamed);
  await terminal.run("drive provision drv_1");
  const provisioned = { method: "POST", path: "/v1/drives/drv_1/provision" };
  expect(terminal.seen.at(-1)).toMatchObject(provisioned);
  expect(await createTerminal(setup).run("drive get Nope")).toBe(3);
  expect(await createTerminal(setup).run("drive create")).toBe(1);
});

it("lists a folder, makes a folder and shows an item", async () => {
  const terminal = createTerminal({ ...setup, tty: true });
  expect(await terminal.run("drive ls drv_1 --parent nd_9 --q a --limit 5")).toBe(0);
  expect(terminal.seen.at(-1)?.path).toBe("/v1/drives/drv_1/nodes?parent=nd_9&q=a&limit=5");
  expect(terminal.out()).toContain("a.txt");
  await terminal.run("drive mkdir drv_1 --name Reports --parent nd_9");
  expect(terminal.seen.at(-1)).toMatchObject({
    method: "POST",
    path: "/v1/drives/drv_1/folders",
    body: { name: "Reports", parentId: "nd_9" },
  });
  await terminal.run("drive info drv_1 nd_1");
  expect(terminal.seen.at(-1)?.path).toBe("/v1/drives/drv_1/files/nd_1");
});

it("uploads the file's bytes with its name, and downloads them to a file, standard output or a range", async () => {
  const terminal = createTerminal({ ...setup, files: { "/tmp/a.txt": "abc" } });
  expect(await terminal.run("drive upload drv_1 /tmp/a.txt --parent nd_9")).toBe(0);
  expect(terminal.seen.at(-1)).toMatchObject({
    method: "POST",
    path: "/v1/drives/drv_1/files?name=a.txt&parent=nd_9",
    body: [97, 98, 99],
  });
  expect(terminal.seen.at(-1)?.headers["content-type"]).toBe("application/octet-stream");
  expect(await terminal.run("drive upload drv_1 /tmp/missing")).toBe(1);
  const flags = "--out /tmp/out.txt --attachment --range bytes=0-1";
  expect(await terminal.run(`drive download drv_1 nd_1 ${flags}`)).toBe(0);
  expect(terminal.seen.at(-1)?.path).toBe("/v1/drives/drv_1/files/nd_1/content?download=1");
  expect(terminal.seen.at(-1)?.headers.range).toBe("bytes=0-1");
  expect([...(terminal.files.get("/tmp/out.txt") ?? [])]).toEqual([104, 105]);
  await terminal.run("drive download drv_1 nd_1");
  expect([...(terminal.bytes[0] ?? [])]).toEqual([104, 105]);
});

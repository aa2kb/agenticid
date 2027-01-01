/** Drive: folders, files and search. */
import { expect, it as base, vi } from "vitest";

import { installMemoryDrive } from "../../../support/stores";
import { driveClient } from "./drive-client";
import { seed } from "./seed-drive-workspace";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const { call, shared, upload } = driveClient;
const it = base.extend("store", { auto: true }, () => installMemoryDrive());

it("nests folders, lists folders first and finds names in the current folder only", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const reports = (
    await call(workspace.ann.key, `/v1/drives/${id}/folders`, {
      method: "POST",
      body: { name: "Reports" },
    })
  ).node;
  const q3 = (
    await call(workspace.ann.key, `/v1/drives/${id}/folders`, {
      method: "POST",
      body: { name: "Q3", parentId: reports.id },
    })
  ).node;
  await upload(workspace.ann.key, id, { name: "zeta.txt", content: "z" });
  await upload(workspace.ann.key, id, { name: "alpha-report.md", content: "# a" });
  await upload(workspace.ann.key, id, { name: "summary.csv", content: "a,b\n1,2", parent: q3.id });

  const root = (await call(workspace.ann.key, `/v1/drives/${id}/nodes`)).listing;
  expect(root.folder).toBeNull();
  expect(root.items.map((i) => i.name)).toEqual(["Reports", "alpha-report.md", "zeta.txt"]);
  expect(root.items[0]).toMatchObject({
    kind: "folder",
    parentId: null,
    contentType: null,
    size: null,
  });
  expect(root.items[2]).toMatchObject({
    kind: "file",
    contentType: "text/plain",
    size: 1,
    createdBy: "ANN",
  });

  const inner = (await call(workspace.ann.key, `/v1/drives/${id}/nodes?parent=${q3.id}`)).listing;
  expect(inner.path.map((p) => p.name)).toEqual(["Reports", "Q3"]);
  expect(inner.folder?.id).toBe(q3.id);
  expect(inner.items.map((i) => i.name)).toEqual(["summary.csv"]);

  expect(
    (await call(workspace.ann.key, `/v1/drives/${id}/nodes?q=REPORT`)).listing.items.map(
      (i) => i.name,
    ),
  ).toEqual(["Reports", "alpha-report.md"]);
  expect((await call(workspace.ann.key, `/v1/drives/${id}/nodes?q=summary`)).listing.items).toEqual(
    [],
  );
  expect((await call(workspace.ann.key, `/v1/drives/${id}/nodes?q=%25`)).listing.items).toEqual([]);
});

it("pages through a long folder", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  for (const name of ["a", "b", "c", "d", "e"]) {
    await call(workspace.ann.key, `/v1/drives/${id}/folders`, { method: "POST", body: { name } });
  }
  const first = (await call(workspace.ann.key, `/v1/drives/${id}/nodes?limit=2`)).listing;
  expect(first.items.map((i) => i.name)).toEqual(["a", "b"]);
  const second = (
    await call(workspace.ann.key, `/v1/drives/${id}/nodes?limit=2&cursor=${first.next}`)
  ).listing;
  expect(second.items.map((i) => i.name)).toEqual(["c", "d"]);
  const last = (
    await call(workspace.ann.key, `/v1/drives/${id}/nodes?limit=2&cursor=${second.next}`)
  ).listing;
  expect(last.items.map((i) => i.name)).toEqual(["e"]);
  expect(last.next).toBeNull();
});

it("refuses duplicate names (any case), bad names, a parent from another drive and files that are too large", async () => {
  const workspace = await seed();
  const [one, two] = [await shared(workspace.ann, "One"), await shared(workspace.ann, "Two")];
  const createFolder = (name: string): ReturnType<typeof call> =>
    call(workspace.ann.key, `/v1/drives/${one}/folders`, { method: "POST", body: { name } });
  const folder = (await createFolder("Docs")).node;
  expect((await createFolder("docs")).status).toBe(409);
  expect((await createFolder("a/b")).status).toBe(400);
  expect(
    (
      await call(workspace.ann.key, `/v1/drives/${two}/folders`, {
        method: "POST",
        body: { name: "In two", parentId: folder.id },
      })
    ).status,
  ).toBe(404);
  expect(
    (await upload(workspace.ann.key, two, { name: "x.txt", content: "x", parent: folder.id }))
      .status,
  ).toBe(404);
  expect((await call(workspace.ann.key, `/v1/drives/${one}/nodes?parent=nd_missing`)).status).toBe(
    404,
  );
  const big = await call(workspace.ann.key, `/v1/drives/${one}/files?name=big.bin`, {
    method: "POST",
    headers: { "content-length": String(26 * 1024 * 1024) },
    bytes: new Uint8Array(10),
  });
  expect(big.status).toBe(413);
  // The same name is fine in another folder.
  expect((await upload(workspace.ann.key, one, { name: "same.txt", content: "1" })).status).toBe(
    201,
  );
  expect(
    (await upload(workspace.ann.key, one, { name: "same.txt", content: "2", parent: folder.id }))
      .status,
  ).toBe(201);
});

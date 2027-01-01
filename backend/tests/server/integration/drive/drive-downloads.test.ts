/** Drive: downloads and previews. */
import { driveBuckets, driveNodes } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { installMemoryDrive } from "../../../support/stores";
import { driveClient } from "./drive-client";
import { requireDriveValue } from "./require-drive-value";
import { seed } from "./seed-drive-workspace";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const { call, shared, upload } = driveClient;
const it = base.extend("store", { auto: true }, () => installMemoryDrive());

it("serves each preview type safely and everything else as an attachment", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const files: [string, string, boolean][] = [
    ["notes.md", "text/markdown; charset=utf-8", true],
    ["data.csv", "text/csv; charset=utf-8", true],
    ["plain.txt", "text/plain; charset=utf-8", true],
    ["photo.png", "image/png", true],
    ["photo.jpg", "image/jpeg", true],
    ["song.mp3", "audio/mpeg", true],
    ["page.html", "application/octet-stream", false],
    ["doc.pdf", "application/octet-stream", false],
    ["archive.zip", "application/octet-stream", false],
  ];
  for (const [name] of files) {
    await upload(workspace.ann.key, id, { name, content: `content of ${name}` });
  }
  const items = (await call(workspace.ann.key, `/v1/drives/${id}/nodes`)).listing.items;
  for (const [name, type, inline] of files) {
    const node = requireDriveValue(items.find((i) => i.name === name));
    const res = await call(workspace.ann.key, `/v1/drives/${id}/files/${node.id}/content`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe(type);
    expect(res.headers.get("content-disposition")).toMatch(inline ? /^inline;/ : /^attachment;/);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(new TextDecoder().decode(res.bytes)).toBe(`content of ${name}`);
  }
  const png = requireDriveValue(items.find((i) => i.name === "photo.png"));
  const forced = await call(
    workspace.ann.key,
    `/v1/drives/${id}/files/${png.id}/content?download=1`,
  );
  expect(forced.headers.get("content-disposition")).toMatch(/^attachment;/);
  expect(forced.headers.get("content-type")).toBe("application/octet-stream");
});

it("round-trips real bytes, and answers byte ranges so audio can seek", async () => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const bytes = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
  const node = (await upload(workspace.ann.key, id, { name: "tone.wav", content: bytes })).node;
  const whole = await call(workspace.ann.key, `/v1/drives/${id}/files/${node.id}/content`);
  expect([...whole.bytes]).toEqual([...bytes]);
  expect(whole.headers.get("accept-ranges")).toBe("bytes");
  const part = await call(workspace.ann.key, `/v1/drives/${id}/files/${node.id}/content`, {
    headers: { range: "bytes=100-199" },
  });
  expect(part.status).toBe(206);
  expect(part.headers.get("content-range")).toBe("bytes 100-199/1000");
  expect([...part.bytes]).toEqual([...bytes].slice(100, 200));
  const tail = await call(workspace.ann.key, `/v1/drives/${id}/files/${node.id}/content`, {
    headers: { range: "bytes=-10" },
  });
  expect([...tail.bytes]).toEqual([...bytes].slice(990));
  const bad = await call(workspace.ann.key, `/v1/drives/${id}/files/${node.id}/content`, {
    headers: { range: "bytes=5000-6000" },
  });
  expect(bad.status).toBe(416);
});

it("uses object keys that never come from names", async ({ store }) => {
  const workspace = await seed();
  const id = await shared(workspace.ann);
  const node = (await upload(workspace.ann.key, id, { name: "very secret name.txt", content: "x" }))
    .node;
  const bucket = requireDriveValue(
    (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0],
  );
  const row = requireDriveValue(
    (await db.select().from(driveNodes).where(eq(driveNodes.id, node.id)))[0],
  );
  expect(row.objectKey).toBe(`nodes/${node.id}`);
  expect([...requireDriveValue(store.buckets.get(bucket.physicalName)).keys()]).toEqual([
    row.objectKey,
  ]);
});

/** Drive through the agent API: My Drive, Shared Drives, grants, transfer, storage and provisioning. */
import {
  agents,
  agentTeamMembers,
  agentTeams,
  apiKeys,
  auditLog,
  driveBuckets,
  driveGrants,
  driveNodes,
  drives,
  workspaces,
} from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { and, db, eq } from "void/db";

import { hashKey, newKeySecret, shownPrefix } from "@/server/keys/secret";

import { request } from "../support/app";
import type { MemoryBucket } from "../support/memory-bucket";
import { installDrive, installMemoryDrive } from "../support/stores";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

const now = new Date();
let store: MemoryBucket;
let n = 0;

type Person = { id: string; key: string; slug: string };

/** A workspace with three agents, each holding a key with the drive scope. */
async function seed() {
  const name = `w${++n}`;
  const workspaceId = `ws_${name}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug: `${name}-co`,
    name,
    mailDomain: "mail.agenticid.cloud",
    teamUuid: crypto.randomUUID(),
    createdAt: now,
  });
  const person = async (slug: string): Promise<Person> => {
    const id = `ag_${name}_${slug}`;
    const key = newKeySecret();
    await db
      .insert(agents)
      .values({ id, workspaceId, slug, displayName: slug.toUpperCase(), createdAt: now });
    await db.insert(apiKeys).values({
      id: `key_${id}`,
      workspaceId,
      agentId: id,
      hash: await hashKey(key),
      prefix: shownPrefix(key),
      scopes: "mail:self drive:self",
      createdAt: now,
    });
    return { id, key, slug };
  };
  return {
    workspaceId,
    ann: await person("ann"),
    bob: await person("bob"),
    cy: await person("cy"),
  };
}

type Call = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE" | undefined;
  body?: unknown;
  bytes?: Uint8Array | undefined;
  headers?: Record<string, string> | undefined;
};

async function call(
  key: string | undefined,
  path: string,
  { method = "GET", body, bytes, headers = {} }: Call = {},
) {
  const sent = bytes ?? (body === undefined ? undefined : JSON.stringify(body));
  const response = await request(path, {
    method: method === "GET" ? undefined : method,
    bearer: key,
    body: sent,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
  });
  const type = response.headers.get("content-type") ?? "";
  // The tests read whatever the API sent.
  const data: any = type.includes("json")
    ? await response.json()
    : new Uint8Array(await response.arrayBuffer());
  return { status: response.status, headers: response.headers, data };
}

/** Why the database refused a write. The driver wraps trigger messages, so this includes the cause. */
const refusal = async (pending: PromiseLike<unknown>) => {
  const error = await Promise.resolve(pending).then(
    () => null,
    (error_: unknown) => error_ as { message: string; cause?: { message: string } },
  );
  expect(error, "the database should have refused").not.toBeNull();
  return `${error!.message} ${error!.cause?.message ?? ""}`;
};
const bytesOf = (text: string) => new TextEncoder().encode(text);
const upload = (
  key: string,
  driveId: string,
  name: string,
  content: string | Uint8Array,
  parent?: string,
) =>
  call(
    key,
    `/v1/drives/${driveId}/files?name=${encodeURIComponent(name)}${parent ? `&parent=${parent}` : ""}`,
    {
      method: "POST",
      bytes: typeof content === "string" ? bytesOf(content) : content,
      headers: { "content-type": "application/octet-stream" },
    },
  );
const shared = async (person: Person, name = "Research") =>
  (await call(person.key, "/v1/drives", { method: "POST", body: { name } })).data.drive
    .id as string;
const myDrive = async (person: Person) =>
  (await call(person.key, "/v1/drives")).data.drives[0].id as string;
const grant = (
  owner: Person,
  driveId: string,
  subjectId: string,
  role: "viewer" | "editor",
  subjectType: "agent" | "team" = "agent",
) =>
  call(owner.key, `/v1/drives/${driveId}/grants`, {
    method: "PUT",
    body: { subjectType, subjectId, role },
  });

beforeEach(() => {
  store = installMemoryDrive();
});

it("only the owner sees a shared drive roster, with the members’ actual avatars", async () => {
  const { ann, bob, cy } = await seed();
  const id = await shared(ann);
  await grant(ann, id, bob.id, "viewer");
  await grant(ann, id, cy.id, "editor");
  const list = async (person: Person) =>
    (await call(person.key, "/v1/drives")).data.drives.find((d: { id: string }) => d.id === id)
      .sharing;
  expect(await list(ann)).toMatchObject({
    shared: true,
    owner: { id: ann.id },
    overflow: 0,
    members: expect.arrayContaining([
      expect.objectContaining({ id: bob.id, avatar: expect.objectContaining({ shape: "cloud" }) }),
    ]),
  });
  expect(await list(bob)).toMatchObject({
    shared: true,
    owner: { id: ann.id },
    members: [],
    overflow: 0,
  });
});

describe("My Drive", () => {
  it("is created on first use, private to its agent and one per agent", async () => {
    const w = await seed();
    const first = await call(w.ann.key, "/v1/drives");
    expect(first.status).toBe(200);
    expect(first.data.drives).toMatchObject([
      { kind: "private", name: "My Drive", role: "owner", owner: { id: w.ann.id } },
    ]);
    const again = await call(w.ann.key, "/v1/drives");
    expect(again.data.drives).toHaveLength(1);
    expect(again.data.drives[0].id).toBe(first.data.drives[0].id);
    // The same workspace's other agent has a drive of its own and cannot see Ann's.
    const bob = await call(w.bob.key, "/v1/drives");
    expect(bob.data.drives[0].id).not.toBe(first.data.drives[0].id);
    const id = first.data.drives[0].id;
    for (const path of [`/v1/drives/${id}`, `/v1/drives/${id}/nodes`, `/v1/drives/${id}/grants`]) {
      expect((await call(w.bob.key, path)).status).toBe(404);
    }
    expect((await upload(w.bob.key, id, "x.txt", "hi")).status).toBe(404);
  });

  it("two first calls at once still leave one private drive", async () => {
    const w = await seed();
    await Promise.all([
      call(w.ann.key, "/v1/drives"),
      call(w.ann.key, "/v1/drives"),
      call(w.ann.key, "/v1/drives"),
    ]);
    expect(
      await db
        .select()
        .from(drives)
        .where(and(eq(drives.workspaceId, w.workspaceId), eq(drives.kind, "private"))),
    ).toHaveLength(1);
  });

  it("cannot be shared, renamed or handed over", async () => {
    const w = await seed();
    const id = await myDrive(w.ann);
    expect((await grant(w.ann, id, w.bob.id, "viewer")).status).toBe(409);
    expect(
      (await call(w.ann.key, `/v1/drives/${id}`, { method: "PATCH", body: { name: "Other" } }))
        .status,
    ).toBe(409);
    expect(
      (
        await call(w.ann.key, `/v1/drives/${id}/transfer`, {
          method: "POST",
          body: { agentId: w.bob.id },
        })
      ).status,
    ).toBe(409);
    // The database refuses it as well, whatever the code does.
    await expect(
      db.insert(driveGrants).values({
        id: "gr_x",
        workspaceId: w.workspaceId,
        driveId: id,
        subjectType: "agent",
        subjectId: w.bob.id,
        role: "viewer",
        grantedByAgentId: w.ann.id,
        createdAt: now,
      }),
    ).rejects.toThrow();
  });

  it("gets its bucket with the first file, not before", async () => {
    const w = await seed();
    const id = await myDrive(w.ann);
    expect(store.creates).toEqual([]);
    expect((await upload(w.ann.key, id, "hello.txt", "hi")).status).toBe(201);
    const [bucket] = await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id));
    expect(store.creates).toEqual([bucket!.physicalName]);
    expect(bucket!.status).toBe("ready");
  });
});

describe("storage: one private bucket per drive", () => {
  it("maps the drive to the workspace team UUID and its own bucket ID, with the physical name stored", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const [bucket] = await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id));
    const [ws] = await db.select().from(workspaces).where(eq(workspaces.id, w.workspaceId));
    expect(bucket).toMatchObject({
      workspaceId: w.workspaceId,
      teamUuid: ws!.teamUuid,
      status: "ready",
      attempts: 1,
      lastError: "",
    });
    expect(bucket!.logicalKey).toBe(`${bucket!.teamUuid}_${bucket!.bucketUuid}`);
    expect(bucket!.physicalName).toMatch(/^[a-z2-7]{26}-[a-z2-7]{26}$/);
    expect(store.creates).toEqual([bucket!.physicalName]);
  });

  it("gives each drive its own bucket, in each workspace", async () => {
    const [a, b] = [await seed(), await seed()];
    await shared(a.ann, "One");
    await shared(a.ann, "Two");
    await shared(b.ann, "One");
    const rows = (await db.select().from(driveBuckets)).filter((r) =>
      [a.workspaceId, b.workspaceId].includes(r.workspaceId),
    );
    expect(rows).toHaveLength(3);
    expect(new Set(rows.map((r) => r.physicalName)).size).toBe(rows.length);
    expect(new Set(rows.map((r) => r.bucketUuid)).size).toBe(rows.length);
    expect(
      new Set(rows.filter((r) => r.workspaceId === a.workspaceId).map((r) => r.teamUuid)).size,
    ).toBe(1);
    expect(new Set(rows.map((r) => r.teamUuid)).size).toBe(2);
  });

  it("never shows the physical name or the logical key in an answer", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    await upload(w.ann.key, id, "a.txt", "text");
    const [bucket] = await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id));
    const node = (await call(w.ann.key, `/v1/drives/${id}/nodes`)).data.items[0];
    const answers = [
      await call(w.ann.key, "/v1/drives"),
      await call(w.ann.key, `/v1/drives/${id}`),
      await call(w.ann.key, `/v1/drives/${id}/nodes`),
      await call(w.ann.key, `/v1/drives/${id}/files/${node.id}`),
      await call(w.ann.key, `/v1/drives/${id}/files/${node.id}/content`),
    ];
    const text = answers
      .map(
        (a) =>
          (a.data instanceof Uint8Array ? "" : JSON.stringify(a.data)) +
          JSON.stringify([...a.headers]),
      )
      .join("\n");
    for (const secret of [
      bucket!.physicalName,
      bucket!.logicalKey,
      bucket!.bucketUuid,
      bucket!.teamUuid,
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it("keeps each workspace's files in its own bucket and refuses every crossing", async () => {
    const [a, b] = [await seed(), await seed()];
    const mine = await shared(a.ann);
    const theirs = await shared(b.ann);
    const file = (await upload(a.ann.key, mine, "secret.txt", "alpha")).data.node;
    await upload(b.ann.key, theirs, "other.txt", "beta");
    const [bucketA] = await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, mine));
    const [bucketB] = await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, theirs));
    expect([...store.buckets.get(bucketA!.physicalName)!.keys()]).toHaveLength(1);
    expect([...store.buckets.get(bucketB!.physicalName)!.keys()]).toHaveLength(1);
    // Another workspace's agent cannot reach the drive, a file, a listing or the grants, even knowing every id.
    for (const path of [
      `/v1/drives/${mine}`,
      `/v1/drives/${mine}/nodes`,
      `/v1/drives/${mine}/files/${file.id}`,
      `/v1/drives/${mine}/files/${file.id}/content`,
      `/v1/drives/${mine}/grants`,
    ]) {
      expect((await call(b.ann.key, path)).status).toBe(404);
    }
    expect((await upload(b.ann.key, mine, "x.txt", "no")).status).toBe(404);
    expect((await grant(b.ann, mine, b.bob.id, "viewer")).status).toBe(404);
    // A drive of the other workspace cannot be used to read this file by id either.
    expect((await call(b.ann.key, `/v1/drives/${theirs}/files/${file.id}/content`)).status).toBe(
      404,
    );
    expect(
      (await call(b.ann.key, "/v1/drives")).data.drives.map((d: { id: string }) => d.id),
    ).not.toContain(mine);
  });
});

describe("provisioning", () => {
  it("leaves a failed drive visible, never ready, and fixes it by retrying with the same bucket name", async () => {
    const w = await seed();
    store.failCreate = { times: 1, error: "R2 refused the bucket (500)" };
    const made = await call(w.ann.key, "/v1/drives", { method: "POST", body: { name: "Flaky" } });
    expect(made.status).toBe(201);
    expect(made.data.drive.storage).toBe("failed");
    const id = made.data.drive.id;
    const [failed] = await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id));
    expect(failed).toMatchObject({ status: "failed", attempts: 1, readyAt: null });
    expect(failed!.lastError).toContain("R2 refused");
    // Not usable while failed ...
    store.failCreate = { times: 1, error: "R2 refused the bucket (500)" };
    const refused = await upload(w.ann.key, id, "a.txt", "hello");
    expect(refused.status).toBe(503);
    expect(refused.data.error.code).toBe("drive_not_ready");
    expect(await db.select().from(driveNodes).where(eq(driveNodes.driveId, id))).toHaveLength(0);
    // ... and the retry converges on the one name.
    const retried = await call(w.ann.key, `/v1/drives/${id}/provision`, { method: "POST" });
    expect(retried.status).toBe(200);
    expect(retried.data.drive.storage).toBe("ready");
    const [ready] = await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id));
    expect(ready).toMatchObject({
      status: "ready",
      physicalName: failed!.physicalName,
      logicalKey: failed!.logicalKey,
      attempts: 3,
      lastError: "",
    });
    expect(new Set(store.creates)).toEqual(new Set([failed!.physicalName]));
    expect(store.buckets.size).toBe(1);
    expect((await upload(w.ann.key, id, "a.txt", "hello")).status).toBe(201);
  });

  it("treats a bucket an earlier attempt already made as success", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const [row] = await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id));
    await db
      .update(driveBuckets)
      .set({ status: "provisioning" })
      .where(eq(driveBuckets.id, row!.id));
    expect(
      (await call(w.ann.key, `/v1/drives/${id}/provision`, { method: "POST" })).data.drive.storage,
    ).toBe("ready");
    expect(store.buckets.size).toBe(1);
  });

  it("converges when two attempts run at once", async () => {
    const w = await seed();
    store.failCreate = { times: 1, error: "R2 refused the bucket (500)" };
    const id = await shared(w.ann, "Race");
    const results = await Promise.all(
      [1, 2, 3].map(() => call(w.ann.key, `/v1/drives/${id}/provision`, { method: "POST" })),
    );
    expect(results.every((r) => r.status === 200)).toBe(true);
    expect(store.buckets.size).toBe(1);
    expect(
      (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0]!.status,
    ).toBe("ready");
  });

  it("answers 503 storage_unavailable when no storage is configured", async () => {
    installDrive(null);
    const w = await seed();
    const id = await myDrive(w.ann);
    const res = await upload(w.ann.key, id, "a.txt", "hi");
    expect(res.status).toBe(503);
    expect(res.data.error.code).toBe("storage_unavailable");
    expect((await call(w.ann.key, `/v1/drives/${id}/nodes`)).status).toBe(200);
  });

  it("does not store an object when the file row cannot be written", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    expect((await upload(w.ann.key, id, "dup.txt", "one")).status).toBe(201);
    const [bucket] = await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id));
    expect((await upload(w.ann.key, id, "DUP.txt", "two")).status).toBe(409);
    expect(store.buckets.get(bucket!.physicalName)!.size).toBe(1);
  });
});

describe("folders, files and search", () => {
  it("nests folders, lists folders first and finds names in the current folder only", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const reports = (
      await call(w.ann.key, `/v1/drives/${id}/folders`, {
        method: "POST",
        body: { name: "Reports" },
      })
    ).data.node;
    const q3 = (
      await call(w.ann.key, `/v1/drives/${id}/folders`, {
        method: "POST",
        body: { name: "Q3", parentId: reports.id },
      })
    ).data.node;
    await upload(w.ann.key, id, "zeta.txt", "z");
    await upload(w.ann.key, id, "alpha-report.md", "# a");
    await upload(w.ann.key, id, "summary.csv", "a,b\n1,2", q3.id);

    const root = (await call(w.ann.key, `/v1/drives/${id}/nodes`)).data;
    expect(root.folder).toBeNull();
    expect(root.items.map((i: { name: string }) => i.name)).toEqual([
      "Reports",
      "alpha-report.md",
      "zeta.txt",
    ]);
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

    const inner = (await call(w.ann.key, `/v1/drives/${id}/nodes?parent=${q3.id}`)).data;
    expect(inner.path.map((p: { name: string }) => p.name)).toEqual(["Reports", "Q3"]);
    expect(inner.folder.id).toBe(q3.id);
    expect(inner.items.map((i: { name: string }) => i.name)).toEqual(["summary.csv"]);

    expect(
      (await call(w.ann.key, `/v1/drives/${id}/nodes?q=REPORT`)).data.items.map(
        (i: { name: string }) => i.name,
      ),
    ).toEqual(["Reports", "alpha-report.md"]);
    expect((await call(w.ann.key, `/v1/drives/${id}/nodes?q=summary`)).data.items).toEqual([]);
    expect((await call(w.ann.key, `/v1/drives/${id}/nodes?q=%25`)).data.items).toEqual([]);
  });

  it("pages through a long folder", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    for (const name of ["a", "b", "c", "d", "e"]) {
      await call(w.ann.key, `/v1/drives/${id}/folders`, { method: "POST", body: { name } });
    }
    const first = (await call(w.ann.key, `/v1/drives/${id}/nodes?limit=2`)).data;
    expect(first.items.map((i: { name: string }) => i.name)).toEqual(["a", "b"]);
    const second = (await call(w.ann.key, `/v1/drives/${id}/nodes?limit=2&cursor=${first.next}`))
      .data;
    expect(second.items.map((i: { name: string }) => i.name)).toEqual(["c", "d"]);
    const last = (await call(w.ann.key, `/v1/drives/${id}/nodes?limit=2&cursor=${second.next}`))
      .data;
    expect(last.items.map((i: { name: string }) => i.name)).toEqual(["e"]);
    expect(last.next).toBeNull();
  });

  it("refuses duplicate names (any case), bad names, a parent from another drive and files that are too large", async () => {
    const w = await seed();
    const [one, two] = [await shared(w.ann, "One"), await shared(w.ann, "Two")];
    const folder = (
      await call(w.ann.key, `/v1/drives/${one}/folders`, { method: "POST", body: { name: "Docs" } })
    ).data.node;
    expect(
      (
        await call(w.ann.key, `/v1/drives/${one}/folders`, {
          method: "POST",
          body: { name: "docs" },
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await call(w.ann.key, `/v1/drives/${one}/folders`, {
          method: "POST",
          body: { name: "a/b" },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call(w.ann.key, `/v1/drives/${two}/folders`, {
          method: "POST",
          body: { name: "In two", parentId: folder.id },
        })
      ).status,
    ).toBe(404);
    expect((await upload(w.ann.key, two, "x.txt", "x", folder.id)).status).toBe(404);
    expect((await call(w.ann.key, `/v1/drives/${one}/nodes?parent=nd_missing`)).status).toBe(404);
    const big = await call(w.ann.key, `/v1/drives/${one}/files?name=big.bin`, {
      method: "POST",
      headers: { "content-length": String(26 * 1024 * 1024) },
      bytes: new Uint8Array(10),
    });
    expect(big.status).toBe(413);
    // The same name is fine in another folder.
    expect((await upload(w.ann.key, one, "same.txt", "1")).status).toBe(201);
    expect((await upload(w.ann.key, one, "same.txt", "2", folder.id)).status).toBe(201);
  });
});

describe("downloads and previews", () => {
  it("serves each preview type safely and everything else as an attachment", async () => {
    const w = await seed();
    const id = await shared(w.ann);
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
    for (const [name] of files) await upload(w.ann.key, id, name, `content of ${name}`);
    const items = (await call(w.ann.key, `/v1/drives/${id}/nodes`)).data.items as {
      id: string;
      name: string;
    }[];
    for (const [name, type, inline] of files) {
      const node = items.find((i) => i.name === name)!;
      const res = await call(w.ann.key, `/v1/drives/${id}/files/${node.id}/content`);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toBe(type);
      expect(res.headers.get("content-disposition")).toMatch(inline ? /^inline;/ : /^attachment;/);
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
      expect(res.headers.get("cache-control")).toBe("private, no-store");
      expect(new TextDecoder().decode(res.data)).toBe(`content of ${name}`);
    }
    const png = items.find((i) => i.name === "photo.png")!;
    const forced = await call(w.ann.key, `/v1/drives/${id}/files/${png.id}/content?download=1`);
    expect(forced.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(forced.headers.get("content-type")).toBe("application/octet-stream");
  });

  it("round-trips real bytes, and answers byte ranges so audio can seek", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const bytes = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
    const node = (await upload(w.ann.key, id, "tone.wav", bytes)).data.node;
    const whole = await call(w.ann.key, `/v1/drives/${id}/files/${node.id}/content`);
    expect([...whole.data]).toEqual([...bytes]);
    expect(whole.headers.get("accept-ranges")).toBe("bytes");
    const part = await call(w.ann.key, `/v1/drives/${id}/files/${node.id}/content`, {
      headers: { range: "bytes=100-199" },
    });
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe("bytes 100-199/1000");
    expect([...part.data]).toEqual(Array.from(bytes.slice(100, 200)));
    const tail = await call(w.ann.key, `/v1/drives/${id}/files/${node.id}/content`, {
      headers: { range: "bytes=-10" },
    });
    expect([...tail.data]).toEqual(Array.from(bytes.slice(990)));
    const bad = await call(w.ann.key, `/v1/drives/${id}/files/${node.id}/content`, {
      headers: { range: "bytes=5000-6000" },
    });
    expect(bad.status).toBe(416);
  });

  it("uses object keys that never come from names", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const node = (await upload(w.ann.key, id, "very secret name.txt", "x")).data.node;
    const [bucket] = await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id));
    const [row] = await db.select().from(driveNodes).where(eq(driveNodes.id, node.id));
    expect(row!.objectKey).toBe(`nodes/${node.id}`);
    expect([...store.buckets.get(bucket!.physicalName)!.keys()]).toEqual([row!.objectKey]);
  });
});

describe("roles", () => {
  it("lets a Viewer browse, open and download, and nothing else", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const file = (await upload(w.ann.key, id, "a.txt", "hello")).data.node;
    expect((await grant(w.ann, id, w.bob.id, "viewer")).status).toBe(200);
    expect(
      (await call(w.bob.key, "/v1/drives")).data.drives.find((d: { id: string }) => d.id === id),
    ).toMatchObject({ role: "viewer", name: "Research", owner: { id: w.ann.id } });
    expect((await call(w.bob.key, `/v1/drives/${id}/nodes`)).status).toBe(200);
    expect((await call(w.bob.key, `/v1/drives/${id}/nodes?q=a`)).status).toBe(200);
    expect(
      new TextDecoder().decode(
        (await call(w.bob.key, `/v1/drives/${id}/files/${file.id}/content`)).data,
      ),
    ).toBe("hello");
    expect((await upload(w.bob.key, id, "b.txt", "no")).status).toBe(403);
    expect(
      (await call(w.bob.key, `/v1/drives/${id}/folders`, { method: "POST", body: { name: "No" } }))
        .status,
    ).toBe(403);
    expect(
      (await call(w.bob.key, `/v1/drives/${id}`, { method: "PATCH", body: { name: "Mine" } }))
        .status,
    ).toBe(403);
    expect((await call(w.bob.key, `/v1/drives/${id}/grants`)).status).toBe(403);
    expect((await grant(w.bob, id, w.cy.id, "viewer")).status).toBe(403);
    expect(
      (
        await call(w.bob.key, `/v1/drives/${id}/transfer`, {
          method: "POST",
          body: { agentId: w.bob.id },
        })
      ).status,
    ).toBe(403);
    expect((await call(w.bob.key, `/v1/drives/${id}/provision`, { method: "POST" })).status).toBe(
      403,
    );
    expect(await db.select().from(driveNodes).where(eq(driveNodes.driveId, id))).toHaveLength(1);
  });

  it("lets an Editor also upload and create folders, but not manage access or hand the drive over", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    await grant(w.ann, id, w.bob.id, "editor");
    expect((await upload(w.bob.key, id, "b.txt", "mine")).status).toBe(201);
    expect(
      (
        await call(w.bob.key, `/v1/drives/${id}/folders`, {
          method: "POST",
          body: { name: "Bob's" },
        })
      ).status,
    ).toBe(201);
    expect((await grant(w.bob, id, w.cy.id, "viewer")).status).toBe(403);
    expect(
      (
        await call(w.bob.key, `/v1/drives/${id}/transfer`, {
          method: "POST",
          body: { agentId: w.cy.id },
        })
      ).status,
    ).toBe(403);
    expect(
      (await call(w.bob.key, `/v1/drives/${id}/nodes`)).data.items.map(
        (i: { createdBy: string }) => i.createdBy,
      ),
    ).toEqual(["BOB", "BOB"]);
  });

  it("shows nobody else the drive: no listing, no search, no file, no sidebar entry", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const file = (await upload(w.ann.key, id, "a.txt", "hello")).data.node;
    for (const path of [
      `/v1/drives/${id}`,
      `/v1/drives/${id}/nodes`,
      `/v1/drives/${id}/nodes?q=a`,
      `/v1/drives/${id}/files/${file.id}`,
      `/v1/drives/${id}/files/${file.id}/content`,
      `/v1/drives/${id}/grants`,
      `/v1/drives/${id}/candidates`,
    ]) {
      expect((await call(w.cy.key, path)).status).toBe(404);
    }
    expect((await upload(w.cy.key, id, "c.txt", "x")).status).toBe(404);
    expect(
      (await call(w.cy.key, "/v1/drives")).data.drives.map((d: { id: string }) => d.id),
    ).not.toContain(id);
  });

  it("stops a revoked agent at once, including previews it still has open", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const file = (await upload(w.ann.key, id, "a.txt", "hello")).data.node;
    const g = (await grant(w.ann, id, w.bob.id, "viewer")).data.grant;
    expect((await call(w.bob.key, `/v1/drives/${id}/files/${file.id}/content`)).status).toBe(200);
    expect(
      (await call(w.ann.key, `/v1/drives/${id}/grants/${g.id}`, { method: "DELETE" })).status,
    ).toBe(200);
    expect((await call(w.bob.key, `/v1/drives/${id}/files/${file.id}/content`)).status).toBe(404);
    expect((await call(w.bob.key, `/v1/drives/${id}/nodes`)).status).toBe(404);
    expect(
      (await call(w.bob.key, "/v1/drives")).data.drives.map((d: { id: string }) => d.id),
    ).not.toContain(id);
  });

  it("changes a role by granting again, and refuses grants for the owner, outsiders and unknown subjects", async () => {
    const w = await seed();
    const other = await seed();
    const id = await shared(w.ann);
    await grant(w.ann, id, w.bob.id, "viewer");
    const changed = await grant(w.ann, id, w.bob.id, "editor");
    expect(changed.data.grant).toMatchObject({
      role: "editor",
      subject: { type: "agent", id: w.bob.id, name: "BOB" },
    });
    expect(await db.select().from(driveGrants).where(eq(driveGrants.driveId, id))).toHaveLength(1);
    expect((await grant(w.ann, id, w.ann.id, "viewer")).status).toBe(409);
    expect((await grant(w.ann, id, other.bob.id, "viewer")).status).toBe(422);
    expect((await grant(w.ann, id, "tm_unknown", "viewer", "team")).status).toBe(422);
    expect(
      (
        await call(w.ann.key, `/v1/drives/${id}/grants`, {
          method: "PUT",
          body: { subjectType: "agent", subjectId: w.bob.id, role: "owner" },
        })
      ).status,
    ).toBe(400);
    const list = (await call(w.ann.key, `/v1/drives/${id}/grants`)).data;
    expect(list.owner).toEqual({ id: w.ann.id, name: "ANN" });
    expect(list.grants).toHaveLength(1);
    const choices = (await call(w.ann.key, `/v1/drives/${id}/candidates`)).data;
    expect(choices.agents.map((a: { id: string }) => a.id).sort()).toEqual(
      [w.bob.id, w.cy.id].sort(),
    );
  });
});

describe("agent teams", () => {
  async function team(w: Awaited<ReturnType<typeof seed>>, id: string, members: Person[]) {
    await db.insert(agentTeams).values({
      id,
      workspaceId: w.workspaceId,
      name: "Research team",
      nameKey: id,
      createdAt: now,
      updatedAt: now,
    });
    // Ann owns the team (a team has exactly one owner); a team the drive owner is not in cannot be picked.
    await db.insert(agentTeamMembers).values({
      workspaceId: w.workspaceId,
      teamId: id,
      agentId: w.ann.id,
      role: "owner",
      createdAt: now,
    });
    for (const m of members) {
      await db
        .insert(agentTeamMembers)
        .values({ workspaceId: w.workspaceId, teamId: id, agentId: m.id, createdAt: now });
    }
  }

  it("gives every member the team's role by its stable id", async () => {
    const w = await seed();
    await team(w, `tm_research_${w.workspaceId}`, [w.bob, w.cy]);
    const id = await shared(w.ann);
    const file = (await upload(w.ann.key, id, "a.txt", "hello")).data.node;
    expect(
      (await grant(w.ann, id, `tm_research_${w.workspaceId}`, "viewer", "team")).data.grant.subject,
    ).toMatchObject({ type: "team", id: `tm_research_${w.workspaceId}`, name: "Research team" });
    for (const who of [w.bob, w.cy]) {
      expect((await call(who.key, `/v1/drives/${id}/files/${file.id}/content`)).status).toBe(200);
      expect((await upload(who.key, id, `${who.slug}.txt`, "x")).status).toBe(403);
    }
    // Renaming the team changes nothing: the grant points at the id.
    await db
      .update(agentTeams)
      .set({ name: "Renamed" })
      .where(eq(agentTeams.id, `tm_research_${w.workspaceId}`));
    expect((await call(w.bob.key, `/v1/drives/${id}/nodes`)).status).toBe(200);
    expect((await call(w.ann.key, `/v1/drives/${id}/grants`)).data.grants[0].subject.name).toBe(
      "Renamed",
    );
  });

  it("applies the highest of a direct and an inherited grant, and removing one leaves the other", async () => {
    const w = await seed();
    await team(w, `tm_a_${w.workspaceId}`, [w.bob]);
    const id = await shared(w.ann);
    const viaTeam = (await grant(w.ann, id, `tm_a_${w.workspaceId}`, "editor", "team")).data.grant;
    const direct = (await grant(w.ann, id, w.bob.id, "viewer")).data.grant;
    const role = async () =>
      (await call(w.bob.key, "/v1/drives")).data.drives.find((d: { id: string }) => d.id === id)
        ?.role;
    expect(await role()).toBe("editor");
    expect((await upload(w.bob.key, id, "b.txt", "x")).status).toBe(201);
    expect(
      (await call(w.ann.key, `/v1/drives/${id}/grants/${viaTeam.id}`, { method: "DELETE" })).status,
    ).toBe(200);
    expect(await role()).toBe("viewer");
    expect((await upload(w.bob.key, id, "c.txt", "x")).status).toBe(403);
    await grant(w.ann, id, `tm_a_${w.workspaceId}`, "editor", "team");
    expect(
      (await call(w.ann.key, `/v1/drives/${id}/grants/${direct.id}`, { method: "DELETE" })).status,
    ).toBe(200);
    expect(await role()).toBe("editor");
  });

  it("ends access when the member leaves the team and ignores teams of other workspaces", async () => {
    const [w, other] = [await seed(), await seed()];
    await team(w, `tm_a_${w.workspaceId}`, [w.bob]);
    await db.insert(agentTeams).values({
      id: `tm_f_${other.workspaceId}`,
      workspaceId: other.workspaceId,
      name: "Foreign",
      nameKey: "foreign",
      createdAt: now,
      updatedAt: now,
    });
    const id = await shared(w.ann);
    expect((await grant(w.ann, id, `tm_f_${other.workspaceId}`, "viewer", "team")).status).toBe(
      422,
    );
    await grant(w.ann, id, `tm_a_${w.workspaceId}`, "viewer", "team");
    expect((await call(w.bob.key, `/v1/drives/${id}/nodes`)).status).toBe(200);
    await db.delete(agentTeamMembers).where(eq(agentTeamMembers.agentId, w.bob.id));
    expect((await call(w.bob.key, `/v1/drives/${id}/nodes`)).status).toBe(404);
    expect((await call(w.ann.key, `/v1/drives/${id}/candidates`)).data.teams).toEqual([
      {
        id: `tm_all_${w.workspaceId.slice(3)}`,
        name: "All Agents",
        kind: "all_agents",
        label: "All Agents (automatic: every active agent)",
      },
      {
        id: `tm_a_${w.workspaceId}`,
        name: "Research team",
        kind: "custom",
        label: "Research team",
      },
    ]);
  });
});

describe("transferring ownership", () => {
  const transfer = (owner: Person, id: string, agentId: string) =>
    call(owner.key, `/v1/drives/${id}/transfer`, { method: "POST", body: { agentId } });
  const owners = async (id: string) =>
    (await db.select().from(drives).where(eq(drives.id, id)))[0]!.ownerAgentId;

  it("swaps the single owner in one step: the old owner keeps Editor, grants, storage and files stay", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const file = (await upload(w.ann.key, id, "a.txt", "hello")).data.node;
    await grant(w.ann, id, w.bob.id, "editor");
    await grant(w.ann, id, w.cy.id, "viewer");
    const before = (await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0]!;
    const createsBefore = [...store.creates];

    const res = await transfer(w.ann, id, w.bob.id);
    expect(res.status).toBe(200);
    expect(res.data.drive).toMatchObject({ role: "editor", owner: { id: w.bob.id } });
    expect(await owners(id)).toBe(w.bob.id);

    const rows = await db.select().from(driveGrants).where(eq(driveGrants.driveId, id));
    expect(rows.map((r) => [r.subjectId, r.role]).sort()).toEqual(
      [
        [w.ann.id, "editor"],
        [w.cy.id, "viewer"],
      ].sort(),
    );
    // Storage is untouched: same bucket row, no bucket created or copied, same object.
    expect((await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0]).toEqual(
      before,
    );
    expect(store.creates).toEqual(createsBefore);
    expect(
      new TextDecoder().decode(
        (await call(w.cy.key, `/v1/drives/${id}/files/${file.id}/content`)).data,
      ),
    ).toBe("hello");

    // Only the new owner manages access now.
    expect((await grant(w.ann, id, w.cy.id, "editor")).status).toBe(403);
    expect((await transfer(w.ann, id, w.cy.id)).status).toBe(403);
    expect((await call(w.ann.key, `/v1/drives/${id}/grants`)).status).toBe(403);
    expect((await grant(w.bob, id, w.cy.id, "editor")).status).toBe(200);
    expect((await upload(w.ann.key, id, "again.txt", "as editor")).status).toBe(201);
  });

  it("keeps exactly one owner and rejects non-owners, teams, strangers, itself and a stale second transfer", async () => {
    const [w, other] = [await seed(), await seed()];
    await db.insert(agentTeams).values({
      id: `tm_a_${w.workspaceId}`,
      workspaceId: w.workspaceId,
      name: "Team",
      nameKey: "team",
      createdAt: now,
      updatedAt: now,
    });
    const id = await shared(w.ann);
    expect((await transfer(w.bob, id, w.bob.id)).status).toBe(404);
    expect((await transfer(w.ann, id, `tm_a_${w.workspaceId}`)).status).toBe(422);
    expect((await transfer(w.ann, id, other.bob.id)).status).toBe(422);
    expect((await transfer(w.ann, id, "ag_nobody")).status).toBe(422);
    expect((await transfer(w.ann, id, w.ann.id)).status).toBe(409);
    expect(await owners(id)).toBe(w.ann.id);
    expect(await db.select().from(driveGrants).where(eq(driveGrants.driveId, id))).toHaveLength(0);

    expect((await transfer(w.ann, id, w.bob.id)).status).toBe(200);
    // Ann sends the transfer again, or another one: she is no longer the owner.
    expect((await transfer(w.ann, id, w.bob.id)).status).toBe(403);
    expect((await transfer(w.ann, id, w.cy.id)).status).toBe(403);
    expect(await owners(id)).toBe(w.bob.id);
  });

  it("lets only one of two conflicting transfers win, and leaves one owner and a consistent grant table", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const results = await Promise.all([
      transfer(w.ann, id, w.bob.id),
      transfer(w.ann, id, w.cy.id),
    ]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses[0]).toBe(200);
    expect([403, 409]).toContain(statuses[1]);
    const [drive] = await db.select().from(drives).where(eq(drives.id, id));
    expect([w.bob.id, w.cy.id]).toContain(drive!.ownerAgentId);
    const grants = await db.select().from(driveGrants).where(eq(driveGrants.driveId, id));
    expect(grants.map((g) => g.subjectId)).toEqual([w.ann.id]);
    expect(grants.some((g) => g.subjectId === drive!.ownerAgentId)).toBe(false);
  });

  it("clears the new owner's own grant, because the owner is never a grant", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    await grant(w.ann, id, w.bob.id, "viewer");
    await transfer(w.ann, id, w.bob.id);
    const rows = await db.select().from(driveGrants).where(eq(driveGrants.driveId, id));
    expect(rows.map((r) => r.subjectId)).toEqual([w.ann.id]);
    await expect(
      db.insert(driveGrants).values({
        id: "gr_x",
        workspaceId: w.workspaceId,
        driveId: id,
        subjectType: "agent",
        subjectId: w.bob.id,
        role: "viewer",
        grantedByAgentId: w.bob.id,
        createdAt: now,
      }),
    ).rejects.toThrow();
  });
});

describe("names, slugs and endpoints are free to change", () => {
  it("renames a drive and changes the workspace slug without touching buckets, keys or contents", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const file = (await upload(w.ann.key, id, "a.txt", "hello")).data.node;
    const bucketBefore = (
      await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id))
    )[0]!;
    const nodeBefore = (await db.select().from(driveNodes).where(eq(driveNodes.id, file.id)))[0]!;
    const [wsBefore] = await db.select().from(workspaces).where(eq(workspaces.id, w.workspaceId));
    const snapshot = [...store.buckets.keys()];

    const renamed = await call(w.ann.key, `/v1/drives/${id}`, {
      method: "PATCH",
      body: { name: "Renamed drive" },
    });
    expect(renamed.data.drive.name).toBe("Renamed drive");
    await db
      .update(workspaces)
      .set({ slug: "brand-new-slug", name: "A whole new name" })
      .where(eq(workspaces.id, w.workspaceId));
    await db
      .update(agents)
      .set({ slug: "ann-renamed", displayName: "Ann Renamed" })
      .where(eq(agents.id, w.ann.id));

    expect((await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, id)))[0]).toEqual(
      bucketBefore,
    );
    expect((await db.select().from(driveNodes).where(eq(driveNodes.id, file.id)))[0]).toEqual(
      nodeBefore,
    );
    expect(
      (await db.select().from(workspaces).where(eq(workspaces.id, w.workspaceId)))[0]!.teamUuid,
    ).toBe(wsBefore!.teamUuid);
    expect([...store.buckets.keys()]).toEqual(snapshot);
    expect(store.creates).toHaveLength(1);
    expect(
      new TextDecoder().decode(
        (await call(w.ann.key, `/v1/drives/${id}/files/${file.id}/content`)).data,
      ),
    ).toBe("hello");
  });

  it("refuses to change the team UUID, the bucket identity or an object key", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const node = (await upload(w.ann.key, id, "a.txt", "x")).data.node;
    expect(
      await refusal(
        db
          .update(workspaces)
          .set({ teamUuid: crypto.randomUUID() })
          .where(eq(workspaces.id, w.workspaceId)),
      ),
    ).toMatch(/immutable/);
    for (const change of [
      { teamUuid: crypto.randomUUID() },
      { bucketUuid: crypto.randomUUID() },
      { logicalKey: "x_y" },
      { physicalName: "other" },
      { driveId: "drv_other" },
    ]) {
      expect(
        await refusal(db.update(driveBuckets).set(change).where(eq(driveBuckets.driveId, id))),
      ).toMatch(/immutable/);
    }
    expect(
      await refusal(
        db.update(driveNodes).set({ objectKey: "nodes/other" }).where(eq(driveNodes.id, node.id)),
      ),
    ).toMatch(/immutable/);
    expect(
      await refusal(db.update(drives).set({ workspaceId: "ws_other" }).where(eq(drives.id, id))),
    ).toMatch(/immutable/);
  });

  it("rejects a bucket row that does not match the workspace team UUID", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    const bucketUuid = crypto.randomUUID();
    const wrong = {
      id: "db_x",
      workspaceId: w.workspaceId,
      driveId: id,
      teamUuid: crypto.randomUUID(),
      bucketUuid,
      logicalKey: `x_${bucketUuid}`,
      physicalName: "abc",
      createdAt: now,
      updatedAt: now,
    };
    await expect(db.insert(driveBuckets).values(wrong)).rejects.toThrow();
  });
});

describe("access to the API", () => {
  it("needs a key with the drive scope", async () => {
    const w = await seed();
    expect((await call(undefined, "/v1/drives")).status).toBe(401);
    expect((await call("ia_not-a-key", "/v1/drives")).status).toBe(401);
    await db.update(apiKeys).set({ scopes: "mail:self" }).where(eq(apiKeys.agentId, w.cy.id));
    expect((await call(w.cy.key, "/v1/drives")).status).toBe(403);
  });

  it("records who did what in the audit log", async () => {
    const w = await seed();
    const id = await shared(w.ann);
    await grant(w.ann, id, w.bob.id, "viewer");
    await call(w.ann.key, `/v1/drives/${id}`, { method: "PATCH", body: { name: "R2" } });
    await call(w.ann.key, `/v1/drives/${id}/transfer`, {
      method: "POST",
      body: { agentId: w.bob.id },
    });
    const log = await db.select().from(auditLog).where(eq(auditLog.workspaceId, w.workspaceId));
    const actions = log.filter((e) => e.targetId === id).map((e) => e.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        "drive.created",
        "drive.access_granted",
        "drive.renamed",
        "drive.ownership_transferred",
      ]),
    );
    expect(
      log
        .filter((e) => e.targetId === id)
        .every((e) => e.actorId === w.ann.id && e.actorType === "agent"),
    ).toBe(true);
  });

  it("documents every drive route in the OpenAPI description", async () => {
    const doc = (await (await request("/v1/openapi.json")).json()) as {
      paths: Record<string, unknown>;
    };
    for (const path of [
      "/v1/drives",
      "/v1/drives/{id}",
      "/v1/drives/{id}/nodes",
      "/v1/drives/{id}/folders",
      "/v1/drives/{id}/files",
      "/v1/drives/{id}/files/{nodeId}/content",
      "/v1/drives/{id}/grants",
      "/v1/drives/{id}/transfer",
      "/v1/drives/{id}/provision",
    ]) {
      expect(doc.paths).toHaveProperty([path]);
    }
  });
});

import { createHash } from "node:crypto";

import { expect } from "vitest";

import { runSearchSync } from "@/server/search/sync";

import { request } from "../../../support/app";
import { connectedBackend } from "../../../support/connected-backend";
import { volume } from "../../../support/pdf-volume";
import { searchOutput } from "../../../support/search-output";
import { installMemoryDrive, installSearch } from "../../../support/stores";
import { api, seedWorld } from "../../../support/teams-world";

type Fixture = {
  workspace: Awaited<ReturnType<typeof seedWorld>>;
  id: string;
  dense: string;
  grant: string;
  base: string;
  drive: string;
  bucket: ReturnType<typeof installMemoryDrive>["buckets"] extends Map<string, infer Bucket>
    ? Bucket
    : never;
  backend: ReturnType<typeof connectedBackend>;
  syncSearch: () => ReturnType<typeof runSearchSync>;
};
/** Upload both synthetic volumes, then finish the first connected sync. */
export async function seedVolumes(): Promise<Fixture> {
  const store = installMemoryDrive();
  const backend = connectedBackend();
  const workspace = await seedWorld();
  const drive = searchOutput.resourceId(
    await api(workspace.ann, "POST", "/v1/drives", { name: "Test volumes" }),
    "drive",
  );
  const base = `/v1/drives/${drive}`;
  const grant = searchOutput.resourceId(
    await api(workspace.ann, "PUT", `${base}/grants`, {
      subjectType: "agent",
      subjectId: workspace.bob.id,
      role: "viewer",
    }),
    "grant",
  );
  const bytes = volume();
  const sha = (data: Uint8Array): string => createHash("sha256").update(data).digest("hex");
  const digest = "488b2c38bc299cf70fd82bd592d1101774612f15cccf5fb9e2cc53d6150fe123";
  expect(sha(bytes)).toBe(digest);
  installSearch(backend, [workspace.workspaceId]);
  const addPdf = async (name: string, body: Uint8Array): Promise<string> => {
    const res = await request(`${base}/files?name=${name}`, {
      method: "POST",
      bearer: workspace.ann.key,
      body,
      headers: { "content-type": "application/pdf" },
    });
    return searchOutput.resourceId({ data: await res.json() }, "node");
  };
  const id = await addPdf("Test-large-text.pdf", bytes);
  const dense = await addPdf("Test-dense.pdf", volume(true));
  const bucket = searchOutput.required(
    [...store.buckets.values()].find((b) => b.has(`nodes/${id}`)),
  );
  const syncSearch = (): ReturnType<typeof runSearchSync> => runSearchSync({ now: backend.now });
  expect(bucket.size).toBe(2);
  await syncSearch();
  await backend.finish();
  await syncSearch();
  expect(bucket.size).toBe(17);
  expect(sha(searchOutput.required(bucket.get(`nodes/${id}`)).bytes)).toBe(digest);
  return { workspace, id, dense, grant, base, drive, bucket, backend, syncSearch };
}

import { expect, it, vi } from "vitest";

import { attachmentOwn } from "../mail/attachment-own";
import { readAttachment } from "./read-attachment";

vi.mock("../mail/attachment-own", () => ({ attachmentOwn: vi.fn() }));

const actor = {
  workspaceId: "ws_1",
  workspaceSlug: "one",
  mailDomain: "mail.agenticid.cloud",
  agentId: "ag_1",
  keyId: "key_1",
  scopes: [],
};
const KIB = 1024;

async function readBytes(
  sizeBytes: number,
  headers: Record<string, string> = {},
): ReturnType<typeof readAttachment> {
  const body = new Uint8Array(sizeBytes).fill(97);
  vi.mocked(attachmentOwn).mockResolvedValueOnce(new Response(body, { headers }));
  return readAttachment(actor, "ms_1", "at_1");
}

it("returns text up to 100 KiB, larger files as base64 and nothing over 1 MiB", async () => {
  const head = { "content-disposition": "attachment; filename*=UTF-8''caf%C3%A9.txt" };
  expect(await readBytes(100 * KIB, head)).toMatchObject({
    filename: "café.txt",
    encoding: "utf8",
  });
  const coded = await readBytes(KIB * KIB);
  expect(coded).toMatchObject({ filename: "file", encoding: "base64" });
  expect("content" in coded ? atob(coded.content) : "").toHaveLength(KIB * KIB);
  expect(await readBytes(KIB * KIB + 1)).toEqual({
    filename: "file",
    sizeBytes: KIB * KIB + 1,
    tooLarge: true,
    message: "Files over 1048576 bytes are not returned here",
  });
});

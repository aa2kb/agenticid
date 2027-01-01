import { expect } from "vitest";
import { z } from "zod";

import { call } from "./call";

const attached = z.object({
  message: z.object({
    id: z.string(),
    files: z.array(z.object({ id: z.string(), filename: z.string() })),
  }),
});

/** Verify both decoding paths, including the exact bytes and size of binary files. */
export async function checkAttachments(key: string, recipient: string): Promise<void> {
  const files = [
    { filename: "note.txt", content: btoa("plain note") },
    { filename: "blob.bin", content: btoa(String.fromCodePoint(255, 254, 0, 128)) },
  ];
  const sent = await call(key, "send_email", {
    to: [recipient],
    subject: "Files",
    text: "x",
    attachments: files,
  });
  const { message } = attached.parse(sent.structuredContent);
  const byName = new Map(message.files.map((file) => [file.filename, file.id]));
  const note = await call(key, "get_attachment", {
    id: message.id,
    attachmentId: byName.get("note.txt"),
  });
  expect(note.structuredContent).toMatchObject({
    filename: "note.txt",
    encoding: "utf8",
    content: "plain note",
  });
  const blob = await call(key, "get_attachment", {
    id: message.id,
    attachmentId: byName.get("blob.bin"),
  });
  expect(blob.structuredContent).toMatchObject({
    encoding: "base64",
    content: btoa(String.fromCodePoint(255, 254, 0, 128)),
    sizeBytes: 4,
  });
}

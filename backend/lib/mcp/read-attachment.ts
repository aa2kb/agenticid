import { decodeUtf8 } from "../decode-utf8";
import { encodeBase64 } from "../encode-base64";
import type { Actor } from "../keys/actor";
import { attachmentOwn } from "../mail/attachment-own";

const KIB = 1024;
/** Text files up to this size come back as text, anything else as base64 up to the second limit. */
const TEXT_MAX_BYTES = 100 * KIB;
const MAX_BYTES = KIB * KIB;

type FileHead = { filename: string; sizeBytes: number };
type ToolFile = FileHead &
  ({ encoding: "utf8" | "base64"; content: string } | { tooLarge: true; message: string });

function filenameOf(response: Response): string {
  const disposition = response.headers.get("content-disposition") ?? "";
  const [, name = "file"] = /filename\*=UTF-8''([^;]+)/.exec(disposition) ?? [];
  return decodeURIComponent(name);
}

/** A file of one of the agent's own messages, as JSON can carry it. */
export async function readAttachment(
  actor: Actor,
  messageId: string,
  attachmentId: string,
): Promise<ToolFile> {
  const response = await attachmentOwn(actor, messageId, attachmentId);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const head = { filename: filenameOf(response), sizeBytes: bytes.length };
  if (bytes.length > MAX_BYTES) {
    const message = `Files over ${MAX_BYTES} bytes are not returned here`;
    return { ...head, tooLarge: true, message };
  }
  const text = bytes.length <= TEXT_MAX_BYTES ? decodeUtf8(bytes, { keepMark: false }) : null;
  return text === null
    ? { ...head, encoding: "base64", content: encodeBase64(bytes) }
    : { ...head, encoding: "utf8", content: text };
}

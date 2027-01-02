import type { SendInput } from "../api/mail-schemas";
import { ApiProblemError } from "../api/problem";
import { decodeBase64 } from "../decode-base64";
import { MAX_ATTACHMENT_BYTES } from "./limits";
import type { MailFileContent } from "./mail-file";

const MIB = 1024 * 1024;

const invalidFiles = (reason: string): ApiProblemError =>
  new ApiProblemError(400, "invalid_request", `attachments: ${reason}`);

function decodeFile({
  filename,
  contentType,
  content,
}: SendInput["attachments"][number]): MailFileContent {
  const binary = decodeBase64(content.replaceAll(/\s+/g, ""));
  if (binary === null) throw invalidFiles(`${filename} is not valid base64`);
  const type = contentType?.trim() ?? "";
  return {
    filename,
    contentType: type === "" ? "application/octet-stream" : type,
    content: Uint8Array.from(binary, (char) => char.codePointAt(0) ?? 0),
  };
}

/** The files of a request as bytes. Refuses a file that is not base64, and files that are too large together. */
export function decodeFiles(list: SendInput["attachments"]): MailFileContent[] {
  const files = list.map((file) => decodeFile(file));
  const total = files.reduce((sum, { content }) => sum + content.byteLength, 0);
  if (total > MAX_ATTACHMENT_BYTES) {
    throw invalidFiles(`at most ${MAX_ATTACHMENT_BYTES / MIB} MiB in all`);
  }
  return files;
}

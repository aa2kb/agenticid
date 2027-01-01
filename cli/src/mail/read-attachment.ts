import { writeBase64 } from "../output/write-base64";
import { readUserFile } from "../read-user-file";
import type { Io } from "../types";
import { readFileType } from "./file-types";

type Attachment = { filename: string; contentType: string | undefined; content: string };

/** Reads a file of this computer to send along with a message. */
export async function readAttachment(io: Io, path: string): Promise<Attachment> {
  const bytes = await readUserFile(io, path);
  const filename = path.split("/").at(-1) ?? path;
  return { filename, contentType: readFileType(filename), content: writeBase64(bytes) };
}

import { encodeFile } from "./encode-file";
import type { EncodedFile } from "./encode-file";
import type { Who } from "./model";
import { openFile } from "./open-file";
import type { FileQuery } from "./open-file";
import { FILE_ENCODINGS } from "./schemas";

/** A file larger than this is described but not returned: clone to read it. */
const FILE_LIMIT = 1_048_576;
const [TEXT] = FILE_ENCODINGS;

export type ReadFile = {
  path: string;
  ref: string;
  commit: string;
  size: number;
  truncated: boolean;
  encoding: EncodedFile["encoding"];
  content: string | null;
};

/** One file with its content, for an answer in JSON. */
export async function readFile(who: Who, repoId: string, query: FileQuery): Promise<ReadFile> {
  const { blob, ...file } = await openFile(who, repoId, query);
  const size = blob.size;
  if (size > FILE_LIMIT) {
    return { ...file, size, truncated: true, encoding: TEXT, content: null };
  }
  const encoded = encodeFile(new Uint8Array(await blob.arrayBuffer()));
  return { ...file, size, truncated: false, ...encoded };
}

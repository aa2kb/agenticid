import { ApiProblemError } from "../api/problem";
import { MAX_FILE_BYTES } from "./limits";

/** Refuses a file that is larger than a drive takes. */
export function checkFileSize(bytes: number): void {
  if (bytes > MAX_FILE_BYTES) {
    const message = `Files can be up to ${MAX_FILE_BYTES / 1024 / 1024} MiB`;
    throw new ApiProblemError(413, "file_too_large", message);
  }
}

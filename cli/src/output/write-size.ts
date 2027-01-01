const KIB = 1024;
const MIB = 1_048_576;

/** Writes a size in bytes for a person, or nothing when it is not known. */
export function writeSize(bytes: number | null): string {
  if (bytes === null) return "";
  if (bytes < KIB) return `${bytes} B`;
  if (bytes < MIB) return `${(bytes / KIB).toFixed(1)} KiB`;
  return `${(bytes / MIB).toFixed(1)} MiB`;
}

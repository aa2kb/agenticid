/** The files and folders at the repo root that hold the given files, sorted and each once. */
export function listRootItems(files: readonly string[]): readonly string[] {
  return [...new Set(files.map((file) => file.replace(/\/.*$/su, "")))].toSorted();
}

import { ApiProblemError } from "../api/problem";

/** The names in a path, without empty ones: `/src//lib/` is `src`, `lib`. */
export function pathParts(path: string): string[] {
  const parts = path.split("/").filter((part) => part !== "");
  if (parts.some((part) => part === "." || part === "..")) {
    throw new ApiProblemError(422, "invalid_path", "The path cannot contain . or ..");
  }
  return parts;
}

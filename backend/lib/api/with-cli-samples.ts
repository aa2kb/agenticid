import type { ApiDocument } from "./api-document";
import { CLI_SAMPLES } from "./cli-samples";

const METHODS = ["get", "post", "put", "patch", "delete"] as const;
const SAMPLES: ReadonlyMap<string, readonly string[]> = new Map(Object.entries(CLI_SAMPLES));

/** Adds `x-codeSamples` (language "Shell", label "AgenticID CLI") to every operation that has a CLI sample. */
export function withCliSamples(doc: ApiDocument): ApiDocument {
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    for (const method of METHODS) {
      const lines = SAMPLES.get(`${method.toUpperCase()} ${path}`);
      const operation = item[method];
      if (operation && lines) {
        operation["x-codeSamples"] = [
          { lang: "Shell", label: "AgenticID CLI", source: lines.join("\n") },
        ];
      }
    }
  }
  return doc;
}

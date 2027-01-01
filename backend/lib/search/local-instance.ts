import { createCollector } from "./collect";
import { localBackend } from "./local";
import type { LocalBackend } from "./local";

// oxlint-disable-next-line standard/no-global-state -- The one place that keeps the built-in matcher's index in memory between requests; it is made again when missing
let instance: LocalBackend | undefined;

/** The built-in matcher of this Worker, with the index it has already built. */
export function localInstance(): LocalBackend {
  instance ??= localBackend(createCollector());
  return instance;
}

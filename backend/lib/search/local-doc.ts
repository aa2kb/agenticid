import type { IndexSpec } from "./types";

/** One item as the built-in matcher keeps it. */
export type LocalDoc = {
  key: string;
  text: string;
  at: number | null;
  metadata: Record<string, string>;
};
/** Reads the documents of an index from the app's own stores. */
export type Collector = (spec: IndexSpec) => Promise<LocalDoc[]>;

import { LIMITS } from "./limits";

/** A bare name suggested from a label typed in the console. */
export const nameFromLabel = (label: string): string =>
  label
    .normalize("NFKD")
    .replaceAll(/[\u0300-\u036F]/g, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replace(/^[^a-z]+/, "")
    .replaceAll(/_+$/g, "")
    .slice(0, LIMITS.nameMax);

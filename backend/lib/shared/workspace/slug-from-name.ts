import { SLUG_MAX } from "./limits";

/** A starting address from the typed name: "Acme Labs" → "acme-labs". */
export const slugFromName = (name: string): string =>
  name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/, "");

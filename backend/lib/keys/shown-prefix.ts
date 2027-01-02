import { KEY_PREFIX } from "./has-key-prefix";

const SHOWN_CHARACTERS = 6;

/** What may be shown later to recognise a key. */
export const shownPrefix = (secret: string): string =>
  secret.slice(0, KEY_PREFIX.length + SHOWN_CHARACTERS);

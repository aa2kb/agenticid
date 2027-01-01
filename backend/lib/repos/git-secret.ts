const PREFIX = "ia_git_";
const SHOWN = PREFIX.length + 6;
const BYTES = 32;

/** The secret of a Git token: 32 random bytes after a prefix. Only its SHA-256 is stored. */
export const gitSecret = {
  generate(): string {
    const bytes = crypto.getRandomValues(new Uint8Array(BYTES));
    const encoded = btoa(Array.from(bytes, (byte) => String.fromCodePoint(byte)).join(""));
    return PREFIX + encoded.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  },
  /** Whether a text can be a Git token at all. */
  looksRight: (secret: string): boolean => secret.startsWith(PREFIX),
  /** What may be shown later to recognise a token. */
  shown: (secret: string): string => secret.slice(0, SHOWN),
} as const;

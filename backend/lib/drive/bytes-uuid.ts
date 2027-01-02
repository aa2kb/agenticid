const LAST_GROUP = 20;

/** The lower-case UUID that 16 bytes stand for. */
export function bytesUuid(bytes: Uint8Array): string {
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, LAST_GROUP),
    hex.slice(LAST_GROUP),
  ].join("-");
}

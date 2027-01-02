import { BASE32_ALPHABET, BITS_PER_CHARACTER } from "./base32-alphabet";

const LAST_FIVE_BITS = 0b1_1111;

/** RFC 4648 Base32, lower case, no padding: 16 bytes become 26 characters. */
export function base32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= BITS_PER_CHARACTER) {
      bits -= BITS_PER_CHARACTER;
      out += BASE32_ALPHABET[(value >>> bits) & LAST_FIVE_BITS];
    }
  }
  if (bits === 0) return out;
  return out + BASE32_ALPHABET[(value << (BITS_PER_CHARACTER - bits)) & LAST_FIVE_BITS];
}

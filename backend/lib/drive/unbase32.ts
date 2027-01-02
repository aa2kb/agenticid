import { BASE32_ALPHABET, BITS_PER_CHARACTER } from "./base32-alphabet";

/** The bytes a lower-case Base32 text stands for. Throws on any other character. */
export function unbase32(text: string): Uint8Array {
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of text) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) throw new Error("Not a Base32 string");
    value = (value << BITS_PER_CHARACTER) | index;
    bits += BITS_PER_CHARACTER;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 255);
    }
  }
  return Uint8Array.from(bytes);
}

import { z } from "zod";

/** The text under `key` in an answer; the test fails when it is missing. */
export function textAt(answer: unknown, key: string): string {
  return z.string().parse(z.record(z.string(), z.unknown()).parse(answer)[key]);
}

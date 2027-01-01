import type { Context } from "../types";
import { writeJson } from "./write-json";

/** Prints an answer: as JSON, or in words for a person. */
export function showAnswer({ io, json }: Context, answer: unknown, describe: () => string): void {
  io.out(json ? writeJson(answer) : describe());
}

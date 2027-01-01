import { hasValues } from "../flags/has-values";
import { readFilledText } from "../flags/read-filled-text";
import type { Context } from "../types";

type GivenAvatar = Record<"shape" | "eyes" | "color", string | undefined>;

/** Reads the avatar the flags describe, or undefined when there is none. */
export function readAvatar(context: Context): GivenAvatar | undefined {
  const avatar = {
    shape: readFilledText(context, "avatar-shape"),
    eyes: readFilledText(context, "avatar-eyes"),
    color: readFilledText(context, "avatar-color"),
  };
  return hasValues(avatar) ? avatar : undefined;
}

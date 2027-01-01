import { usageError } from "../flags/usage-error";
import type { Context } from "../types";

const LINK = /\/rsvp\/(?<token>[\w-]+)\/?(?:[?#].*)?$/u;
const TOKEN = /^[\w-]+$/u;

/** Reads the token of a guest's link, whether the whole link or only the token was given. */
export function readGuestToken({ parsed }: Context): string {
  const given = parsed.positionals[0] ?? "";
  const token = LINK.exec(given)?.groups?.token;
  if (token !== undefined) return token;
  if (TOKEN.test(given)) return given;
  throw usageError("Give the answer link from the invitation email, or its token");
}

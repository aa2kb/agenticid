import PostalMime from "postal-mime";
import { storage } from "void/storage";

import { logFailure } from "../log-failure";
import { readableText } from "./readable-text";

/** The text of a stored received message; empty when the mail is missing or cannot be read. */
export async function bodyText(rawKey: string): Promise<string> {
  const object = await storage.get(rawKey);
  if (!object) return "";
  try {
    return await readableText(await PostalMime.parse(await object.arrayBuffer()));
  } catch (error) {
    logFailure("A received message could not be read")(error);
    return "";
  }
}

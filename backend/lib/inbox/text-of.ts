import { storage } from "void/storage";
import { z } from "zod";

import { logFailure } from "../log-failure";
import { bodyText } from "./body-text";
import { readableText } from "./readable-text";
import type { MessageRow } from "./select-messages";

const sentRecord = z.object({ text: z.string().nullish(), html: z.string().nullish() });

/** The text of a stored message, sent or received: a sent one is a JSON record. Never HTML. */
export async function textOf(row: Pick<MessageRow, "direction" | "rawKey">): Promise<string> {
  if (row.direction === "in") return bodyText(row.rawKey);
  const object = await storage.get(row.rawKey);
  if (!object) return "";
  try {
    const record = new TextDecoder().decode(await object.arrayBuffer());
    return await readableText(sentRecord.parse(JSON.parse(record)));
  } catch (error) {
    logFailure("A sent message could not be read")(error);
    return "";
  }
}

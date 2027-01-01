import { readFilledText } from "../flags/read-filled-text";
import { readList } from "../flags/read-list";
import { readUserFile } from "../read-user-file";
import type { Context } from "../types";
import { readAttachment } from "./read-attachment";
import { readMessageText } from "./read-message-text";

type MessageBody = {
  text: string;
  html: string | undefined;
  attachments: Awaited<ReturnType<typeof readAttachment>>[] | undefined;
};

async function readHtml(context: Context): Promise<string | undefined> {
  const path = readFilledText(context, "html-file");
  if (path === undefined) return undefined;
  const html = new TextDecoder().decode(await readUserFile(context.io, path));
  return html === "" ? undefined : html;
}

/** Reads what a message says: its text, its HTML version and its files. */
export async function readMessageBody(context: Context): Promise<MessageBody> {
  const text = await readMessageText(context);
  const html = await readHtml(context);
  const paths = readList(context, "attach");
  const attachments = await Promise.all(
    paths.map(async (path) => readAttachment(context.io, path)),
  );
  return { text, html, attachments: attachments.length > 0 ? attachments : undefined };
}

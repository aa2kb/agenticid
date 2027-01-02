import { htmlToText } from "../mail/html-text";

export const MAX_BODY_CHARS = 100_000;

type Body = { text?: string | null | undefined; html?: string | null | undefined };

/** A mail's plain text, or the words of its HTML when it has none. Never the HTML itself. */
export async function readableText({ text, html }: Body): Promise<string> {
  const plain = text?.trim() ?? "";
  const readable = plain === "" ? await htmlToText(html ?? "") : plain;
  return readable.slice(0, MAX_BODY_CHARS);
}

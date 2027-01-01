import { z } from "zod";

const refusal = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

/** What an answer says: `ok`, or the status, the code and the text of the refusal. */
export function refusalIn(answer: { status: number; ok: boolean; data: unknown }): string {
  if (answer.ok) return "ok";
  const { code, message } = refusal.parse(answer.data).error;
  return `${answer.status} ${code}: ${message}`;
}

import { z } from "zod";

import { rpc } from "./rpc";

const entry = z.object({ type: z.literal("text"), text: z.string() });
const envelope = z.object({
  result: z.object({
    isError: z.boolean(),
    content: z.tuple([entry]).rest(entry),
    structuredContent: z.unknown().optional(),
  }),
});

/** Check the shared envelope without filtering fields in the tool-specific payload. */
export async function call(
  key: string,
  name: string,
  args: unknown = {},
): Promise<z.infer<typeof envelope>["result"]> {
  const response = await rpc(key, {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name, arguments: args },
  });
  return envelope.parse(response.body).result;
}

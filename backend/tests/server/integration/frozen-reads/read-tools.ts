import { expect } from "vitest";

import { tools } from "@/server/mcp/tools";

import { request } from "../../../support/app";
import type { Fixture } from "./seed";

/** Exercise every tool marked read-only. A newly marked tool requires its own arguments. */
export async function readTools({ key, message, attachmentId, ref }: Fixture): Promise<number> {
  const args: Record<string, object> = {
    whoami: {},
    list_messages: {},
    get_message: { id: message },
    list_threads: {},
    get_thread: { id: message },
    get_attachment: { id: message, attachmentId },
    search: { query: "invoice" },
    resolve_item: { ref },
    list_item_comments: { ref },
  };
  const readers = tools.filter((tool) => tool.annotations.readOnlyHint);
  for (const { name } of readers) {
    expect(args[name], name).toBeDefined();
    const res = await request("/mcp", {
      method: "POST",
      bearer: key,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "tools/call",
        id: 1,
        params: { name, arguments: args[name] },
      }),
    });
    expect(await res.json(), name).toMatchObject({ result: { isError: false } });
  }

  return readers.length;
}

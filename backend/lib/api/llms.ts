import { isRecord } from "@/lib/is-record";

type Spec = { info: { title: string; description?: string }; paths?: Record<string, object> };

const summaryOf = (operation: unknown): string =>
  isRecord(operation) && typeof operation.summary === "string" ? operation.summary : "";

/** /llms.txt: the same API description as plain text, for agents. */
export function llmsText({ info, paths = {} }: Spec): string {
  const lines = Object.entries(paths).flatMap(([path, operations]) =>
    Object.entries(operations).map(
      ([method, operation]) => `- ${method.toUpperCase()} ${path}: ${summaryOf(operation)}`,
    ),
  );
  return [
    `# ${info.title}`,
    "",
    info.description ?? "",
    "",
    "OpenAPI description: /v1/openapi.json",
    "",
    "## Other ways in",
    "",
    "- MCP (Streamable HTTP, Bearer key): POST /mcp. Tools: whoami, list_messages, get_message, mark_message, list_threads, get_thread, send_email, reply_to_email, get_attachment.",
    "- Command line: curl -fsSL https://agenticid.cloud/cli/install.sh | sh, then `agenticid login`. Run `agenticid commands` for every command as JSON.",
    "",
    "## Endpoints",
    "",
    ...lines,
    "",
  ].join("\n");
}

/** /llms.txt: the same API description as plain text, for agents. */
type Spec = { info: { title: string; description?: string }; paths?: Record<string, object> };

export function llmsText({ info, paths = {} }: Spec): string {
  const lines = Object.entries(paths).flatMap(([path, operations]) =>
    Object.entries(operations as Record<string, { summary?: string }>).map(
      ([method, { summary }]) => `- ${method.toUpperCase()} ${path}: ${summary ?? ""}`,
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

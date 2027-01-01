import { isOn } from "../../flags/is-on";
import { readText } from "../../flags/read-text";
import { usageError } from "../../flags/usage-error";
import { showAnswer } from "../../output/show-answer";
import { writeJson } from "../../output/write-json";
import type { Command, Context } from "../../types";

type Snippets = Record<"openbot" | "claude-code" | "json", unknown>;

function writeSnippets(url: string, key: string): Snippets {
  const headers = { Authorization: `Bearer ${key}` };
  return {
    openbot: {
      name: "agenticid",
      url,
      headers,
      note: "Save it as an MCP server in OpenBot (save_mcp_server) with this Authorization header",
    },
    "claude-code": `claude mcp add --transport http agenticid ${url} --header "Authorization: Bearer ${key}"`,
    json: { mcpServers: { agenticid: { type: "http", url, headers } } },
  };
}

function readSnippets(context: Context): [name: string, snippet: unknown][] {
  const saved = isOn(context, "with-key") ? context.key : null;
  const snippets = writeSnippets(`${context.apiUrl}/mcp`, saved ?? "<your AgenticID key>");
  const format = readText(context, "format") ?? "all";
  const chosen = Object.entries(snippets).filter(([name]) => format === "all" || name === format);
  if (chosen.length === 0) throw usageError("--format is openbot, claude-code or json");
  return chosen;
}

function drawSnippet(name: string, snippet: unknown): string {
  const text = typeof snippet === "string" ? `${snippet}\n` : writeJson(snippet);
  return `# ${name}\n${text}`;
}

/** `agenticid mcp config`. */
export const mcpConfig: Command = {
  path: ["mcp", "config"],
  summary: "Print how to connect an agent to its inbox over MCP",
  example: "agenticid mcp config --format claude-code",
  positionals: [],
  flags: [
    {
      name: "format",
      type: "string",
      description: "openbot, claude-code or json (default: all)",
    },
    {
      name: "with-key",
      type: "boolean",
      description: "Put your saved key in the snippet instead of a placeholder",
    },
  ],
  run: (context) => {
    const snippets = readSnippets(context);
    showAnswer(context, Object.fromEntries(snippets), () =>
      snippets.map(([name, snippet]) => drawSnippet(name, snippet)).join("\n"),
    );
  },
};

/** MCP also checks each tool in a batch before dispatch. Git fetch is a read over POST. */
export function blocksWrite(method: string, path: string): boolean {
  if (method === "HEAD" || method === "GET" || method === "OPTIONS") return false;
  const isGitFetch = path.startsWith("/git/") && path.endsWith("/git-upload-pack");
  return !(method === "POST" && (path === "/mcp" || isGitFetch));
}

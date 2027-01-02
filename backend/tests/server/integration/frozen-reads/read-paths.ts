import { apiDocument } from "@/server/api/api-document";

import type { Fixture } from "./seed";

function withQuery(url: string, ref: string): string {
  if (url.endsWith("/search")) {
    return `${url}?query=invoice${url.startsWith("/api/") ? "&agent=boss" : ""}`;
  }
  if (url.includes("/items/")) return `${url}?ref=${encodeURIComponent(ref)}`;
  if (/^\/api\/(drives|databases|tasks)$/.test(url)) return `${url}?agent=boss`;
  if (url.includes("/repos/") && /\/(content|file)$/.test(url)) return `${url}?path=readme`;
  if (url.endsWith("/events")) return `${url}?from=2026-12-10&to=2026-12-20`;
  if (url.endsWith("/availability")) return `${url}?slug=test-check`;
  return url;
}

function fillPath(pattern: string, data: Fixture): string {
  const {
    database,
    team,
    agentId,
    repo,
    drive,
    list,
    task,
    event,
    message,
    nodeId,
    attachmentId,
    row,
    ref,
  } = data;
  const ids: Record<string, string> = {
    databases: database,
    teams: team,
    agents: agentId,
    repos: repo,
    drives: drive,
    lists: list,
    tasks: task,
    events: event,
    messages: message,
    threads: message,
  };
  const values: Record<string, string> = {
    nodeId,
    attachmentId,
    row,
    table: "requests",
    field: "title__text",
    slug: "boss",
    ref,
  };

  const url = pattern.replaceAll(/\{(\w+)\}/g, (_match, key: string, index: number) => {
    if (key !== "id") return values[key] ?? "missing";
    const kind =
      pattern
        .slice(0, index - 1)
        .split("/")
        .at(-1) ?? "";
    return ids[kind] ?? "missing";
  });
  return withQuery(url, ref);
}

/** Expand native and mirrored routes against the entire OpenAPI read surface. */
export function readPaths(data: Fixture): {
  count: number;
  targets: (route: string, pattern: string) => string[];
} {
  const paths = Object.entries(apiDocument().paths ?? {})
    .filter(([, definition]) => definition.get)
    .map(([path]) => fillPath(path, data));
  const mirrors = paths
    .filter((path) =>
      /^\/v1\/(teams|agents|tasks|databases|drives|repos|invitations|items|workspace|calendar|search)\b/.test(
        path,
      ),
    )
    .map((path) => `${path.replace("/v1/", "/api/")}${path.includes("?") ? "&" : "?"}agent=boss`);

  function targets(route: string, pattern: string): string[] {
    if (pattern === "/v1/*") return [...paths, "/v1/openapi.json"];
    if (pattern === "/git/*") {
      return [`/git/${data.repo}/paused.git/info/refs?service=git-upload-pack`];
    }
    if (pattern.includes("*")) {
      const base = pattern.split("/*")[0] ?? "";
      const matching = mirrors.filter((path) => path.startsWith(`${base}/`));
      if (matching.length > 0) return matching;
    }
    const template = route
      .replaceAll(/\[\.\.\.\w+\]/g, "agent/boss")
      .replaceAll(/\[(\w+)\]/g, "{$1}");
    return [fillPath(template, data)];
  }
  return { count: paths.length, targets };
}

import { hashFile } from "../console-files/hash-file.ts";
import fingerprints from "./fingerprints.json" with { type: "json" };

const vendors =
  /[@]reui\b|@react-?bits(?:-pro|-starter)?\b|(?:pro\.)?reactbits\.dev|reui\.io\/(?:r|registry)|reui[-_ ](?:premium|ultimate|pro)|reui\.io\/(?:premium|blocks)|react[-_ ]?bits[-_ ]pro|(?:templates?|components\/adapted)\/(?:genai|agentframe)\b/i;

const interfacePath =
  /(^|\/)(ui-(registry|adapted)\.json|components\.json|reui(-premium)?|react-?bits(-pro|-starter)?|pikaicons\.json|src\/(templates|reui|hooks)|components\/(adapted|blocks|icons|ui)|ports?\/agentframe)(\/|$)/i;

const docsViews: ReadonlySet<string> = new Set([
  "docs/src/app/(docs)/layout.tsx",
  "docs/src/app/global.css",
  "docs/src/components/create-page-link.tsx",
  "docs/src/components/docs-article.tsx",
  "docs/src/components/docs-provider.tsx",
  "docs/src/components/mdx-card.tsx",
  "docs/src/components/not-found-page.tsx",
  "docs/src/components/root-layout.tsx",
  "docs/src/components/search-dialog.tsx",
  "docs/src/components/site-header.tsx",
]);

const isCompiled = (path: string): boolean =>
  path.startsWith("frontend/") && !path.split("/").includes("..");

const isUnknownView = (path: string): boolean =>
  /\.(tsx|jsx|css|vue|svelte)$/i.test(path) && !docsViews.has(path);

const isConsolePage = (path: string): boolean =>
  path.startsWith("backend/pages/") && !path.endsWith(".server.ts");

const isInterface = (path: string): boolean =>
  interfacePath.test(path) || isUnknownView(path) || isConsolePage(path);

/** True when the bytes, or the text without its spacing, are a file on the private inventory. */
function isRegistered(bytes: Buffer, text: string): boolean {
  const compact = text.replaceAll(/\s+/g, "");
  return [hashFile(bytes), hashFile(compact)].some((hash) => fingerprints.includes(hash));
}

/** Why a file may not be in the public repo, or undefined when it may. */
export function findViolation(file: string, bytes: Buffer): string | undefined {
  const path = file.replaceAll("\\", "/");
  if (isCompiled(path)) return undefined;
  if (isInterface(path)) return "interface source";
  const text = bytes.toString("utf8");
  if (vendors.test(path) || vendors.test(text)) return "registry identifier";
  return isRegistered(bytes, text) ? "registered file" : undefined;
}

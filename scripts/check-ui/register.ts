// Pins one item's files in ui-registry.json after `pnpm run ui:add` installed it from the registry (clean install).
// Usage (scripts/ui-add.sh): node scripts/check-ui/register.ts snapshot <file>                            → hashes of src/ before
//                            node scripts/check-ui/register.ts record <file> <log> <item> <revision> <cli>
//                            node scripts/check-ui/register.ts pin-theme <stock styles.css> <cli>
// Licensed template (no CLI):  node scripts/check-ui/register.ts pin-template <genai|agentframe> <licensed archive>
// Only the files the CLI lists are pinned (registry CLI "  - src/…", pikaicons "+ src/…" or "~ src/…"): ui-add.sh passes
// --overwrite, so each is the registry's own content. A file that changed but was not listed is reported and never
// pinned (working files are never re-pinned). Reinstalling an item replaces its entry.
// The theme (src/styles.css) is re-pinned after an install only if it was stock before it, so a hand edit can never
// be laundered through ui:add. pin-theme pins a project's first stock theme from a clean registry-tool `init` output.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readComponentsJson, readRegistry, sourceFiles } from "./cli.ts";
import { pinHash, BASE_STYLE, TEMPLATES, THEME_FILE, THEME_ITEM, type Registry, type RegistryItem } from "./rules.ts";

const root = join(import.meta.dirname, "..", "..");

function hashes(): Record<string, string> {
  return Object.fromEntries([...sourceFiles()].filter(([f]) => f.startsWith("src/")).map(([f, content]) => [f, pinHash(f, content)]));
}

/** Project files the CLI lists: registry CLI "  - src/components/ui/button.tsx", pikaicons "+ src/components/icons/x.tsx  XIcon". */
export function listedFiles(log: string): string[] {
  const files = [...log.matchAll(/^\s*[-+~]\s+(src\/\S+)(?:\s|$)/gm)].map((m) => m[1]!);
  return [...new Set(files)].filter((f) => f !== "src/styles.css").sort();
}

/** Files that are new or whose content changed between two snapshots. */
export function changedFiles(before: Record<string, string>, after: Record<string, string>): string[] {
  return Object.keys(after)
    .filter((f) => before[f] !== after[f] && !/\.test\.tsx?$/.test(f) && f !== "src/styles.css")
    .sort();
}

/** Where an item comes from: the ReUI base style, or its registry URL from components.json with the name filled in. */
export function itemSource(item: string, componentsJson: string | undefined): string {
  if (item.startsWith("reui-base/")) return `reui-base:${BASE_STYLE}/${item.slice("reui-base/".length)}`;
  const template = TEMPLATES.find((t) => t.item === item);
  if (template) return `reactbits-pro:templates/${template.reactBitsName} (licensed download; ports listed in ${template.doc})`;
  if (item.startsWith("pikaicons/")) return `pikaicons:${item.slice("pikaicons/".length)}`;
  const slash = item.indexOf("/");
  const [registry, name] = [item.slice(0, slash), item.slice(slash + 1)];
  const entry = (JSON.parse(componentsJson ?? "{}").registries ?? {})[registry] as string | { url?: string } | undefined;
  const url = typeof entry === "string" ? entry : entry?.url;
  if (!url) throw new Error(`${registry} is not in components.json`);
  return url.replace("{style}", BASE_STYLE).replace("{name}", name);
}

/** Pin `listed` under `item`, replacing its entry; a file another item already owns stays there with its new hash. */
export function pin(registry: Registry, item: string, meta: Omit<RegistryItem, "files">, listed: string[], after: Record<string, string>): Registry {
  const next: Registry = structuredClone(registry);
  const owners = new Map(
    Object.entries(next).flatMap(([name, entry]) => (name === item ? [] : Object.keys(entry.files).map((f) => [f, name] as const))),
  );
  const files: Record<string, string> = {};
  for (const f of listed) {
    const owner = owners.get(f);
    if (owner) next[owner]!.files[f] = after[f]!;
    else files[f] = after[f]!;
  }
  next[item] = { ...meta, files };
  return Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
}

/** After an install: re-pin the theme if it was stock before and the install changed it (item cssVars). */
export function repinTheme(registry: Registry, before: string | undefined, after: string | undefined, cli: string): { registry: Registry; note?: string } {
  const pinned = registry[THEME_ITEM]?.files[THEME_FILE];
  if (after === undefined || after === before) return { registry };
  if (pinned === undefined || before !== pinned)
    return { registry, note: `not pinned: ${THEME_FILE} changed, but it was not the stock theme before this install` };
  return { registry: { ...registry, [THEME_ITEM]: themeEntry(after, cli) } };
}

export function themeEntry(hash: string, cli: string): RegistryItem {
  const source = `init (${BASE_STYLE}) + cssVars of installed items`;
  return { source, revision: hash, cli, installed: new Date().toISOString().slice(0, 10), files: { [THEME_FILE]: hash } };
}

if (import.meta.main) {
  const [command, file, log, item, revision, cli] = process.argv.slice(2);
  if (command === "pin-theme" && file && log) {
    const stock = pinHash(THEME_FILE, readFileSync(file, "utf8"));
    const current = pinHash(THEME_FILE, readFileSync(join(root, THEME_FILE), "utf8"));
    const registry = { ...readRegistry(), [THEME_ITEM]: themeEntry(stock, log) };
    writeFileSync(join(root, "ui-registry.json"), `${JSON.stringify(registry, null, 2)}\n`);
    console.log(`Pinned the stock theme${stock === current ? "" : `; ${THEME_FILE} differs from it (baseline or restore it)`}`);
  }
  if (command === "pin-template" && file && log) {
    const template = TEMPLATES.find((t) => t.reactBitsName === file);
    if (!template) throw new Error(`Unknown template ${file}; one of ${TEMPLATES.map((t) => t.reactBitsName).join(", ")}`);
    const after = hashes();
    const listed = Object.keys(after).filter((f) => f.startsWith(template.dir)).sort();
    const archive = createHash("sha256").update(readFileSync(log)).digest("hex");
    const meta = { source: itemSource(template.item, undefined), revision: `sha256:${archive}`, cli: template.archive, installed: new Date().toISOString().slice(0, 10) };
    writeFileSync(join(root, "ui-registry.json"), `${JSON.stringify(pin(readRegistry(), template.item, meta, listed, after), null, 2)}\n`);
    console.log(`Pinned ${listed.length} file(s) for ${template.item} in ui-registry.json`);
  }
  if (command === "snapshot" && file) writeFileSync(file, JSON.stringify(hashes()));
  if (command === "record" && file && log && item && revision && cli) {
    const before = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
    const after = hashes();
    const listed = listedFiles(readFileSync(log, "utf8")).filter((f) => f in after);
    if (listed.length === 0) throw new Error(`The registry CLI listed no files for ${item}; nothing pinned`);
    for (const f of changedFiles(before, after).filter((f) => !listed.includes(f)))
      console.warn(`not pinned (changed, but not installed by ${item}): ${f}`);
    const meta = { source: itemSource(item, readComponentsJson()), revision, cli, installed: new Date().toISOString().slice(0, 10) };
    const theme = repinTheme(pin(readRegistry(), item, meta, listed, after), before[THEME_FILE], after[THEME_FILE], cli);
    if (theme.note) console.warn(theme.note);
    writeFileSync(join(root, "ui-registry.json"), `${JSON.stringify(theme.registry, null, 2)}\n`);
    console.log(`Pinned ${listed.length} file(s) for ${item} in ui-registry.json`);
  }
}

/**
 * UI rules (guidelines/ui-components.md in the UI guidelines; AGENTS.md "UI").
 * - The UI is built only from stock ReUI items (components, blocks, Ultimate icons; on the stock ReUI base
 *   primitives they build on), stock React Bits Pro blocks/components and Pikaicons, installed with `pnpm run ui:add`.
 *   ui-registry.json pins every installed file to its SHA-256: no edits.
 * - Stock means as shipped (design system v1.8): colours, fonts, spacing, radii, borders, shadows, effects and motion.
 *   The theme (src/styles.css) is pinned too: only the registry tool's `init` and the cssVars of installed items write it.
 * - Our own code (pages/, the rest of src/) only composes them inside plain layout wrappers and passes content, data,
 *   links, accessible names and handlers through their supported inputs.
 * - Owned by the Software Architect (rule and design); gate agreed with the DevSecOps Architect: offline, no registry fetch, no key.
 * Pure functions: scripts/check-ui/cli.ts reads the files, scripts/check-ui/register.ts writes the registry.
 */
import { createHash } from "node:crypto";

export type Violation = { file: string; line: number; message: string };

/**
 * ui-registry.json, written only by `pnpm run ui:add` from a clean install with the pinned registry CLI (install tool only):
 * { "<item>": { source, revision, cli, installed, files: { "<file>": "<sha256 of the file as installed, LF line ends>" } } }.
 * `revision` is the SHA-256 of the registry item JSON (the CLI's `view <item>`) at install time.
 */
export type RegistryItem = { source: string; revision: string; cli: string; installed: string; files: Record<string, string> };
export type Registry = Record<string, RegistryItem>;

/**
 * Approved sources (the maintainer, 2026-12-08): ReUI throughout (`@reui`: components, blocks and ReUI Ultimate icons), React
 * Bits Pro (`@reactbits-pro`) for styles, landing pages, animation and visual accents, and the stock ReUI base components
 * primitives on Base UI (base-nova; the maintainer 2026-12-08) that ReUI builds on. the owner's blocks-first rule (2026-12-08) adds React
 * Bits components (`@reactbits-starter`, `-tw` variant) and free React Bits (`@react-bits`, `-TS-TW` variant). Only the maintainer
 * can add a registry; the Software Architect reviews it and the DevSecOps Architect is told.
 */
export const BASE_STYLE = "base-nova";
export const APPROVED_REGISTRIES: Record<string, string> = {
  "@reactbits-pro": "https://pro.reactbits.dev/api/r/pro/{name}.json",
  "@reui": "https://reui.io/r/{style}/{name}.json",
  "@reactbits-starter": "https://pro.reactbits.dev/api/r/starter/{name}.json",
  "@react-bits": "https://reactbits.dev/r/{name}.json",
};
/** One ReUI Ultimate icon: `@reui/icons/default/<style>/<name>` (never the `all` bundle). */
const REUI_ICON = /^@reui\/icons\/default\/[a-z]+\/(?!all$)[a-z0-9-]+$/;
/**
 * AgenticID only: the licensed templates, pinned (an item name, its folder, the ports document, the archive name).
 * GenAI (design ruling 2026-12-08, landing page; now owned by the Software Architect) and Agentframe (the owner's redesign,
 * issue #140: landing page and app theme). Files are unchanged except the ports listed in each document. No other template.
 */
export const TEMPLATES = [
  { item: "template/genai", dir: "src/templates/genai/", doc: "docs/genai-template.md", archive: "genai.zip", reactBitsName: "genai" },
  { item: "template/agentframe", dir: "src/templates/agentframe/", doc: "docs/agentframe-template.md", archive: "agentframe.zip", reactBitsName: "agentframe" },
] as const;
export const TEMPLATE_ITEMS: readonly string[] = TEMPLATES.map((t) => t.item);
export const TEMPLATE_DIRS: readonly string[] = TEMPLATES.map((t) => t.dir);
/** One Pikaicon with an optional variant, written by the pinned `pikaicons` CLI: `pikaicons/<name>[:<variant>]`. */
export const PIKAICON = /^pikaicons\/[a-z0-9-]+(?::(?:stroke|solid|duo-stroke|duo-solid|contrast))?$/;
/** The stock theme: src/styles.css as the registry tool's `init` wrote it plus the cssVars of installed items. */
export const THEME_ITEM = "stock-theme";
const APPROVED_ITEM =
  /^(reui-base\/[a-z0-9-]+|@reactbits-pro\/[a-z0-9-]+|@reui\/[a-z0-9-]+|@reactbits-starter\/[a-z0-9-]+-tw|@react-bits\/[A-Za-z0-9]+-TS-TW)$/;
export const isApprovedItem = (item: string) =>
  APPROVED_ITEM.test(item) || REUI_ICON.test(item) || PIKAICON.test(item) || item === THEME_ITEM || TEMPLATE_ITEMS.includes(item);

/**
 * Folders that only hold installed library code. ReUI installs its primitives to src/components/reui/, its free
 * `c-*` examples to src/components/examples/, blocks to src/components/blocks/<name>/ and Ultimate icons to
 * src/reui/icons/ (ICON_DIR). Pikaicons go to src/components/icons/ (PIKAICONS_DIR, set in pikaicons.json).
 */
export const ICON_DIR = "src/reui/icons/";
export const PIKAICONS_DIR = "src/components/icons/";
export const LIBRARY_DIRS = [
  "src/components/ui/",
  "src/components/blocks/",
  "src/components/react-bits/",
  "src/components/reui/",
  "src/components/examples/",
  ICON_DIR,
  PIKAICONS_DIR,
  // Licensed landing templates (TEMPLATES), at their own paths so their imports resolve unedited.
  ...TEMPLATE_DIRS,
];
/** Folders our own UI code lives in. */
export const SOURCE_DIRS = ["pages/", "src/"];
/**
 * Server code (logic per guidelines/void-apps.md) is not UI. Email HTML there needs inline colours, since mail
 * clients never load the theme, so the UI rules skip it.
 */
export const SERVER_DIR = "src/server/";

/** Hand-built UI: these elements always come from a ReUI and React Bits component instead. */
const BANNED_TAGS = new Set(
  (
    "button input select textarea option table thead tbody tfoot tr td th caption svg path circle rect line polyline " +
    "polygon g ellipse img picture video canvas ul ol li dl dt dd label a hr " +
    "iframe object embed script progress meter details summary dialog"
  ).split(" "),
);

/** Visual styling (as opposed to layout and typography): only the theme and the components themselves draw. */
const VISUAL = /^(border|rounded|bg-|shadow|ring|outline|backdrop|divide|from-|via-|to-|fill-|stroke-|mask|\[mask|blur|drop-shadow|before:|after:)/;

/** Raw colours: palette classes and colour literals. Colours are the stock ones the components ship with. */
const PALETTE =
  /\b(bg|text|from|via|to|border|ring|outline|fill|stroke|shadow|divide|placeholder|caret|accent|decoration)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|black|white)\b/;
const COLOUR_LITERAL = /#[0-9a-fA-F]{6}(?:[0-9a-fA-F]{2})?\b|#[0-9a-fA-F]{3}\b|\b(?:rgba?|hsla?|oklch)\(/;

/** Other icon packages: every icon our code chooses is a ReUI Ultimate icon or a Pikaicon, in a supported slot. */
const ICON_LIBS = /^(lucide-react|@phosphor-icons\/react|@tabler\/icons-react|@hugeicons\/|@remixicon\/|react-icons|@heroicons\/|@pikaicons\/)/;
const ANIMATION_LIBS = /^(gsap|animejs|lottie-react|lottie-web|@lottiefiles\/|framer-motion|react-spring|@react-spring\/)/;

export const sha256 = (content: string | Buffer) => createHash("sha256").update(content).digest("hex");
/** File hash with line ends normalised to LF, so a checkout with CRLF still matches the pin. */
export const fileHash = (content: string) => sha256(content.replace(/\r\n/g, "\n"));

/**
 * Lines a recorded ruling adds to the stock theme; they do not count as edits, anything else does.
 * Clerk's stock shadcn theme for the account window (console v2 spec, "Slice 1 review rulings"): Tailwind reads
 * the theme's class names through this import.
 */
export const THEME_IMPORTS = ['@import "@clerk/ui/themes/shadcn.css";'];
const withoutThemeImports = (content: string) =>
  content.replace(/\r\n/g, "\n").split("\n").filter((line) => !THEME_IMPORTS.includes(line)).join("\n");
/** The hash a file is pinned by: the theme without the approved imports, every other file as it is. */
export const pinHash = (file: string, content: string) => fileHash(file === THEME_FILE ? withoutThemeImports(content) : content);

const isTest = (file: string) => /\.test\.tsx?$/.test(file);
const isLibraryDir = (file: string) => LIBRARY_DIRS.some((dir) => file.startsWith(dir));
const lineOf = (source: string, index: number) => source.slice(0, index).split("\n").length;

/** Every registered file with its pinned hash. */
export function registeredFiles(registry: Registry): Map<string, string> {
  return new Map(Object.values(registry).flatMap((item) => Object.entries(item.files ?? {})));
}

/** Our own code: not installed, not tests. */
export function isOwnCode(file: string, registered: Map<string, string>): boolean {
  if (!/\.tsx?$/.test(file) || isTest(file)) return false;
  if (file.startsWith(SERVER_DIR)) return false;
  return SOURCE_DIRS.some((dir) => file.startsWith(dir)) && !registered.has(file) && !isLibraryDir(file);
}

/** Strip Tailwind variants (`dark:hover:`), `!` and `-` so `dark:!bg-x` reads as `bg-x`; colons inside `[…]` stay. */
export function baseClass(token: string): string {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < token.length; i++) {
    const c = token[i];
    if (c === "[") depth++;
    else if (c === "]") depth--;
    else if (c === ":" && depth === 0) start = i + 1;
  }
  return token.slice(start).replace(/^[!-]+/, "");
}

/** Every JSX opening tag (`<div`, `<motion.li`, `<Card`, `<Card.Title`) with its attribute text and line. */
export function openingTags(source: string): { tag: string; raw: boolean; motion: boolean; attrs: string; line: number }[] {
  const out: { tag: string; raw: boolean; motion: boolean; attrs: string; line: number }[] = [];
  const re = /<(motion\.)?([A-Za-z][\w]*(?:\.[A-Za-z]\w*)*)\b/g;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    let depth = 0;
    let i = re.lastIndex;
    for (; i < source.length; i++) {
      const c = source[i];
      if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === ">" && depth === 0) break;
    }
    const tag = m[2]!;
    out.push({ tag, raw: /^[a-z]/.test(tag) && !tag.includes("."), motion: Boolean(m[1]), attrs: source.slice(re.lastIndex, i), line: lineOf(source, m.index) });
  }
  return out;
}

/**
 * The one styled link (stock ReUI base pattern): `className={buttonVariants({ variant: "…", size: "…" })}`, literal
 * variant/size only. Base UI's Button always sets role="button", so it must not render a link.
 */
const BUTTON_LINK = /^\{\s*buttonVariants\(\s*(\{\s*((variant|size)\s*:\s*"[a-z0-9-]+"\s*,?\s*)*\})?\s*\)\s*\}$/;

/** The className value of an element (a string, or the whole `{…}` expression), so `variant="outline"` is not read. */
export function classNameText(attrs: string): string {
  const m = /\bclassName=/.exec(attrs);
  if (!m) return "";
  const start = m.index + m[0].length;
  if (attrs[start] !== "{") return (/^("[^"]*"|'[^']*')/.exec(attrs.slice(start)) ?? [""])[0];
  let depth = 0;
  for (let i = start; i < attrs.length; i++) {
    if (attrs[i] === "{") depth++;
    else if (attrs[i] === "}" && --depth === 0) return attrs.slice(start, i + 1);
  }
  return attrs.slice(start);
}

/** Visual classes inside the string literals of an element's className. */
export function visualClasses(attrs: string): string[] {
  const strings = classNameText(attrs).match(/"[^"]*"|'[^']*'|`[^`]*`/g) ?? [];
  return strings.flatMap((s) => s.slice(1, -1).split(/\s+/)).filter((t) => VISUAL.test(baseClass(t)));
}

/** Markup rules for one own .tsx file. */
export function markupViolations(file: string, source: string): Violation[] {
  const out: Violation[] = [];
  for (const { tag, raw, motion, attrs, line } of openingTags(source)) {
    if (raw && BANNED_TAGS.has(tag)) {
      out.push({ file, line, message: `<${tag}> is hand-built UI; use a ReUI or React Bits component` });
      continue;
    }
    if (motion) out.push({ file, line, message: `<motion.${tag}> is hand-made animation; motion comes from installed components` });
    if (/\bstyle=\{/.test(attrs)) out.push({ file, line, message: `<${tag} style> is a per-instance visual override; use the theme or the component's props` });
    if (/\bdangerouslySetInnerHTML\b/.test(attrs)) out.push({ file, line, message: `<${tag} dangerouslySetInnerHTML> injects raw HTML; render data through components` });
    const buttonLink = BUTTON_LINK.test(classNameText(attrs));
    if (tag === "Link" && /\bclassName=/.test(attrs) && !buttonLink)
      out.push({ file, line, message: "<Link className> is a hand-styled link; a button-looking link is <Link className={buttonVariants({ variant, size })}> and nothing else" });
    if (/\brender=\{\s*<(Link|a)\b/.test(attrs) && tag === "Button")
      out.push({ file, line, message: `<Button render={<Link>}> gives a link role="button" (Base UI); use <Link className={buttonVariants({ variant, size })}>` });
    const visual = buttonLink ? [] : visualClasses(attrs).filter((t) => !/^(before|after):/.test(baseClass(t)));
    if (visual.length)
      out.push({ file, line, message: `<${tag}> has visual classes (${visual.join(" ")}); theme tokens and component variants only` });
  }
  const pseudo = /(?:^|[\s"'`])((?:[\w\-[\]=&]+:)*(?:before|after):[^\s"'`]+)/g;
  for (let m = pseudo.exec(source); m; m = pseudo.exec(source))
    out.push({ file, line: lineOf(source, m.index), message: `${m[1]} draws a hand-made decoration; use a component` });
  return out;
}

/** Raw colours in own code, props included: components keep their shipped colours. */
export function colourViolations(file: string, source: string): Violation[] {
  const out: Violation[] = [];
  source.split("\n").forEach((text, i) => {
    const hit = text.match(PALETTE) ?? text.match(COLOUR_LITERAL);
    if (hit) out.push({ file, line: i + 1, message: `raw colour ${hit[0]}; components keep their stock colours (pick another stock item or variant)` });
  });
  return out;
}

/**
 * The one own file that may import motion, for `<MotionConfig reducedMotion="user">` only (stock motion, reduced on
 * request): the Void layout, or the entry of a project whose screens are not in pages/ yet.
 */
export const MOTION_CONFIG_FILE = "pages/layout.tsx";
export const MOTION_CONFIG_FILES = [MOTION_CONFIG_FILE, "src/main.tsx"];

/** Other icon or animation libraries imported by own code (installed files keep what their registry ships). */
export function importViolations(file: string, source: string): Violation[] {
  const out: Violation[] = [];
  const re = /\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    const line = lineOf(source, m.index);
    if (ICON_LIBS.test(m[1]!))
      out.push({ file, line, message: `${m[1]} in our code: use a ReUI Ultimate icon (pnpm run ui:add @reui/icons/default/<style>/<name>) or a Pikaicon (pnpm run ui:add pikaicons/<name>) in a supported icon slot` });
    if (ANIMATION_LIBS.test(m[1]!)) out.push({ file, line, message: `${m[1]} in our code: animation comes from installed components` });
    if (/^motion(\/|$)/.test(m[1]!) && !MOTION_CONFIG_FILES.includes(file))
      out.push({ file, line, message: `${m[1]} in our code: motion is kit configuration (${MOTION_CONFIG_FILE}) and installed effects only` });
  }
  return out;
}

/**
 * Installed files: every library file is registered, unedited (hash as installed) and present.
 * `files` maps each path under src/ to its content hash.
 */
export function libraryViolations(files: Map<string, string>, registered: Map<string, string>): Violation[] {
  const out: Violation[] = [];
  for (const [file, hash] of files) {
    const pinned = registered.get(file);
    if (pinned === undefined) {
      if (isLibraryDir(file) && /\.(tsx?|css)$/.test(file) && !isTest(file))
        out.push({ file, line: 1, message: "not an installed ReUI or React Bits item: install it with `pnpm run ui:add <item>`" });
    } else if (pinned !== hash) {
      out.push({
        file,
        line: 1,
        message:
          file === THEME_FILE
            ? "theme differs from stock: restore src/styles.css (only the registry tool's init and installed items write it)"
            : "installed file was edited: reinstall it (`pnpm run ui:add <item>`); stock appearance, content through supported props only",
      });
    }
  }
  for (const file of registered.keys()) if (!files.has(file)) out.push({ file, line: 1, message: "listed in ui-registry.json but missing" });
  return out;
}

/** The one stylesheet: the stock ReUI theme, pinned under THEME_ITEM in ui-registry.json. */
export const THEME_FILE = "src/styles.css";

/** components.json: base-nova and the approved registries only, https, auth from env vars. */
export function configViolations(componentsJson: string | undefined): Violation[] {
  const file = "components.json";
  if (componentsJson === undefined) return [];
  const config = JSON.parse(componentsJson) as { style?: string; registries?: Record<string, string | { url?: string; headers?: Record<string, string> }> };
  const out: Violation[] = [];
  if (config.style !== BASE_STYLE) out.push({ file, line: 1, message: `style must stay "${BASE_STYLE}" (ReUI base style)` });
  for (const [name, entry] of Object.entries(config.registries ?? {})) {
    const url = typeof entry === "string" ? entry : entry.url;
    if (APPROVED_REGISTRIES[name] !== url) out.push({ file, line: 1, message: `registry ${name} is not approved (only the maintainer adds one; Design reviews, DevSecOps is told)` });
    const headers = typeof entry === "string" ? {} : (entry.headers ?? {});
    for (const [header, value] of Object.entries(headers))
      if (!/^[^$]*\$\{[A-Z0-9_]+\}[^$]*$/.test(value)) out.push({ file, line: 1, message: `registry ${name} header ${header} must come from an env var (\${NAME}) backed by the vault` });
  }
  return out;
}

/** Registry entries: approved items only, each with its source, revision and files. */
export function registryViolations(registry: Registry): Violation[] {
  const file = "ui-registry.json";
  const out: Violation[] = [];
  for (const [item, entry] of Object.entries(registry)) {
    if (!isApprovedItem(item)) out.push({ file, line: 1, message: `${item} is not from an approved registry (ReUI, React Bits)` });
    if (!entry?.source || !entry.revision || !entry.files) out.push({ file, line: 1, message: `${item} lacks source, revision or files: reinstall it with \`pnpm run ui:add <item>\`` });
  }
  return out;
}

/** Every rule over a set of files: `files` maps path → content; `componentsJson` is components.json's text. */
export function checkUi(files: Map<string, string>, registry: Registry, componentsJson?: string): Violation[] {
  const registered = registeredFiles(registry);
  const hashes = new Map([...files].map(([f, content]) => [f, pinHash(f, content)]));
  const out = [...configViolations(componentsJson), ...registryViolations(registry), ...libraryViolations(hashes, registered)];
  if (files.has(THEME_FILE) && registry[THEME_ITEM]?.files[THEME_FILE] === undefined)
    out.push({ file: THEME_FILE, line: 1, message: `theme is not pinned: pin the stock theme (kit README, "Stock theme")` });
  for (const file of files.keys())
    if (file.endsWith(".css") && file !== THEME_FILE && !registered.has(file) && !isLibraryDir(file))
      out.push({ file, line: 1, message: `own stylesheet: the only stylesheet is the stock ${THEME_FILE}; appearance comes from components` });
  for (const [file, source] of files) {
    if (!isOwnCode(file, registered)) continue;
    if (file.endsWith(".tsx")) out.push(...markupViolations(file, source));
    out.push(...colourViolations(file, source), ...importViolations(file, source));
  }
  return out;
}

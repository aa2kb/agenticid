/** What the standard layout allows at the repo root. */
export const ALLOWED_ROOT_ITEMS: ReadonlySet<string> = new Set([
  // Folders
  ".github",
  "backend",
  "cli",
  "docs",
  "frontend",
  "scripts",
  // Files
  "LICENSE",
  "NOTICE",
  "README.md",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "tsconfig.base.json",
  ".git-blame-ignore-revs",
  ".gitignore",
  ".gitattributes",
  // Hidden tool config files may stay at the root.
  ".gitleaks.toml",
  ".gitleaksignore",
  ".oxlintrc.json",
]);

/** Root items a tool needs where they are, each with the reason (none yet). */
export const ROOT_ITEM_EXCEPTIONS: Readonly<Record<string, string>> = {};

import { defineHandler } from "void";

// The one installer file lives at public/cli/install.sh (https://agenticid.cloud/cli/install.sh). Bundled as text.
const script = (
  import.meta.glob("../public/cli/install.sh", {
    query: "?raw",
    import: "default",
    eager: true,
  }) as Record<string, string>
)["../public/cli/install.sh"]!;

/** GET /install.sh: the installer's first address, kept for older docs and scripts. It answers with the same file, so `curl … | sh` works unchanged. */
export const GET = defineHandler((c) =>
  c.body(script, 200, {
    "content-type": "application/x-sh; charset=utf-8",
    "cache-control": "public, max-age=300",
  }),
);

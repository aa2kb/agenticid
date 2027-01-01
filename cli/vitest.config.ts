import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

const shared = fileURLToPath(new URL("../backend/lib/shared", import.meta.url));

// The CLI tests run in Node against the CLI source and the shipped bundle (backend/public/agenticid.mjs).
export default defineConfig({
  resolve: { alias: { "@/lib": shared } },
  test: { name: "cli", environment: "node", include: ["src/**/*.test.ts", "tests/**/*.test.ts"] },
});

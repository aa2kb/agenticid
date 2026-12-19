import { defineConfig } from "vitest/config";

// The CLI tests run in Node against the CLI source and the shipped bundle (backend/public/agenticid.mjs).
export default defineConfig({
  test: { name: "cli", environment: "node", include: ["tests/**/*.test.ts"] },
});

import { defineConfig, mergeConfig } from "vitest/config";

import viteConfig from "./vite.config.ts";

// Placeholder Clerk values so Void's env check stays quiet; tests mock "void/env" (tests/support/clerk.ts).
process.env.CLERK_SECRET_KEY ??= "sk_test_vitest";
process.env.VITE_CLERK_PUBLISHABLE_KEY ??= "pk_test_dml0ZXN0LmV4YW1wbGUuY29tJA";

/**
 * Tests run in Node (https://void.cloud/guide/testing): void/* modules that need Cloudflare are mocked,
 * Each server suite uses a fresh PostgreSQL schema with db/migrations applied (tests/support/test-db.ts).
 * Never put tests in pages/ or routes/: Void would serve them as routes.
 */
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      maxWorkers: 4,
      projects: [
        {
          extends: true,
          test: {
            name: "server",
            environment: "node",
            include: [
              "lib/**/*.test.ts",
              "scripts/api-types/**/*.test.ts",
              "scripts/local-mail-test/**/*.test.ts",
              "tests/server/**/*.test.ts",
            ],
            exclude: ["lib/shared/**", "node_modules/**"],
            setupFiles: ["./tests/support/html-rewriter.ts", "./tests/support/mock-stores.ts"],
          },
        },
        {
          extends: true,
          test: {
            name: "web",
            environment: "jsdom",
            include: [
              "lib/shared/**/*.test.ts",
              "src/{lib,hooks,components}/**/*.test.{ts,tsx}",
              "tests/pages/**/*.test.tsx",
              "scripts/{brand,db-diagram}/**/*.test.ts",
            ],
            setupFiles: ["./tests/support/dom-setup.ts"],
          },
        },
      ],
    },
  }),
);

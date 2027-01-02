/**
 * The first path segments that belong to the app host (pages and APIs): an apex address under one of them still goes there.
 * Any other apex address is unknown: it gets a real 404 page, never a redirect and never the home page.
 * backend/tests/server/integration/public-site/apex-paths.test.ts fails when a page or route folder is neither here nor a
 * landing page.
 */
export const APP_SECTIONS: readonly string[] = [
  // The console's screens, at the root of the app host (pages/*.server.ts).
  "agents",
  "calendar",
  "databases",
  "drive",
  "inbox",
  "items",
  "keys",
  "org-chart",
  "repositories",
  "search",
  "settings",
  "tasks",
  "webhooks",
  "demo",
  "sign-in",
  "sign-up",
  "sign-out",
  "request-access",
  "rsvp",
  "preview",
  "pricing",
  "api",
  "v1",
  "mcp",
  "git",
];

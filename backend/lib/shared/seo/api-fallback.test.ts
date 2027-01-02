import { expect, it } from "vitest";

import { apiFallbackHtml } from "./api-fallback";

it("lists every operation by group, with its method and path, and escapes text", () => {
  const html = apiFallbackHtml({
    paths: {
      "/v1/agents": { get: { summary: "List <agents>" }, post: { summary: "Create" } },
      "/v1/mail/{id}": { delete: {} },
    },
  });
  expect(html).toContain("<h1>AgenticID API reference</h1>");
  expect(html).toContain("<h2>Agents</h2>");
  expect(html).toContain("<code>GET /v1/agents</code>: List &lt;agents&gt;");
  expect(html).toContain("<h2>Mail</h2>");
  expect(html).toContain("<code>DELETE /v1/mail/{id}</code>");
});

it("groups by the operation's own tag, and by other when the path has no word", () => {
  const html = apiFallbackHtml({
    paths: { "/v1/me": { get: { tags: ["Keys"] } }, "/v1": { get: {} } },
  });
  expect(html).toContain("<h2>Keys</h2>");
  expect(html).not.toContain("<h2>Me</h2>");
  expect(html).toContain("<h2>Other</h2>");
});

it("keeps the page's heading without any operation", () => {
  expect(apiFallbackHtml({})).toContain("<h1>AgenticID API reference</h1>");
});

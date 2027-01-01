/** What the API says about itself: its OpenAPI document, llms.txt and the answer to an unknown path. */
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { request } from "../../support/app";

vi.mock("void/db", async () => (await import("../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../support/clerk")).voidEnvMock());

const routes: readonly string[] = [
  "POST /api/webhooks/clerk",
  "GET /v1/workspace/availability",
  "GET /v1/workspace/address",
  "PATCH /v1/workspace/address",
  "GET /v1/workspace/branding",
  "PATCH /v1/workspace/branding",
  "GET /v1/workspace/logo/{token}",
  "GET /v1/repos/{id}/content",
  "GET /v1/keys",
  "GET /v1/me",
  "GET /v1/agents",
  "POST /v1/agents",
  "GET /v1/agents/{id}",
  "PATCH /v1/agents/{id}",
  "DELETE /v1/agents/{id}",
  "GET /v1/agents/{id}/keys",
  "POST /v1/agents/{id}/keys",
  "DELETE /v1/keys/{id}",
  "GET /v1/me/messages",
  "POST /v1/me/messages",
  "GET /v1/me/messages/{id}",
  "PATCH /v1/me/messages/{id}",
  "POST /v1/me/messages/{id}/reply",
  "GET /v1/me/messages/{id}/attachments/{attachmentId}",
  "GET /v1/me/threads",
  "GET /v1/me/threads/{id}",
  "GET /v1/drives",
  "POST /v1/drives",
  "GET /v1/drives/{id}",
  "PATCH /v1/drives/{id}",
  "POST /v1/drives/{id}/provision",
  "GET /v1/drives/{id}/nodes",
  "POST /v1/drives/{id}/folders",
  "POST /v1/drives/{id}/files",
  "GET /v1/drives/{id}/files/{nodeId}",
  "GET /v1/drives/{id}/files/{nodeId}/content",
  "GET /v1/drives/{id}/grants",
  "PUT /v1/drives/{id}/grants",
  "DELETE /v1/drives/{id}/grants/{grantId}",
  "GET /v1/drives/{id}/candidates",
  "POST /v1/drives/{id}/transfer",
  "GET /v1/databases",
  "GET /v1/databases/navigation",
  "POST /v1/databases",
  "GET /v1/databases/{id}",
  "PATCH /v1/databases/{id}",
  "POST /v1/databases/{id}/archive",
  "POST /v1/databases/{id}/provision",
  "GET /v1/databases/{id}/overview",
  "GET /v1/databases/{id}/usage",
  "GET /v1/databases/{id}/tables",
  "POST /v1/databases/{id}/tables",
  "GET /v1/databases/{id}/tables/{table}",
  "PATCH /v1/databases/{id}/tables/{table}",
  "POST /v1/databases/{id}/tables/{table}/archive",
  "GET /v1/databases/{id}/tables/{table}/fields",
  "POST /v1/databases/{id}/tables/{table}/fields",
  "GET /v1/databases/{id}/tables/{table}/fields/{field}",
  "PATCH /v1/databases/{id}/tables/{table}/fields/{field}",
  "POST /v1/databases/{id}/tables/{table}/fields/{field}/archive",
  "GET /v1/databases/{id}/tables/{table}/rows",
  "POST /v1/databases/{id}/tables/{table}/rows",
  "GET /v1/databases/{id}/tables/{table}/rows/{row}",
  "PATCH /v1/databases/{id}/tables/{table}/rows/{row}",
  "POST /v1/databases/{id}/tables/{table}/rows/{row}/archive",
  "GET /v1/databases/{id}/tables/{table}/rows/{row}/timeline",
  "POST /v1/databases/{id}/tables/{table}/rows/{row}/comments",
  "GET /v1/databases/{id}/comments/{commentId}",
  "PATCH /v1/databases/{id}/comments/{commentId}",
  "DELETE /v1/databases/{id}/comments/{commentId}",
  "GET /v1/databases/{id}/grants",
  "POST /v1/databases/{id}/grants",
  "PATCH /v1/databases/{id}/grants/{grantId}",
  "DELETE /v1/databases/{id}/grants/{grantId}",
  "GET /v1/databases/{id}/candidates",
  "GET /v1/agents/{id}/profile",
  "GET /v1/agents/{id}/activity",
  "GET /v1/agents/{id}/activity/{eventId}",
  "PUT /v1/agents/{id}/avatar",
  "POST /v1/agents/{id}/avatar/randomize",
  "POST /v1/agents/{id}/reactivate",
  "GET /v1/repos",
  "POST /v1/repos",
  "GET /v1/repos/{id}",
  "GET /v1/repos/{id}/connection",
  "GET /v1/repos/{id}/branches",
  "GET /v1/repos/{id}/files",
  "GET /v1/repos/{id}/file",
  "GET /v1/repos/{id}/commits",
  "GET /v1/repos/{id}/commits/{sha}",
  "GET /v1/repos/{id}/access",
  "GET /v1/repos/{id}/access/candidates",
  "POST /v1/repos/{id}/access",
  "PATCH /v1/repos/{id}/access/{grantId}",
  "DELETE /v1/repos/{id}/access/{grantId}",
  "GET /v1/repos/{id}/tokens",
  "POST /v1/repos/{id}/tokens",
  "DELETE /v1/repos/{id}/tokens/{tokenId}",
  "GET /v1/repos/{id}/activity",
  "GET /v1/teams",
  "POST /v1/teams",
  "GET /v1/teams/{id}",
  "PATCH /v1/teams/{id}",
  "GET /v1/teams/{id}/members",
  "PATCH /v1/teams/{id}/members/{agentId}",
  "DELETE /v1/teams/{id}/members/{agentId}",
  "POST /v1/teams/{id}/leave",
  "GET /v1/teams/{id}/invitations",
  "POST /v1/teams/{id}/invitations",
  "POST /v1/teams/{id}/transfer",
  "POST /v1/teams/{id}/archive",
  "POST /v1/teams/{id}/restore",
  "GET /v1/teams/{id}/activity",
  "GET /v1/invitations",
  "GET /v1/invitations/{id}",
  "POST /v1/invitations/{id}/accept",
  "POST /v1/invitations/{id}/decline",
  "POST /v1/invitations/{id}/revoke",
  "GET /v1/calendar/events",
  "POST /v1/calendar/events",
  "GET /v1/calendar/events/{id}",
  "PATCH /v1/calendar/events/{id}",
  "DELETE /v1/calendar/events/{id}",
  "POST /v1/calendar/events/{id}/respond",
  "POST /v1/calendar/rsvp/{token}",
  "GET /v1/calendar/invitations",
  "GET /v1/calendar/rsvp/{token}",
  "GET /v1/calendar/task-deadlines",
  "GET /v1/search",
  "GET /v1/items/resolve",
  "GET /v1/items/comments",
  "POST /v1/items/comments",
  "PATCH /v1/items/comments/{commentId}",
  "DELETE /v1/items/comments/{commentId}",
  "GET /v1/tasks/lists",
  "POST /v1/tasks/lists",
  "GET /v1/tasks/teams",
  "GET /v1/tasks/lists/{id}",
  "PATCH /v1/tasks/lists/{id}",
  "DELETE /v1/tasks/lists/{id}",
  "GET /v1/tasks",
  "POST /v1/tasks",
  "GET /v1/tasks/{id}",
  "PATCH /v1/tasks/{id}",
  "DELETE /v1/tasks/{id}",
];

const openApi = z.object({
  paths: z.record(
    z.string(),
    z.record(z.string(), z.object({ description: z.string().optional() })),
  ),
  components: z.object({
    schemas: z.object({
      AgentInput: z.object({
        properties: z.object({ slug: z.object({ description: z.string() }) }),
      }),
    }),
  }),
});

async function readDocument(): Promise<z.infer<typeof openApi>> {
  const response = await request("/v1/openapi.json");
  return openApi.parse(await response.json());
}

describe("API description", () => {
  it("lists every route in OpenAPI and llms.txt", async () => {
    const { paths } = await readDocument();
    const documented = Object.entries(paths).flatMap(([path, operations]) =>
      Object.keys(operations).map((method) => `${method.toUpperCase()} ${path}`),
    );
    expect(documented.toSorted()).toEqual(routes.toSorted());
    const llms = await request("/llms.txt");
    const text = await llms.text();
    for (const route of routes) expect(text).toContain(`- ${route}:`);
  });

  it("describes the reserved addresses and the agent limit", async () => {
    const { paths, components } = await readDocument();
    expect(paths["/v1/agents"]?.post?.description).toContain("agent_limit");
    expect(components.schemas.AgentInput.properties.slug.description).toContain("postmaster");
  });

  it("answers unknown paths with the standard error", async () => {
    const response = await request("/v1/nothing");
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "not_found" } });
  });
});

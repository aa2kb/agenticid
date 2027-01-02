/** The route Clerk calls, for the API description. It is not an operation of the agent API, so it has no CLI command. */
export const CLERK_WEBHOOK_DESCRIPTION = {
  post: {
    operationId: "receiveClerkEvent",
    summary: "Receive a signed Clerk directory event",
    security: [],
    "x-cli": false,
    description:
      "Clerk only. The server verifies the raw body, timestamp, signature and configured instance before synchronizing people, organizations and memberships. No CLI action.",
    parameters: ["svix-id", "svix-timestamp", "svix-signature"].map((name) => ({
      in: "header" as const,
      required: true,
      name,
      schema: { type: "string" as const },
    })),
    requestBody: {
      required: true,
      content: { "application/json": { schema: { type: "object" as const } } },
    },
    responses: {
      200: { description: "Applied or already current" },
      400: { description: "Invalid delivery" },
      503: { description: "Retry delivery" },
    },
  },
};

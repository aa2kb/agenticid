/** The answer to a write during a cutover: nothing was done, try again in a minute. */
export const retryWrite = (): Response =>
  Response.json(
    {
      error: {
        code: "temporarily_read_only",
        message: "Maintenance in progress. Retry this write shortly.",
      },
    },
    { status: 503, headers: { "Retry-After": "60", "Cache-Control": "no-store" } },
  );

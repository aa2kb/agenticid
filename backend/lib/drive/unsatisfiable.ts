/** The answer to a range that lies outside a file of this size. */
export const unsatisfiable = (size: number): Response =>
  new Response(null, {
    status: 416,
    headers: { "content-range": `bytes */${size}`, "cache-control": "private, no-store" },
  });

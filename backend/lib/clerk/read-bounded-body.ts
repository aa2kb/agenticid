/** A request with its whole body read, or null when there is none or it is over the limit in bytes. */
export async function readBoundedBody(request: Request, limit: number): Promise<Request | null> {
  const body: ReadableStream<Uint8Array> | null = request.body;
  if (!body || Number(request.headers.get("content-length")) > limit) return null;
  const reader = body.getReader();
  const bytes = new Uint8Array(limit);
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (size + value.length > limit) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, size);
    size += value.length;
  }
  const filled = bytes.subarray(0, size);
  new TextDecoder("utf-8", { fatal: true }).decode(filled);
  return new Request(request.url, { headers: request.headers, method: "POST", body: filled });
}
